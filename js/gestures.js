/**
 * 按需摄像头生命周期管理 + 多源回退 MediaPipe 手势引擎 + 骨架 HUD。
 *
 * 核心保障：
 *  1. 首屏绝不自动抢占摄像头，点击才开启；关闭/离开页面彻底 track.stop() 灭灯。
 *  2. 模型与 WASM 支持本地优先 + 多 CDN 回退 + 10s 超时 + GPU -> CPU 自动降级。
 *  3. 推理节流至 25Hz，严格单调递增时间戳，videoWidth > 0 防空帧崩溃。
 *  4. 迟滞阈值 + 驻留确认 + One-Euro 滤波 + 21 关节点骨架与蓄力环反馈。
 */
import { CONFIG, STATE } from './config.js';
import { OneEuroFilter2D } from './utils.js';

const VISION_ESM_SOURCES = [
    '@mediapipe/tasks-vision',
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm',
    'https://fastly.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm',
    'https://unpkg.com/@mediapipe/tasks-vision@0.10.14/+esm',
];

const WASM_SOURCES = [
    'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    'https://fastly.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
    'https://unpkg.com/@mediapipe/tasks-vision@0.10.14/wasm',
];

const MODEL_SOURCES = [
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
    'https://hf-mirror.com/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task',
    'https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task',
];

const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20],
    [0, 17],
];

const GESTURE_LABELS = {
    FIST: '✊ 握拳 · 聚成树',
    OPEN: '🖐️ 张掌 · 星云旋转',
    PINCH: '🤏 捏合 · 聚焦照片',
    PEACE: '✌️ 比耶 · 切换主题',
    NONE: '已检测到手 · 保持手势',
};

let callbacks = {};
let videoEl = null;
let overlayEl = null;
let overlayCtx = null;

let visionModule = null;
let handLandmarker = null;
let cachedModelBytes = null;
let mediaStream = null;
let rafId = 0;
let sessionToken = 0;

let videoDevices = [];
let activeDeviceId = null;

let lastInferMs = 0;
let lastVideoTime = -1;
let lastTs = 0;
let consecutiveErrors = 0;
let cpuFallbackAttempted = false;

const handFilter = new OneEuroFilter2D(1.8, 0.08, 1.0);

// 防抖状态机
let committedGesture = 'NONE';
let candidateGesture = 'NONE';
let candidateSince = 0;
let lastCommitMs = 0;
let lastWaveMs = 0;

