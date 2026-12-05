/**
 * 界面控制层（v3.0）：
 *  - 多形态雕塑切换（圣诞树/爱心/雪花/星云）、3 主题切换
 *  - 许愿流星输入条 + 专属贺卡生成与拆礼信封仪式
 *  - 内置 6 曲目点唱机（开关 + 切歌 + 本地 MP3）
 *  - 按需摄像头控制、拍立得配文条、海报与短片导出
 */
import { STATE } from './config.js';
import { THEME_ORDER, applyThemeCssVars } from './themes.js';
import {
    getPhotoRecordByGroup,
    handleImageUpload,
    updatePhotoCaption,
} from './photos.js';
import { recordShareClip, saveImage } from './capture.js';
import { getCurrentTrackTitle, loadCustomBgmFile, nextTrack, toggleAudio } from './audio.js';
import { startCamera, switchCameraDevice, toggleCamera } from './gestures.js';
import { buildGreetingShareUrl, loadSavedWishes } from './wish.js';

const SEEN_KEY = 'grand-luxury-tree:onboarded:v3';

let els = {};
let handlers = {};
let toastTimer = 0;
let wishBannerTimer = 0;
let isRecording = false;

export function initUI(cb = {}) {
    handlers = cb;
    els = {
        loader: document.getElementById('loader'),
        onboarding: document.getElementById('onboarding'),
        webcamWrapper: document.getElementById('webcam-wrapper'),
        statusInfo: document.getElementById('status-info'),
        debugInfo: document.getElementById('debug-info'),
        delegateBadge: document.getElementById('webcam-delegate'),
        retryCamBtn: document.getElementById('retry-cam-btn'),
        switchCamBtn: document.getElementById('switch-cam-btn'),
        closeCamBtn: document.getElementById('close-cam-btn'),
        camToggleBtn: document.getElementById('cam-toggle-btn'),
        audioBtn: document.getElementById('audio-btn'),
        nextTrackBtn: document.getElementById('next-track-btn'),
        bgmInput: document.getElementById('bgm-input'),
        tourBtn: document.getElementById('tour-btn'),
        modeTreeBtn: document.getElementById('mode-tree-btn'),
        modeHeartBtn: document.getElementById('mode-heart-btn'),
        modeSnowBtn: document.getElementById('mode-snow-btn'),
        modeScatterBtn: document.getElementById('mode-scatter-btn'),
        wishToggleBtn: document.getElementById('wish-toggle-btn'),
        wishBar: document.getElementById('wish-bar'),
        wishInput: document.getElementById('wish-input'),
        wishSendBtn: document.getElementById('wish-send-btn'),
        wishCloseBtn: document.getElementById('wish-close-btn'),
        wishBanner: document.getElementById('wish-banner'),
        giftBtn: document.getElementById('gift-btn'),
        giftModal: document.getElementById('gift-modal'),
        giftToInput: document.getElementById('gift-to-input'),
        giftMsgInput: document.getElementById('gift-msg-input'),
        giftFromInput: document.getElementById('gift-from-input'),
        giftCopyBtn: document.getElementById('gift-copy-btn'),
        giftCloseBtn: document.getElementById('gift-close-btn'),
        giftEnvelope: document.getElementById('gift-envelope'),
        giftEnvTitle: document.getElementById('gift-env-title'),
        giftEnvFrom: document.getElementById('gift-env-from'),
        giftEnvOpenBtn: document.getElementById('gift-env-open-btn'),
        greetingBanner: document.getElementById('greeting-banner'),
        fileInput: document.getElementById('file-input'),
        folderInput: document.getElementById('folder-input'),
        saveBtn: document.getElementById('save-btn'),
        recordBtn: document.getElementById('record-btn'),
        helpBtn: document.getElementById('help-btn'),
        onboardingClose: document.getElementById('onboarding-close'),
        themeButtons: document.querySelectorAll('.theme-pill'),
        photoBar: document.getElementById('photo-bar'),
        photoPrevBtn: document.getElementById('photo-prev-btn'),
        photoNextBtn: document.getElementById('photo-next-btn'),
        photoCloseBtn: document.getElementById('photo-close-btn'),
        captionInput: document.getElementById('caption-input'),
        dateInput: document.getElementById('date-input'),
        captionSaveBtn: document.getElementById('caption-save-btn'),
        toast: document.getElementById('toast'),
        titleEl: document.getElementById('scene-title'),
    };

    applyThemeCssVars(STATE.theme);
    syncThemeButtons();
    syncModeButtons();

    els.fileInput?.addEventListener('change', (e) =>
        handleImageUpload(e, (n) => showToast(`已挂载 ${n} 张拍立得照片`))
    );
    els.folderInput?.addEventListener('change', (e) =>
        handleImageUpload(e, (n) => showToast(`已从文件夹导入 ${n} 张照片`))
    );

    els.camToggleBtn?.addEventListener('click', () => toggleCamera());
    els.closeCamBtn?.addEventListener('click', () => toggleCamera());
    els.switchCamBtn?.addEventListener('click', () => switchCameraDevice());
    els.retryCamBtn?.addEventListener('click', () => startCamera());

    els.modeTreeBtn?.addEventListener('click', () => handlers.onModeChange?.('TREE'));
    els.modeHeartBtn?.addEventListener('click', () => handlers.onModeChange?.('HEART'));
    els.modeSnowBtn?.addEventListener('click', () => handlers.onModeChange?.('SNOWFLAKE'));
    els.modeScatterBtn?.addEventListener('click', () => handlers.onModeChange?.('SCATTER'));
    els.tourBtn?.addEventListener('click', () => handlers.onToggleTour?.());

    // 内置点唱机：开关 + 切歌 + 自定义 MP3
    els.audioBtn?.addEventListener('click', async () => {
        const playing = await toggleAudio();
        syncAudioButton(playing);
        showToast(playing ? `🎵 ${getCurrentTrackTitle()}` : '已静音');
    });
    els.nextTrackBtn?.addEventListener('click', async () => {
        const title = await nextTrack();
        syncAudioButton(true);
        showToast(`⏭ 切歌：${title}`);
    });
    els.bgmInput?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        const ok = await loadCustomBgmFile(file);
        syncAudioButton(ok);
        if (ok) showToast(`🎵 正在播放：${file.name}`);
    });

    // 许愿流星条
    els.wishToggleBtn?.addEventListener('click', () => {
        if (!els.wishBar) return;
        const show = els.wishBar.hidden;
        els.wishBar.hidden = !show;
        if (show) {
            const saved = loadSavedWishes();
            if (saved.length && els.wishInput && !els.wishInput.value) {
                els.wishInput.placeholder = `例如：${saved[0]}`;
            }
            els.wishInput?.focus();
        }
    });
    els.wishCloseBtn?.addEventListener('click', () => {
        if (els.wishBar) els.wishBar.hidden = true;
    });
    const submitWish = () => {
        const val = els.wishInput?.value?.trim();
        if (!val) {
            showToast('先写下一句圣诞愿望吧 ✨');
            return;
        }
        handlers.onSubmitWish?.(val);
        els.wishInput.value = '';
        if (els.wishBar) els.wishBar.hidden = true;
    };
    els.wishSendBtn?.addEventListener('click', submitWish);
    els.wishInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitWish();
    });

    // 专属贺卡制作与复制链接
    els.giftBtn?.addEventListener('click', () => {
        if (els.giftModal) els.giftModal.hidden = false;
    });
    els.giftCloseBtn?.addEventListener('click', () => {
        if (els.giftModal) els.giftModal.hidden = true;
    });
    els.giftCopyBtn?.addEventListener('click', onCopyGreetingLink);

    els.giftEnvOpenBtn?.addEventListener('click', () => {
        if (els.giftEnvelope) els.giftEnvelope.hidden = true;
        handlers.onOpenGiftEnvelope?.();
    });

    els.themeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.theme;
            if (id) handlers.onSelectTheme?.(id);
        });
    });

    els.photoPrevBtn?.addEventListener('click', () => handlers.onStepPhoto?.(-1));
    els.photoNextBtn?.addEventListener('click', () => handlers.onStepPhoto?.(1));
    els.photoCloseBtn?.addEventListener('click', () => handlers.onModeChange?.(STATE.lastShapeMode || 'TREE'));
    els.captionSaveBtn?.addEventListener('click', onSaveCaption);
    els.captionInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') onSaveCaption();
    });

    els.saveBtn?.addEventListener('click', onSavePoster);
    els.recordBtn?.addEventListener('click', onRecordClip);
    els.helpBtn?.addEventListener('click', () => toggleOnboarding(true));
    els.onboardingClose?.addEventListener('click', () => toggleOnboarding(false));

    window.addEventListener('keydown', onKeyDown);

    // 若是专属礼物链接进入，跳过普通新手引导，直接呈现拆礼信封
    if (!STATE.renderMode && !STATE.tourMode && !STATE.greeting.active && !hasSeenOnboarding()) {
        toggleOnboarding(true);
    }
}

