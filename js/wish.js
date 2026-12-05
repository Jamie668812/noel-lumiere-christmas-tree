/**
 * 许愿流星、树顶礼花爆发与零后端专属贺卡 URL 编解码系统（v3.0）。
 */
import * as THREE from 'three';
import { STATE } from './config.js';
import { scene } from './scene.js';
import { getStarWorldPosition } from './tree.js';
import { getTheme } from './themes.js';
import { createSnowflakeTexture } from './utils.js';

const WISH_STORAGE_KEY = 'grand-luxury-tree:wishes:v3';
const TAIL_COUNT = 48;
const BURST_COUNT = 76;

let wishGroup = null;
let meteorHead = null;
let tailPoints = null;
let tailPositions = null;
let burstPoints = null;
let burstPositions = null;
let burstVelocities = null;

let activeFlight = null; // { elapsed, duration, text, targetPos, onApex }
let burstElapsed = -1;

const _curPos = new THREE.Vector3();

export function initWishSystem() {
    wishGroup = new THREE.Group();
    scene.add(wishGroup);

    const glowTex = createSnowflakeTexture(true);

    // 流星主体光核
    meteorHead = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: glowTex,
            color: '#FFF4CC',
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
    );
    meteorHead.scale.set(2.4, 2.4, 1);
    meteorHead.visible = false;
    wishGroup.add(meteorHead);

    // 流星长拖尾
    tailPositions = new Float32Array(TAIL_COUNT * 3);
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute('position', new THREE.BufferAttribute(tailPositions, 3));
    tailPoints = new THREE.Points(
        tailGeo,
        new THREE.PointsMaterial({
            color: '#FFE299',
            size: 0.72,
            map: glowTex,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
    );
    tailPoints.visible = false;
    tailPoints.frustumCulled = false;
    wishGroup.add(tailPoints);

    // 树顶星命中礼花粒子
    burstPositions = new Float32Array(BURST_COUNT * 3);
    burstVelocities = new Float32Array(BURST_COUNT * 3);
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPositions, 3));
    burstPoints = new THREE.Points(
        burstGeo,
        new THREE.PointsMaterial({
            color: '#FFE8A8',
            size: 0.82,
            map: glowTex,
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
    );
    burstPoints.visible = false;
    burstPoints.frustumCulled = false;
    wishGroup.add(burstPoints);
}

export function launchWish(text, onApex) {
    const clean = (text || '').trim().slice(0, 36);
    if (!clean) return false;

    const theme = getTheme(STATE.theme);
    const accent = theme.materials.garland.color;
    meteorHead.material.color.set(accent);
    tailPoints.material.color.set(accent);
    burstPoints.material.color.set(accent);

    const targetPos = getStarWorldPosition(new THREE.Vector3());
    if (STATE.mode !== 'TREE') {
        targetPos.set(0, 3.0, 0);
    }

    activeFlight = {
        elapsed: 0,
        duration: 1.55,
        text: clean,
        targetPos,
        onApex,
    };

    // 初始化拖尾坐标在起点
    for (let i = 0; i < TAIL_COUNT; i++) {
        tailPositions[i * 3] = 0;
        tailPositions[i * 3 + 1] = -9;
        tailPositions[i * 3 + 2] = 18;
    }
    tailPoints.geometry.attributes.position.needsUpdate = true;
    meteorHead.visible = true;
    tailPoints.visible = true;

    saveWish(clean);
    return true;
}

function triggerApexBurst(origin) {
    burstElapsed = 0;
    STATE.wishWaveElapsed = 0;
    burstPoints.visible = true;
    burstPoints.material.opacity = 1.0;

    for (let i = 0; i < BURST_COUNT; i++) {
        burstPositions[i * 3] = origin.x;
        burstPositions[i * 3 + 1] = origin.y;
        burstPositions[i * 3 + 2] = origin.z;

        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 5.5 + Math.random() * 10.5;
        burstVelocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
        burstVelocities[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed + 2.5;
        burstVelocities[i * 3 + 2] = Math.cos(phi) * speed;
    }
    burstPoints.geometry.attributes.position.needsUpdate = true;
}

export function updateWishSystem(dt) {
    if (STATE.wishWaveElapsed >= 0) {
        STATE.wishWaveElapsed += dt;
        if (STATE.wishWaveElapsed > 2.4) STATE.wishWaveElapsed = -1;
    }

    if (activeFlight) {
        activeFlight.elapsed += dt;
        const p = Math.min(1, activeFlight.elapsed / activeFlight.duration);
        const ease = 1 - Math.pow(1 - p, 2.2);

        const target = activeFlight.targetPos;
        const spiralR = (1 - ease) * 9.5;
        const angle = ease * Math.PI * 3.4;

        _curPos.set(
            target.x + Math.cos(angle) * spiralR,
            -9.5 + (target.y + 9.5) * ease,
            target.z + Math.sin(angle) * spiralR + (1 - ease) * 10.0
        );

        meteorHead.position.copy(_curPos);
        const headScale = 2.0 + Math.sin(activeFlight.elapsed * 22) * 0.45;
        meteorHead.scale.set(headScale, headScale, 1);

        // 拖尾后移
        for (let i = TAIL_COUNT - 1; i > 0; i--) {
            tailPositions[i * 3] = tailPositions[(i - 1) * 3];
            tailPositions[i * 3 + 1] = tailPositions[(i - 1) * 3 + 1];
            tailPositions[i * 3 + 2] = tailPositions[(i - 1) * 3 + 2];
        }
        tailPositions[0] = _curPos.x;
        tailPositions[1] = _curPos.y;
        tailPositions[2] = _curPos.z;
        tailPoints.geometry.attributes.position.needsUpdate = true;

        if (p >= 1) {
            const hit = activeFlight;
            activeFlight = null;
            meteorHead.visible = false;
            tailPoints.visible = false;
            triggerApexBurst(hit.targetPos);
            hit.onApex?.(hit.text);
        }
    }

    if (burstElapsed >= 0) {
        burstElapsed += dt;
        const life = 1.65;
        const fade = Math.max(0, 1 - burstElapsed / life);

        for (let i = 0; i < BURST_COUNT; i++) {
            burstVelocities[i * 3] *= 1 - 1.6 * dt;
            burstVelocities[i * 3 + 1] = burstVelocities[i * 3 + 1] * (1 - 1.4 * dt) - 6.5 * dt;
            burstVelocities[i * 3 + 2] *= 1 - 1.6 * dt;

            burstPositions[i * 3] += burstVelocities[i * 3] * dt;
            burstPositions[i * 3 + 1] += burstVelocities[i * 3 + 1] * dt;
            burstPositions[i * 3 + 2] += burstVelocities[i * 3 + 2] * dt;
        }
        burstPoints.geometry.attributes.position.needsUpdate = true;
        burstPoints.material.opacity = fade * fade;

        if (burstElapsed >= life) {
            burstElapsed = -1;
            burstPoints.visible = false;
        }
    }
}

export function loadSavedWishes() {
    try {
        const raw = localStorage.getItem(WISH_STORAGE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch {
        return [];
    }
}

function saveWish(text) {
    try {
        const list = loadSavedWishes().filter((w) => w !== text);
        list.unshift(text);
        localStorage.setItem(WISH_STORAGE_KEY, JSON.stringify(list.slice(0, 12)));
    } catch {
        // ignore
    }
}

/** 从 URL Hash 解析专属贺卡参数（零后端）。 */
export function parseGreetingFromHash() {
    const raw = (location.hash || '').replace(/^#/, '');
    if (!raw) return null;
    const params = new URLSearchParams(raw);
    const to = (params.get('to') || '').trim();
    const msg = (params.get('msg') || '').trim();
    const from = (params.get('from') || '').trim();
    const theme = (params.get('theme') || '').trim();
    const shape = (params.get('shape') || '').trim().toUpperCase();

    if (!to && !msg && !from) return null;
    return { to, msg, from, theme, shape };
}

export function buildGreetingShareUrl({ to, msg, from, theme, shape }) {
    const params = new URLSearchParams();
    if (to) params.set('to', to.trim());
    if (msg) params.set('msg', msg.trim());
    if (from) params.set('from', from.trim());
    if (theme) params.set('theme', theme);
    if (shape) params.set('shape', shape);
    const base = `${location.origin}${location.pathname}`;
    return `${base}#${params.toString()}`;
}