function withTimeout(promise, ms, label) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} 加载超时 (${ms}ms)`)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function loadVisionModule() {
    if (visionModule) return visionModule;
    let lastErr = null;
    for (const src of VISION_ESM_SOURCES) {
        try {
            const mod = await withTimeout(import(src), 8000, src);
            if (mod?.FilesetResolver && mod?.HandLandmarker) {
                visionModule = mod;
                return mod;
            }
        } catch (err) {
            lastErr = err;
            console.warn(`[gestures] Vision ESM 源失败 (${src}):`, err?.message || err);
        }
    }
    throw lastErr || new Error('MediaPipe Vision 模块加载失败');
}

async function fetchModelBytesWithFallback(token) {
    if (cachedModelBytes) return cachedModelBytes;
    const controllers = MODEL_SOURCES.map(() => new AbortController());
    const timer = setTimeout(() => controllers.forEach((c) => c.abort()), 12000);

    try {
        const attempts = MODEL_SOURCES.map(async (url, idx) => {
            const res = await fetch(url, { signal: controllers[idx].signal });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const buf = await res.arrayBuffer();
            if (token !== sessionToken) throw new Error('aborted');
            controllers.forEach((c, j) => {
                if (j !== idx) c.abort();
            });
            return new Uint8Array(buf);
        });
        cachedModelBytes = await Promise.any(attempts);
        return cachedModelBytes;
    } catch (err) {
        console.warn('[gestures] 全部模型镜像加载失败:', err);
        throw new Error('手势模型下载超时或不可达');
    } finally {
        clearTimeout(timer);
    }
}

async function resolveVisionWasm(FilesetResolver, token) {
    let lastWasmErr = null;
    for (const wasmRoot of WASM_SOURCES) {
        if (token !== sessionToken) return null;
        try {
            return await withTimeout(FilesetResolver.forVisionTasks(wasmRoot), 6000, wasmRoot);
        } catch (err) {
            lastWasmErr = err;
            console.warn(`[gestures] WASM 源失败 (${wasmRoot}):`, err?.message || err);
        }
    }
    throw lastWasmErr || new Error('MediaPipe WASM 初始化失败');
}

async function createLandmarkerWithFallback(token) {
    if (handLandmarker) return handLandmarker;
    callbacks.onCameraStateChange?.('loading', '1/3 正在加载视觉引擎…');
    const { FilesetResolver, HandLandmarker } = await loadVisionModule();
    if (token !== sessionToken) return null;

    callbacks.onCameraStateChange?.('loading', '2/3 正在拉取手势模型…');
    const [vision, modelBytes] = await Promise.all([
        resolveVisionWasm(FilesetResolver, token),
        fetchModelBytesWithFallback(token),
    ]);
    if (!vision || !modelBytes || token !== sessionToken) return null;

    callbacks.onCameraStateChange?.('loading', '3/3 正在初始化手势推理…');
    let lastModelErr = null;
    for (const delegate of ['GPU', 'CPU']) {
        if (token !== sessionToken) return null;
        try {
            const landmarker = await withTimeout(
                HandLandmarker.createFromOptions(vision, {
                    baseOptions: { modelAssetBuffer: new Uint8Array(modelBytes), delegate },
                    runningMode: 'VIDEO',
                    numHands: 1,
                }),
                10000,
                `HandLandmarker (${delegate})`
            );
            handLandmarker = landmarker;
            STATE.cameraDelegate = delegate;
            callbacks.onDelegateChange?.(delegate);
            return landmarker;
        } catch (err) {
            lastModelErr = err;
            console.warn(`[gestures] ${delegate} 初始化失败:`, err?.message || err);
        }
    }
    throw lastModelErr || new Error('手势识别模型初始化失败');
}

export function initGestureControls(cb = {}) {
    callbacks = cb;
    videoEl = document.getElementById('webcam');
    overlayEl = document.getElementById('webcam-overlay');
    overlayCtx = overlayEl ? overlayEl.getContext('2d') : null;

    window.addEventListener('pagehide', stopCamera);
    window.addEventListener('beforeunload', stopCamera);
}

export function getVideoDevices() {
    return videoDevices;
}

export async function toggleCamera() {
    if (STATE.cameraEnabled || STATE.cameraStatus === 'loading') {
        stopCamera();
        return false;
    }
    return startCamera();
}

export async function switchCameraDevice() {
    if (videoDevices.length < 2) return;
    const idx = videoDevices.findIndex((d) => d.deviceId === activeDeviceId);
    const next = videoDevices[(idx + 1) % videoDevices.length];
    activeDeviceId = next.deviceId;
    if (STATE.cameraEnabled) {
        stopCamera();
        await startCamera(activeDeviceId);
    }
}

export async function startCamera(deviceId = activeDeviceId) {
    const token = ++sessionToken;
    STATE.cameraStatus = 'loading';
    callbacks.onCameraStateChange?.('loading', '正在请求摄像头权限…');

    const isLocalHost = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (!window.isSecureContext && !isLocalHost) {
        const msg = '需在 HTTPS 或 localhost 环境下开启摄像头';
        STATE.cameraStatus = 'error';
        callbacks.onCameraStateChange?.('error', msg);
        return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
        const msg = '当前浏览器不支持摄像头 API，可使用键鼠操作';
        STATE.cameraStatus = 'error';
        callbacks.onCameraStateChange?.('error', msg);
        return false;
    }

    // 1. 先获取摄像头视频流（在用户点击的手势上下文内触发权限弹窗）
    let stream = null;
    try {
        const videoConstraints = deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }
            : { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } };

        try {
            stream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
        } catch (constraintErr) {
            if (constraintErr?.name === 'OverconstrainedError') {
                stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            } else {
                throw constraintErr;
            }
        }
    } catch (err) {
        if (token !== sessionToken) return false;
        const msg = classifyCameraError(err);
        STATE.cameraEnabled = false;
        STATE.cameraStatus = 'error';
        callbacks.onCameraStateChange?.('error', msg);
        return false;
    }

    if (token !== sessionToken) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
    }

    mediaStream = stream;
    const activeTrack = stream.getVideoTracks()[0];
    if (activeTrack) {
        activeDeviceId = activeTrack.getSettings?.().deviceId || activeDeviceId;
    }

    try {
        videoEl.srcObject = stream;
        await videoEl.play();
    } catch (playErr) {
        console.warn('[gestures] video.play() 异常:', playErr);
    }

    // 枚举全部摄像头，支持多镜头切换
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        videoDevices = devices.filter((d) => d.kind === 'videoinput');
        callbacks.onDevicesChange?.(videoDevices);
    } catch {
        videoDevices = [];
    }

    STATE.cameraEnabled = true;
    callbacks.onCameraStateChange?.('loading', '画面已就绪 · 正在加载手势模型…');

    // 2. 异步加载手势模型（含多镜像回退与 GPU->CPU 降级）
    try {
        const model = await createLandmarkerWithFallback(token);
        if (!model || token !== sessionToken) return false;
    } catch (err) {
        if (token !== sessionToken) return false;
        console.warn('[gestures] 模型加载失败:', err);
        stopCameraTracksOnly();
        STATE.cameraEnabled = false;
        STATE.cameraStatus = 'error';
        callbacks.onCameraStateChange?.('error', '手势模型网络加载失败，点击重试或使用键鼠');
        return false;
    }

    STATE.cameraStatus = 'ready';
    consecutiveErrors = 0;
    cpuFallbackAttempted = false;
    resetGestureState();
    callbacks.onCameraStateChange?.('ready', '手势已就绪 · 伸出手试试');

    lastVideoTime = -1;
    lastInferMs = 0;
    rafId = requestAnimationFrame(predictLoop);
    return true;
}

export function stopCamera() {
    sessionToken++;
    if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
    }
    stopCameraTracksOnly();
    clearOverlay();
    resetGestureState();

    STATE.cameraEnabled = false;
    STATE.cameraStatus = 'idle';
    STATE.cameraDelegate = null;
    STATE.hand.detected = false;
    STATE.hand.gesture = 'NONE';
    STATE.hand.progress = 0;

    callbacks.onDelegateChange?.(null);
    callbacks.onCameraStateChange?.('idle', '摄像头已关闭');
}

function stopCameraTracksOnly() {
    if (mediaStream) {
        for (const track of mediaStream.getTracks()) {
            try {
                track.stop();
            } catch {
                // ignore
            }
        }
        mediaStream = null;
    }
    if (videoEl) {
        try {
            videoEl.pause();
        } catch {
            // ignore
        }
        videoEl.srcObject = null;
    }
}

function resetGestureState() {
    handFilter.reset();
    committedGesture = 'NONE';
    candidateGesture = 'NONE';
    candidateSince = 0;
    lastCommitMs = 0;
    lastWaveMs = 0;
}

function classifyCameraError(err) {
    const name = err?.name || '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        return '摄像头权限被拒绝，请在浏览器地址栏允许后重试';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return '未检测到可用摄像头设备，可直接使用键鼠互动';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
        return '摄像头正被其他应用占用，请关闭占用后重试';
    }
    if (name === 'AbortError') {
        return '摄像头启动被中断，请重试';
    }
    return `无法启动摄像头 (${name || '未知错误'})`;
}

function predictLoop() {
    if (!STATE.cameraEnabled) return;
    rafId = requestAnimationFrame(predictLoop);

    if (!handLandmarker || !videoEl || videoEl.paused || videoEl.ended) return;
    if (videoEl.readyState < 2 || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) return;

    const now = performance.now();
    // 节流至 25Hz (40ms)，避免抢占高刷 3D 渲染线程
    if (now - lastInferMs < 40 || videoEl.currentTime === lastVideoTime) return;
    lastInferMs = now;
    lastVideoTime = videoEl.currentTime;

    if (overlayEl && (overlayEl.width !== videoEl.videoWidth || overlayEl.height !== videoEl.videoHeight)) {
        overlayEl.width = videoEl.videoWidth;
        overlayEl.height = videoEl.videoHeight;
    }

    const ts = Math.max(Math.round(now), lastTs + 1);
    lastTs = ts;

    try {
        const result = handLandmarker.detectForVideo(videoEl, ts);
        consecutiveErrors = 0;
        processResult(result, now);
    } catch (err) {
        consecutiveErrors++;
        if (consecutiveErrors === 5 && STATE.cameraDelegate === 'GPU' && !cpuFallbackAttempted) {
            cpuFallbackAttempted = true;
            console.warn('[gestures] GPU 推理连续异常，自动切换 CPU delegate…', err);
            switchToCpuDelegate();
            return;
        }
        if (consecutiveErrors >= 30) {
            console.warn('[gestures] 手势推理连续失败，暂停并提示用户', err);
            stopCamera();
            STATE.cameraStatus = 'error';
            callbacks.onCameraStateChange?.('error', '手势推理异常，请点击重试');
        }
    }
}

async function switchToCpuDelegate() {
    const token = sessionToken;
    try {
        handLandmarker?.close?.();
    } catch {
        // ignore
    }
    handLandmarker = null;
    try {
        const { FilesetResolver, HandLandmarker } = await loadVisionModule();
        const [vision, modelBytes] = await Promise.all([
            resolveVisionWasm(FilesetResolver, token),
            fetchModelBytesWithFallback(token),
        ]);
        if (!vision || !modelBytes || token !== sessionToken) return;

        handLandmarker = await withTimeout(
            HandLandmarker.createFromOptions(vision, {
                baseOptions: { modelAssetBuffer: new Uint8Array(modelBytes), delegate: 'CPU' },
                runningMode: 'VIDEO',
                numHands: 1,
            }),
            10000,
            'HandLandmarker (CPU)'
        );
        STATE.cameraDelegate = 'CPU';
        callbacks.onDelegateChange?.('CPU');
        consecutiveErrors = 0;
    } catch (err) {
        console.warn('[gestures] CPU 降级重建失败:', err);
    }
}

function dist2(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function isExtended(lm, tipIdx, pipIdx) {
    return dist2(lm[tipIdx], lm[0]) > dist2(lm[pipIdx], lm[0]) * 1.12;
}

function processResult(result, nowMs) {
    const landmarks = result?.landmarks?.[0];
    if (!landmarks) {
        STATE.hand.detected = false;
        STATE.hand.gesture = 'NONE';
        STATE.hand.progress = 0;
        candidateGesture = 'NONE';
        clearOverlay();
        callbacks.onStatusText?.('伸出手掌到镜头前');
        callbacks.onDebugText?.('—');
        return;
    }

    const wrist = landmarks[0];
    const middleMcp = landmarks[9];
    const handSize = dist2(middleMcp, wrist);

    if (handSize < CONFIG.gestures.minHandSize) {
        STATE.hand.detected = false;
        clearOverlay();
        callbacks.onStatusText?.('手离镜头太远，请靠近一些');
        return;
    }

    STATE.hand.detected = true;

    // 镜像坐标并通过 One-Euro 平滑滤波 + 中心死区
    const mirroredX = 1 - middleMcp.x;
    const filtered = handFilter.filter(mirroredX, middleMcp.y, nowMs / 1000);

    const dz = CONFIG.gestures.deadzone;
    const rawNormX = (filtered.x - 0.5) * 2;
    const rawNormY = (filtered.y - 0.5) * 2;
    STATE.hand.x = Math.abs(rawNormX) < dz ? 0 : rawNormX;
    STATE.hand.y = Math.abs(rawNormY) < dz ? 0 : rawNormY;

    // 计算伸展率与捏合率
    const tips = [landmarks[8], landmarks[12], landmarks[16], landmarks[20]];
    const avgTipDist = tips.reduce((s, p) => s + dist2(p, wrist), 0) / tips.length;
    const ext = avgTipDist / handSize;
    const pinch = dist2(landmarks[4], landmarks[8]) / handSize;

    const indexUp = isExtended(landmarks, 8, 6);
    const middleUp = isExtended(landmarks, 12, 10);
    const ringUp = isExtended(landmarks, 16, 14);
    const pinkyUp = isExtended(landmarks, 20, 18);

    const g = CONFIG.gestures;
    let rawGesture = 'NONE';

    const fistThresh = committedGesture === 'FIST' ? g.fistExitRatio : g.fistEnterRatio;
    const openThresh = committedGesture === 'OPEN' ? g.openExitRatio : g.openEnterRatio;

    if (ext < fistThresh) {
        rawGesture = 'FIST';
    } else if (indexUp && middleUp && !ringUp && !pinkyUp) {
        rawGesture = 'PEACE';
    } else if (pinch < g.pinchRatio) {
        rawGesture = 'PINCH';
    } else if (ext > openThresh) {
        rawGesture = 'OPEN';
    }

    // 专注看照片时支持左右轻挥切上一张/下一张
    if (STATE.mode === 'FOCUS' && rawGesture !== 'FIST') {
        if (Math.abs(filtered.vx) > g.waveVelocityThreshold && nowMs - lastWaveMs > g.waveCooldownMs) {
            lastWaveMs = nowMs;
            if (filtered.vx > 0) callbacks.onNextPhoto?.();
            else callbacks.onPrevPhoto?.();
        }
    }

    // 驻留防抖状态机
    let holdProgress = 0;
    if (rawGesture !== 'NONE' && rawGesture !== committedGesture) {
        if (rawGesture !== candidateGesture) {
            candidateGesture = rawGesture;
            candidateSince = nowMs;
        }
        const needHold = rawGesture === 'PEACE' ? g.peaceHoldMs : g.holdMs;
        const needCooldown = rawGesture === 'PEACE' ? g.peaceCooldownMs : g.cooldownMs;
        const held = nowMs - candidateSince;
        holdProgress = Math.min(1, held / needHold);

        if (held >= needHold && nowMs - lastCommitMs >= needCooldown) {
            committedGesture = rawGesture;
            lastCommitMs = nowMs;
            holdProgress = 1;
            triggerCommittedGesture(committedGesture);
        }
    } else {
        candidateGesture = rawGesture;
        candidateSince = nowMs;
        if (rawGesture === committedGesture && rawGesture !== 'NONE') {
            holdProgress = 1;
        }
    }

    STATE.hand.gesture = committedGesture !== 'NONE' ? committedGesture : rawGesture;
    STATE.hand.progress = holdProgress;

    drawSkeletonOverlay(landmarks, rawGesture, holdProgress);

    const activeLabel =
        rawGesture !== 'NONE' && rawGesture !== committedGesture && holdProgress < 1
            ? `识别中 ${GESTURE_LABELS[rawGesture]}`
            : GESTURE_LABELS[committedGesture] || GESTURE_LABELS.NONE;

    callbacks.onStatusText?.(activeLabel);
    callbacks.onDebugText?.(
        `size ${handSize.toFixed(2)} · ext ${ext.toFixed(2)} · pinch ${pinch.toFixed(2)} · vx ${filtered.vx.toFixed(2)}`
    );
}

function triggerCommittedGesture(gesture) {
    if (gesture === 'FIST') {
        callbacks.onModeChange?.('TREE');
    } else if (gesture === 'OPEN') {
        callbacks.onModeChange?.('SCATTER');
    } else if (gesture === 'PINCH') {
        callbacks.onModeChange?.('FOCUS');
    } else if (gesture === 'PEACE') {
        callbacks.onCycleTheme?.();
    }
}

function clearOverlay() {
    if (!overlayCtx || !overlayEl) return;
    overlayCtx.clearRect(0, 0, overlayEl.width, overlayEl.height);
}

function drawSkeletonOverlay(landmarks, rawGesture, progress) {
    if (!overlayCtx || !overlayEl) return;
    const w = overlayEl.width;
    const h = overlayEl.height;
    overlayCtx.clearRect(0, 0, w, h);

    const accent = getComputedStyle(document.documentElement)
        .getPropertyValue('--hud-skeleton')
        .trim() || '#E8C170';

    overlayCtx.save();
    overlayCtx.lineWidth = Math.max(2, w / 220);
    overlayCtx.strokeStyle = accent;
    overlayCtx.globalAlpha = 0.78;

    for (const [i, j] of HAND_CONNECTIONS) {
        const a = landmarks[i];
        const b = landmarks[j];
        overlayCtx.beginPath();
        overlayCtx.moveTo(a.x * w, a.y * h);
        overlayCtx.lineTo(b.x * w, b.y * h);
        overlayCtx.stroke();
    }

    // 关节点
    for (let i = 0; i < landmarks.length; i++) {
        const pt = landmarks[i];
        const isPinchTip = rawGesture === 'PINCH' && (i === 4 || i === 8);
        overlayCtx.fillStyle = isPinchTip ? '#ffffff' : accent;
        overlayCtx.globalAlpha = isPinchTip ? 1.0 : 0.9;
        overlayCtx.beginPath();
        overlayCtx.arc(pt.x * w, pt.y * h, isPinchTip ? w / 72 : w / 115, 0, Math.PI * 2);
        overlayCtx.fill();
    }

    // 掌心蓄力环（直观显示 180ms/400ms 驻留确认进度）
    if (progress > 0 && rawGesture !== 'NONE') {
        const palm = landmarks[9];
        const r = Math.max(16, w / 16);
        overlayCtx.globalAlpha = 0.92;
        overlayCtx.lineWidth = Math.max(3, w / 130);
        overlayCtx.strokeStyle = 'rgba(255,255,255,0.22)';
        overlayCtx.beginPath();
        overlayCtx.arc(palm.x * w, palm.y * h, r, 0, Math.PI * 2);
        overlayCtx.stroke();

        overlayCtx.strokeStyle = accent;
        overlayCtx.beginPath();
        overlayCtx.arc(
            palm.x * w,
            palm.y * h,
            r,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * progress
        );
        overlayCtx.stroke();
    }

    overlayCtx.restore();
}