async function onCopyGreetingLink() {
    const url = buildGreetingShareUrl({
        to: els.giftToInput?.value || '亲爱的你',
        msg: els.giftMsgInput?.value || '愿冬夜星光与温暖常伴左右，圣诞快乐！',
        from: els.giftFromInput?.value || '你的朋友',
        theme: STATE.theme,
        shape: STATE.mode === 'FOCUS' ? STATE.lastShapeMode : STATE.mode,
    });
    try {
        await navigator.clipboard.writeText(url);
        showToast('🎁 专属圣诞贺卡链接已复制，快发给 TA 吧！');
    } catch {
        prompt('复制以下专属圣诞贺卡链接发给 TA：', url);
    }
    if (els.giftModal) els.giftModal.hidden = true;
}

export function showGreetingGiftEnvelope(greeting) {
    if (!els.giftEnvelope) return;
    if (els.giftEnvTitle) {
        els.giftEnvTitle.textContent = greeting.to ? `致 ${greeting.to}` : '有一份专属圣诞礼物';
    }
    if (els.giftEnvFrom) {
        els.giftEnvFrom.textContent = greeting.from
            ? `来自 ${greeting.from} 的冬日星光祝福`
            : '点击拆开这份冬日星光祝福';
    }
    els.giftEnvelope.hidden = false;
}

