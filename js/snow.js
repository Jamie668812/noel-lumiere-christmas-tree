/**
 * 双层景深雪花系统（远景细碎星雪 + 近景大尺寸柔焦虚化雪花）。
 * 位置全部由绝对时间 elapsedSec 确定性计算，支持无缝循环 renderAt(t)。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { scene, themeMaterials } from './scene.js';
import { getTheme } from './themes.js';
import { createSnowflakeTexture, mulberry32 } from './utils.js';

const AREA = { x: 96, y: 58, z: 68 };
const HALF_Y = AREA.y / 2;

let farLayer = null;
let nearLayer = null;

function buildSnowLayer(count, size, opacity, bokeh, seedOffset, speedRange, loopDuration = 16) {
    if (!count) return null;

    const rand = mulberry32(CONFIG.seed + seedOffset);
    const positions = new Float32Array(count * 3);
    const baseX = new Float32Array(count);
    const baseY = new Float32Array(count);
    const baseZ = new Float32Array(count);
    const fallSpeed = new Float32Array(count);
    const swayAmp = new Float32Array(count);
    const swayFreq = new Float32Array(count);
    const phase = new Float32Array(count);
    const tauLoop = (Math.PI * 2) / Math.max(loopDuration, 1);

    for (let i = 0; i < count; i++) {
        baseX[i] = (rand() - 0.5) * AREA.x;
        baseY[i] = (rand() - 0.5) * AREA.y;
        baseZ[i] = bokeh
            ? 14 + rand() * 34 // 近景雪花位于树前到镜头间，营造景深
            : -24 + rand() * 44;

        positions[i * 3] = baseX[i];
        positions[i * 3 + 1] = baseY[i];
        positions[i * 3 + 2] = baseZ[i];

        // 速度在 [min, max] 内取整数倍于 AREA.y / loopDuration，保证循环无缝衔接
        const mult = 1 + Math.floor(rand() * 2);
        fallSpeed[i] = speedRange[0] * mult;
        swayAmp[i] = (bokeh ? 0.9 : 0.45) + rand() * 0.6;
        swayFreq[i] = tauLoop * (2 + Math.floor(rand() * 3));
        phase[i] = rand() * Math.PI * 2;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const theme = getTheme(STATE.theme);
    const material = new THREE.PointsMaterial({
        color: theme.materials.snow,
        size,
        map: createSnowflakeTexture(bokeh),
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);

    return { points, material, count, baseX, baseY, baseZ, fallSpeed, swayAmp, swayFreq, phase };
}

export function createSnow(loopDuration = 16) {
    const unitSpeed = AREA.y / Math.max(loopDuration, 1);
    farLayer = buildSnowLayer(
        CONFIG.particles.snowFarCount,
        0.42,
        0.72,
        false,
        701,
        [unitSpeed, unitSpeed * 2],
        loopDuration
    );
    nearLayer = buildSnowLayer(
        CONFIG.particles.snowNearCount,
        1.15,
        0.34,
        true,
        702,
        [unitSpeed * 2, unitSpeed * 3],
        loopDuration
    );

    if (farLayer) themeMaterials.snowFar = farLayer.material;
    if (nearLayer) themeMaterials.snowNear = nearLayer.material;
}

function updateLayer(layer, t) {
    if (!layer) return;
    const pos = layer.points.geometry.attributes.position.array;
    const { count, baseX, baseY, baseZ, fallSpeed, swayAmp, swayFreq, phase } = layer;

    for (let i = 0; i < count; i++) {
        // 纯时间 t 取模下落，保证任意 t 无缝循环与确定性 seek
        const rawY = baseY[i] - fallSpeed[i] * t;
        const wrappedY = ((((rawY + HALF_Y) % AREA.y) + AREA.y) % AREA.y) - HALF_Y;
        const swayX = Math.sin(t * swayFreq[i] + phase[i]) * swayAmp[i];

        pos[i * 3] = baseX[i] + swayX;
        pos[i * 3 + 1] = wrappedY;
        pos[i * 3 + 2] = baseZ[i];
    }
    layer.points.geometry.attributes.position.needsUpdate = true;
}

export function updateSnow(elapsedSec) {
    updateLayer(farLayer, elapsedSec);
    updateLayer(nearLayer, elapsedSec);
}
