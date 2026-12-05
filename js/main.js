/**
 * 主控入口（v3.0）：
 *  - 多形态雕塑（TREE / HEART / SNOWFLAKE / SCATTER / FOCUS）
 *  - 冬夜空间世界 + 许愿流星 + 专属贺卡拆礼仪式 + 3D 魔法星尘拖尾
 *  - 实时互动与 ?render=1 确定性导片分流
 */
import * as THREE from 'three';
import { CONFIG, SHAPE_MODES, STATE, applyQuality } from './config.js';
import { THEMES, THEME_ORDER } from './themes.js';
import {
    camera,
    composer,
    controls,
    initScene,
    mainGroup,
    renderer,
    updateSceneLighting,
} from './scene.js';
import { createDust, createTree, updateStarAndBase } from './tree.js';
import { createGarland, updateGarland } from './garland.js';
import { createWorld, updateWorld } from './world.js';
import { createSnow, updateSnow } from './snow.js';
import {
    getPhotoGroupByIndex,
    getPhotoRecords,
    getRaycasterTargets,
    initPhotos,
    loadInitialPhotos,
    resolvePhotoGroupFromHit,
} from './photos.js';
import {
    getModeTransitionElapsed,
    notifyModeTransition,
    updateParticles,
} from './particle.js';
import { initGestureControls } from './gestures.js';
import { initWishSystem, launchWish, parseGreetingFromHash, updateWishSystem } from './wish.js';
import { initMagicTrail, updateMagicTrail } from './magic_trail.js';
import {
    hideLoader,
    initUI,
    setGestureDebugText,
    setGestureStatusText,
    showGreetingBanner,
    showGreetingGiftEnvelope,
    showToast,
    showWishBanner,
    syncAudioButton,
    syncModeButtons,
    syncPhotoFocusBar,
    syncThemeButtons,
    updateCameraDelegate,
    updateCameraDevices,
    updateCameraUI,
} from './ui.js';
import { playSfx, setAudioMuted } from './audio.js';
import { getRenderOptions, initRenderContract, markRenderReady } from './render_contract.js';

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
const pointerDownPos = { x: 0, y: 0 };

let lastFrameMs = 0;
let starSfxPlayed = false;

// 回忆巡礼状态机
let tourElapsed = 0;
let tourStage = 0;
const TOUR_STEPS = [
    { mode: 'TREE',      hold: 4.5 },
    { mode: 'HEART',     hold: 4.0 },
    { mode: 'SNOWFLAKE', hold: 4.0 },
    { mode: 'SCATTER',   hold: 3.5 },
    { mode: 'FOCUS',     hold: 3.0, photoOffset: 0 },
    { mode: 'FOCUS',     hold: 3.0, photoOffset: 1 },
];

async function boot() {
    applyQuality();

    const renderOpts = getRenderOptions();
    const greeting = !renderOpts.active ? parseGreetingFromHash() : null;

    if (renderOpts.active) {
        STATE.theme = renderOpts.theme;
        STATE.prevTheme = renderOpts.theme;
    } else if (greeting) {
        if (greeting.theme && THEMES[greeting.theme]) {
            STATE.theme = greeting.theme;
            STATE.prevTheme = greeting.theme;
        }
        STATE.greeting = { active: true, to: greeting.to, msg: greeting.msg, from: greeting.from };
    }

    const demoMode = new URLSearchParams(location.search).get('demo') === '1';
    if (demoMode && !renderOpts.active) {
        STATE.tourMode = true;
        document.body.classList.add('ui-hidden-all');
    }

    initScene();
    createWorld();
    createTree();
    createGarland();
    createDust();
    createSnow(renderOpts.active ? renderOpts.duration : 16);
    initPhotos();

    if (renderOpts.active) {
        initRenderContract(renderOpts.duration);
        await loadInitialPhotos();
        if (document.fonts?.ready) {
            await document.fonts.ready.catch(() => {});
        }
        window.renderAt(0);
        hideLoader(true);
        markRenderReady();
        return;
    }

    initWishSystem();
    initMagicTrail({ onBrush: () => playSfx('brush') });

    initUI({
        onModeChange: setMode,
        onSelectTheme: selectTheme,
        onStepPhoto: stepFocusedPhoto,
        onToggleTour: toggleTourMode,
        onSubmitWish: handleWishSubmit,
        onOpenGiftEnvelope: async () => {
            // 拆开专属圣诞礼物：合法解锁内置 BGM + 重放开场点亮仪式 + 展示祝福
            STATE.introElapsed = 0;
            STATE.introDone = false;
            starSfxPlayed = false;
            const ok = await setAudioMuted(false);
            syncAudioButton(ok);
            if (greeting?.shape && SHAPE_MODES.includes(greeting.shape)) {
                setMode(greeting.shape);
            }
            showGreetingBanner(STATE.greeting);
        },
    });

    initGestureControls({
        onModeChange: setMode,
        onNextPhoto: () => stepFocusedPhoto(1),
        onPrevPhoto: () => stepFocusedPhoto(-1),
        onCycleTheme: cycleTheme,
        onStatusText: setGestureStatusText,
        onDebugText: setGestureDebugText,
        onDelegateChange: updateCameraDelegate,
        onDevicesChange: updateCameraDevices,
        onCameraStateChange: updateCameraUI,
    });

    bindRaycaster();

    if (greeting) {
        showGreetingGiftEnvelope(greeting);
    }

    // 支持在同一标签页内直接粘贴 #to=... 专属链接即时触发拆礼屏
    window.addEventListener('hashchange', () => {
        const nextGreeting = parseGreetingFromHash();
        if (!nextGreeting) return;
        STATE.greeting = {
            active: true,
            to: nextGreeting.to,
            msg: nextGreeting.msg,
            from: nextGreeting.from,
        };
        if (nextGreeting.theme && THEMES[nextGreeting.theme]) {
            selectTheme(nextGreeting.theme);
        }
        showGreetingGiftEnvelope(nextGreeting);
    });

    lastFrameMs = performance.now();
    requestAnimationFrame(animate);
    hideLoader();
    loadInitialPhotos();
}

