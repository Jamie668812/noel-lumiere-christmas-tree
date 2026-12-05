/**
 * 确定性视频导出契约（?render=1，v3.0 联动冬夜天幕、丝带与多形态）。
 */
import { CONFIG, STATE } from './config.js';
import { THEMES, applyThemeCssVars } from './themes.js';
import { camera, composer, controls, mainGroup, updateSceneLighting } from './scene.js';
import { updateStarAndBase } from './tree.js';
import { updateGarland } from './garland.js';
import { updateWorld } from './world.js';
import { updateParticles } from './particle.js';
import { getPhotoGroupByIndex } from './photos.js';
import { updateSnow } from './snow.js';
import { smoothstep } from './utils.js';

export function getRenderOptions() {
    const params = new URLSearchParams(location.search);
    const active = params.get('render') === '1';
    const dur = parseFloat(params.get('duration') || '16');
    const duration = Number.isFinite(dur) && dur >= 4 ? dur : 16;
    const reqTheme = params.get('theme');
    const theme = reqTheme && THEMES[reqTheme] ? reqTheme : STATE.theme;
    return { active, duration, theme };
}

export function initRenderContract(duration) {
    STATE.renderMode = true;
    STATE.introDone = true;
    STATE.introElapsed = CONFIG.introDuration;

    document.body.classList.add('ui-hidden-all');
    if (controls) controls.enabled = false;
    applyThemeCssVars(STATE.theme);

    window.__ready = false;

    window.renderAt = (tRaw) => {
        const u = ((tRaw % duration) + duration) % duration;
        const s = u / duration; // [0, 1)

        const photo0 = getPhotoGroupByIndex(0);
        const photo1 = getPhotoGroupByIndex(1) || photo0;

        let mode = 'TREE';
        let fromMode = 'TREE';
        let toMode = 'TREE';
        let progressSec = duration * 0.25;
        let focusTargetMesh = null;
        let prevFocusMesh = null;
        let focusDim = 1.0;

        if (s < 0.25) {
            mode = 'TREE';
            fromMode = 'TREE';
            toMode = 'TREE';
            progressSec = 4.0;
        } else if (s < 0.50) {
            mode = 'SCATTER';
            fromMode = 'TREE';
            toMode = 'SCATTER';
            progressSec = (s - 0.25) * duration;
        } else if (s < 0.625) {
            mode = 'FOCUS';
            fromMode = 'SCATTER';
            toMode = 'FOCUS';
            progressSec = (s - 0.50) * duration;
            focusTargetMesh = photo0;
            focusDim = 1.0 - 0.35 * smoothstep(0, 0.45, progressSec);
        } else if (s < 0.75) {
            mode = 'FOCUS';
            fromMode = 'SCATTER';
            toMode = 'FOCUS';
            progressSec = (s - 0.625) * duration;
            focusTargetMesh = photo1;
            prevFocusMesh = photo0 !== photo1 ? photo0 : null;
            focusDim = 0.65;
        } else {
            mode = 'TREE';
            fromMode = 'SCATTER';
            toMode = 'TREE';
            progressSec = (s - 0.75) * duration;
            prevFocusMesh = photo1;
            focusDim = 0.65 + 0.35 * smoothstep(0, 0.7, progressSec);
        }

        const theta = s * Math.PI * 2;
        mainGroup.rotation.set(0.07 * Math.sin(theta), theta, 0);

        const camZ = CONFIG.camera.z - 5.5 * Math.pow(Math.sin(theta), 2);
        const camY = 2.5 + 2.8 * Math.sin(theta);
        camera.position.set(0, camY, camZ);
        camera.lookAt(0, CONFIG.camera.targetY, 0);
        camera.updateMatrixWorld(true);
        mainGroup.updateMatrixWorld(true);

        updateSceneLighting(u, focusDim, duration);
        updateParticles({
            mode,
            focusTargetMesh,
            elapsedSec: u,
            introElapsed: CONFIG.introDuration,
            introDone: true,
            loopDuration: duration,
            deterministic: {
                fromMode,
                toMode,
                prevFocusMesh,
                progressSec,
            },
        });
        updateGarland(u, mode, fromMode, progressSec, CONFIG.introDuration, true, duration, -1);
        updateWorld(u, mode, CONFIG.introDuration, true, duration, true);
        updateSnow(u);
        updateStarAndBase(u, mode, CONFIG.introDuration, true, duration, -1, true);

        composer.render();
    };
}

export function markRenderReady() {
    window.__ready = true;
}