export function showGreetingBanner(greeting) {
    if (!els.greetingBanner) return;
    const parts = [];
    if (greeting.to) parts.push(`To ${greeting.to}`);
    if (greeting.msg) parts.push(greeting.msg);
    if (greeting.from) parts.push(`—— ${greeting.from}`);
    els.greetingBanner.textContent = parts.join(' · ');
    els.greetingBanner.hidden = parts.length === 0;
}

export function showWishBanner(text) {
    if (!els.wishBanner) return;
    els.wishBanner.textContent = `✦ 心愿已寄往星辰：「${text}」 ✦`;
    els.wishBanner.classList.add('is-visible');
    clearTimeout(wishBannerTimer);
    wishBannerTimer = setTimeout(() => {
        els.wishBanner.classList.remove('is-visible');
    }, 5200);
}

function onSaveCaption() {
    if (!STATE.focusTarget) return;
    const rec = updatePhotoCaption(
        STATE.focusTarget,
        els.captionInput?.value || '',
        els.dateInput?.value || ''
    );
    if (rec) showToast('已更新拍立得配文');
}

export function syncPhotoFocusBar() {
    if (!els.photoBar) return;
    const active = STATE.mode === 'FOCUS' && STATE.focusTarget && !STATE.renderMode;
    els.photoBar.hidden = !active;
    if (!active) return;

    const rec = getPhotoRecordByGroup(STATE.focusTarget);
    if (rec) {
        if (els.captionInput) els.captionInput.value = rec.caption;
        if (els.dateInput) els.dateInput.value = rec.date;
    }
}

export function syncThemeButtons() {
    applyThemeCssVars(STATE.theme);
    els.themeButtons?.forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.theme === STATE.theme);
    });
}

export function syncModeButtons() {
    els.modeTreeBtn?.classList.toggle('is-active', STATE.mode === 'TREE');
    els.modeHeartBtn?.classList.toggle('is-active', STATE.mode === 'HEART');
    els.modeSnowBtn?.classList.toggle('is-active', STATE.mode === 'SNOWFLAKE');
    els.modeScatterBtn?.classList.toggle('is-active', STATE.mode === 'SCATTER');
    els.tourBtn?.classList.toggle('is-active', STATE.tourMode);
}

export function syncAudioButton(playing) {
    if (!els.audioBtn) return;
    els.audioBtn.classList.toggle('is-active', playing);
    const label = els.audioBtn.querySelector('.btn-label');
    if (label) label.textContent = playing ? '音乐开' : '音乐';
}

export function updateCameraUI(status, message) {
    if (els.statusInfo && message) els.statusInfo.textContent = message;

    const showWrapper = status === 'loading' || status === 'ready' || status === 'error';
    if (els.webcamWrapper) {
        els.webcamWrapper.hidden = !showWrapper;
        els.webcamWrapper.dataset.status = status;
    }
    if (els.retryCamBtn) {
        els.retryCamBtn.hidden = status !== 'error';
    }
    if (els.camToggleBtn) {
        const active = status === 'ready' || status === 'loading';
        els.camToggleBtn.classList.toggle('is-active', active);
        const label = els.camToggleBtn.querySelector('.btn-label');
        if (label) {
            label.textContent = status === 'loading' ? '连接中…' : active ? '关闭手势' : '手势';
        }
    }
}

export function updateCameraDelegate(delegate) {
    if (!els.delegateBadge) return;
    els.delegateBadge.hidden = !delegate;
    if (delegate) els.delegateBadge.textContent = delegate;
}

export function updateCameraDevices(devices) {
    if (!els.switchCamBtn) return;
    els.switchCamBtn.hidden = !devices || devices.length < 2;
}

export function setGestureStatusText(text) {
    if (els.statusInfo) els.statusInfo.textContent = text;
}

export function setGestureDebugText(text) {
    if (els.debugInfo) els.debugInfo.textContent = text;
}

export function showToast(msg) {
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        els.toast.classList.remove('is-visible');
    }, 2400);
}