function handleWishSubmit(text) {
    const ok = launchWish(text, (wishText) => {
        playSfx('wish');
        showWishBanner(wishText);
    });
    if (ok) {
        playSfx('scatter');
        showToast('✨ 心愿流星已升空，正在飞向树顶星…');
    }
}

function setMode(nextMode, explicitTarget = null) {
    const allowed = ['TREE', 'HEART', 'SNOWFLAKE', 'SCATTER', 'FOCUS'];
    if (!allowed.includes(nextMode)) return;

    if (nextMode === 'FOCUS') {
        const records = getPhotoRecords();
        if (!records.length) return;

        let target = explicitTarget;
        if (!target) {
            const nextIdx =
                STATE.focusedPhotoIndex >= 0
                    ? (STATE.focusedPhotoIndex + 1) % records.length
                    : 0;
            STATE.focusedPhotoIndex = nextIdx;
            target = records[nextIdx].group;
        } else {
            STATE.focusedPhotoIndex = records.findIndex((r) => r.group === target);
        }
        STATE.focusTarget = target;
    } else {
        STATE.focusTarget = null;
        if (nextMode !== 'SCATTER') {
            STATE.lastShapeMode = nextMode;
        }
    }

    const changed = STATE.mode !== nextMode || nextMode === 'FOCUS';
    STATE.mode = nextMode;
    notifyModeTransition(nextMode, STATE.elapsed);
    syncModeButtons();
    syncPhotoFocusBar();

    if (changed) {
        if (nextMode === 'SCATTER') playSfx('scatter');
        else if (nextMode === 'FOCUS') playSfx('focus');
        else playSfx('tree');
    }
}

function stepFocusedPhoto(delta) {
    const records = getPhotoRecords();
    if (!records.length) return;
    const base = STATE.focusedPhotoIndex >= 0 ? STATE.focusedPhotoIndex : 0;
    const nextIdx = ((base + delta) % records.length + records.length) % records.length;
    STATE.focusedPhotoIndex = nextIdx;
    setMode('FOCUS', records[nextIdx].group);
}

function selectTheme(id) {
    if (!THEMES[id] || id === STATE.theme) return;
    STATE.prevTheme = STATE.theme;
    STATE.theme = id;
    STATE.themeBlend = 0;
    syncThemeButtons();
    playSfx('theme');
    showToast(`主题已切换：${THEMES[id].name}`);
}

function cycleTheme() {
    const idx = THEME_ORDER.indexOf(STATE.theme);
    const nextId = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    selectTheme(nextId);
}

function toggleTourMode() {
    STATE.tourMode = !STATE.tourMode;
    tourElapsed = 0;
    tourStage = 0;
    syncModeButtons();
    if (STATE.tourMode) {
        setMode('TREE');
        showToast('开启多形态巡礼模式（拖拽或按键随时接管）');
    } else {
        showToast('已退出巡礼模式');
    }
}

function bindRaycaster() {
    const canvas = renderer.domElement;

    canvas.addEventListener('pointerdown', (e) => {
        pointerDownPos.x = e.clientX;
        pointerDownPos.y = e.clientY;
    });

    canvas.addEventListener('pointermove', (e) => {
        if (STATE.renderMode || STATE.userControllingCamera) return;
        const rect = canvas.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(getRaycasterTargets(), true);
        const hitGroup = hits.length > 0 ? resolvePhotoGroupFromHit(hits[0].object) : null;
        STATE.hoveredPhotoGroup = hitGroup;
        canvas.style.cursor = hitGroup ? 'pointer' : 'grab';
    }, { passive: true });

    canvas.addEventListener('pointerup', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moveDist > 6) return;

        const rect = canvas.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(getRaycasterTargets(), true);
        if (hits.length > 0) {
            const group = resolvePhotoGroupFromHit(hits[0].object);
            if (group) {
                STATE.tourMode = false;
                setMode('FOCUS', group);
                return;
            }
        }
        if (STATE.mode === 'FOCUS') {
            setMode(STATE.lastShapeMode || 'TREE');
        }
    });
}

function updateTour(dt) {
    if (!STATE.tourMode) return;
    tourElapsed += dt;
    const cur = TOUR_STEPS[tourStage];
    if (tourElapsed < cur.hold) return;

    tourElapsed = 0;
    tourStage = (tourStage + 1) % TOUR_STEPS.length;
    const next = TOUR_STEPS[tourStage];
    if (next.mode === 'FOCUS') {
        const target = getPhotoGroupByIndex(next.photoOffset || 0);
        setMode('FOCUS', target);
    } else {
        setMode(next.mode);
    }
}

function animate(nowMs) {
    requestAnimationFrame(animate);

    const dt = Math.min((nowMs - lastFrameMs) / 1000, 0.1);
    lastFrameMs = nowMs;
    STATE.elapsed += dt;

    if (!STATE.introDone) {
        STATE.introElapsed += dt;
        if (!starSfxPlayed && STATE.introElapsed >= 2.35) {
            starSfxPlayed = true;
            playSfx('star');
        }
        if (STATE.introElapsed >= CONFIG.introDuration) {
            STATE.introDone = true;
        }
    }

    if (STATE.themeBlend < 1) {
        STATE.themeBlend = Math.min(1, STATE.themeBlend + dt / CONFIG.themeTransitionDuration);
    }

    updateTour(dt);
    updateRotation(dt);
    updateWishSystem(dt);
    updateMagicTrail(dt, STATE.elapsed);

    controls.update();
    mainGroup.updateMatrixWorld(true);

    const focusDim = STATE.mode === 'FOCUS' ? 0.65 : 1.0;
    updateSceneLighting(STATE.elapsed, focusDim, 16);

    const transElapsed = getModeTransitionElapsed(STATE.elapsed);

    updateParticles({
        mode: STATE.mode,
        focusTargetMesh: STATE.focusTarget,
        elapsedSec: STATE.elapsed,
        introElapsed: STATE.introElapsed,
        introDone: STATE.introDone,
        loopDuration: 16,
        wishWaveElapsed: STATE.wishWaveElapsed,
    });
    updateGarland(
        STATE.elapsed,
        STATE.mode,
        STATE.prevMode,
        transElapsed,
        STATE.introElapsed,
        STATE.introDone,
        16,
        STATE.wishWaveElapsed
    );
    updateWorld(STATE.elapsed, STATE.mode, STATE.introElapsed, STATE.introDone, 16, false);
    updateSnow(STATE.elapsed);
    updateStarAndBase(
        STATE.elapsed,
        STATE.mode,
        STATE.introElapsed,
        STATE.introDone,
        16,
        STATE.wishWaveElapsed,
        false
    );

    composer.render();
}

function updateRotation(dt) {
    if (STATE.mode === 'SCATTER' && STATE.hand.detected) {
        const targetY = STATE.hand.x * Math.PI * 0.9;
        const targetX = STATE.hand.y * Math.PI * 0.24;
        const k = 1 - Math.exp(-4.2 * dt);
        STATE.rotation.y += (targetY - STATE.rotation.y) * k;
        STATE.rotation.x += (targetX - STATE.rotation.x) * k;
    } else if (!STATE.userControllingCamera) {
        if (STATE.mode === 'SNOWFLAKE') {
            // 六芒雪花优雅小幅摆动展示正面晶型，避免转成侧边一条线
            const targetY = Math.sin(STATE.elapsed * 0.48) * 0.42;
            const k = 1 - Math.exp(-3.0 * dt);
            STATE.rotation.y += (targetY - STATE.rotation.y) * k;
            STATE.rotation.x += (0 - STATE.rotation.x) * k;
        } else {
            const spin =
                STATE.mode === 'FOCUS' ? 0.06
                : STATE.mode === 'HEART' ? 0.22
                : STATE.mode === 'TREE' ? 0.26
                : 0.14;
            STATE.rotation.y += spin * dt;
            const k = 1 - Math.exp(-2.5 * dt);
            STATE.rotation.x += (0 - STATE.rotation.x) * k;
        }
    }
    mainGroup.rotation.y = STATE.rotation.y;
    mainGroup.rotation.x = STATE.rotation.x;
}

boot();