function hasSeenOnboarding() {
    try {
        return localStorage.getItem(SEEN_KEY) === '1';
    } catch {
        return false;
    }
}

export function toggleOnboarding(show) {
    if (!els.onboarding) return;
    els.onboarding.hidden = !show;
    if (!show) {
        try {
            localStorage.setItem(SEEN_KEY, '1');
        } catch {
            // ignore
        }
    }
}

async function onSavePoster() {
    const btn = els.saveBtn;
    const label = btn?.querySelector('.btn-label');
    if (btn) btn.disabled = true;
    if (label) label.textContent = '生成中…';

    try {
        const title = els.titleEl?.textContent?.trim() || 'Merry Christmas';
        const sub = STATE.greeting.msg || 'WINTER MEMORIES · 2026';
        const ok = await saveImage(title, sub);
        showToast(ok ? '已保存高清圣诞海报 PNG' : '弹窗被拦截，未能自动保存');
    } catch (err) {
        console.error('[capture] 保存失败:', err);
        showToast('导出失败，请重试');
    } finally {
        if (btn) btn.disabled = false;
        if (label) label.textContent = '海报';
    }
}

async function onRecordClip() {
    if (isRecording) return;
    const btn = els.recordBtn;
    const label = btn?.querySelector('.btn-label');
    const prevTour = STATE.tourMode;

    try {
        await recordShareClip({
            durationMs: 10000,
            onStart: () => {
                isRecording = true;
                STATE.tourMode = true;
                syncModeButtons();
                if (btn) btn.classList.add('is-active');
                showToast('开始录制 10 秒圣诞巡礼短片…');
            },
            onProgress: (p) => {
                if (label) label.textContent = `${Math.round(p * 100)}%`;
            },
            onFinish: (ok) => {
                isRecording = false;
                STATE.tourMode = prevTour;
                syncModeButtons();
                if (btn) btn.classList.remove('is-active');
                if (label) label.textContent = '录短片';
                showToast(ok ? '10 秒短片已导出！' : '录制完成，请检查下载权限');
            },
        });
    } catch (err) {
        isRecording = false;
        STATE.tourMode = prevTour;
        syncModeButtons();
        if (btn) btn.classList.remove('is-active');
        if (label) label.textContent = '录短片';
        showToast(err?.message || '当前浏览器不支持直接录屏');
    }
}

function onKeyDown(e) {
    if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target?.isContentEditable
    ) {
        if (e.key === 'Escape') e.target.blur();
        return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || STATE.renderMode) return;

    if (e.key === 'Escape') {
        if (els.giftModal && !els.giftModal.hidden) els.giftModal.hidden = true;
        else if (els.wishBar && !els.wishBar.hidden) els.wishBar.hidden = true;
        else if (els.onboarding && !els.onboarding.hidden) toggleOnboarding(false);
        else if (STATE.mode === 'FOCUS') handlers.onModeChange?.(STATE.lastShapeMode || 'TREE');
        return;
    }

    switch (e.key.toLowerCase()) {
        case 'h':
            document.body.classList.toggle('ui-hidden-all');
            break;
        case 'd':
            document.body.classList.toggle('debug-visible');
            break;
        case 't':
            handlers.onModeChange?.('TREE');
            break;
        case 'l':
            handlers.onModeChange?.('HEART');
            break;
        case 'k':
            handlers.onModeChange?.('SNOWFLAKE');
            break;
        case 's':
            handlers.onModeChange?.('SCATTER');
            break;
        case 'f':
            handlers.onModeChange?.('FOCUS');
            break;
        case 'c':
            toggleCamera();
            break;
        case 'm':
            toggleAudio().then((playing) => {
                syncAudioButton(playing);
                showToast(playing ? `🎵 ${getCurrentTrackTitle()}` : '已静音');
            });
            break;
        case 'n':
            nextTrack().then((title) => {
                syncAudioButton(true);
                showToast(`⏭ 切歌：${title}`);
            });
            break;
        case 'p':
            handlers.onToggleTour?.();
            break;
        case '1':
        case '2':
        case '3': {
            const idx = Number(e.key) - 1;
            const themeId = THEME_ORDER[idx];
            if (themeId) handlers.onSelectTheme?.(themeId);
            break;
        }
        case 'arrowleft':
            if (STATE.mode === 'FOCUS') handlers.onStepPhoto?.(-1);
            break;
        case 'arrowright':
            if (STATE.mode === 'FOCUS') handlers.onStepPhoto?.(1);
            break;
    }
}

export function hideLoader(immediate = false) {
    const loader = els.loader || document.getElementById('loader');
    if (!loader) return;
    if (immediate) {
        loader.remove();
        return;
    }
    loader.style.opacity = '0';
    setTimeout(() => loader.remove(), 750);
}
