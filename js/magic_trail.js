/**
 * 指尖与手掌 3D 魔法星尘拖尾系统（v3.0）：
 *  - 鼠标划过画面或摄像头检测到手掌时，在 3D 空间投射星尘粒子拖尾
 *  - 手势模式下在 3D 场景内显示柔和魔法光球，增强隔空触碰临场感
 *  - 快速拂过树体区域时激起金粉火花并触发限频星铃微音
 */
import * as THREE from 'three';
import { STATE } from './config.js';
import { camera, renderer, scene } from './scene.js';
import { getTheme } from './themes.js';
import { createSnowflakeTexture } from './utils.js';

const POOL_SIZE = 140;

let trailPoints = null;
let positions = null;
let velocities = null;
let ages = null;
let maxAges = null;
let writeCursor = 0;

let handOrb = null;
let onBrushCallback = null;
let lastBrushMs = 0;

const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane();
const _camDir = new THREE.Vector3();
const _planePoint = new THREE.Vector3();
const _hit = new THREE.Vector3();
const _prevHit = new THREE.Vector3();
let hasPrevHit = false;

export function initMagicTrail({ onBrush } = {}) {
    onBrushCallback = onBrush;

    const tex = createSnowflakeTexture(true);
    positions = new Float32Array(POOL_SIZE * 3);
    velocities = new Float32Array(POOL_SIZE * 3);
    ages = new Float32Array(POOL_SIZE);
    maxAges = new Float32Array(POOL_SIZE);

    for (let i = 0; i < POOL_SIZE; i++) {
        positions[i * 3 + 1] = -999;
        ages[i] = 10;
        maxAges[i] = 1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const theme = getTheme(STATE.theme);
    trailPoints = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
            color: theme.materials.garland.color,
            size: 0.58,
            map: tex,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
    );
    trailPoints.frustumCulled = false;
    scene.add(trailPoints);

    // 手势 3D 魔法光球
    handOrb = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: tex,
            color: theme.materials.garland.color,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
    );
    handOrb.scale.set(2.1, 2.1, 1);
    handOrb.visible = false;
    scene.add(handOrb);

    if (renderer?.domElement) {
        renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true });
    }
}

function projectNdcToInteractionPlane(nx, ny, out) {
    _ndc.set(nx, ny);
    _ray.setFromCamera(_ndc, camera);
    camera.getWorldDirection(_camDir);
    // 与镜头垂直、位于树身前方（z≈10）的 3D 魔法交互平面
    _planePoint.copy(camera.position).addScaledVector(_camDir, Math.max(12, camera.position.length() - 12));
    _plane.setFromNormalAndCoplanarPoint(_camDir, _planePoint);
    return _ray.ray.intersectPlane(_plane, out);
}

function emitSparks(worldPos, count = 2, speedBoost = 1.0) {
    for (let k = 0; k < count; k++) {
        const i = writeCursor;
        writeCursor = (writeCursor + 1) % POOL_SIZE;

        positions[i * 3] = worldPos.x + (Math.random() - 0.5) * 0.45;
        positions[i * 3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.45;
        positions[i * 3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.45;

        velocities[i * 3] = (Math.random() - 0.5) * 2.2 * speedBoost;
        velocities[i * 3 + 1] = (0.4 + Math.random() * 1.4) * speedBoost;
        velocities[i * 3 + 2] = (Math.random() - 0.5) * 2.2 * speedBoost;

        ages[i] = 0;
        maxAges[i] = 0.55 + Math.random() * 0.55;
    }
}

function onPointerMove(e) {
    if (STATE.renderMode || STATE.userControllingCamera) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (!projectNdcToInteractionPlane(nx, ny, _hit)) return;

    const dist = hasPrevHit ? _hit.distanceTo(_prevHit) : 0;
    _prevHit.copy(_hit);
    hasPrevHit = true;

    const insideTreeZone = Math.abs(_hit.x) < 10.5 && _hit.y > -12 && _hit.y < 14;
    if (insideTreeZone && dist > 1.0) {
        emitSparks(_hit, 4, 1.5);
        const now = performance.now();
        if (now - lastBrushMs > 280) {
            lastBrushMs = now;
            onBrushCallback?.();
        }
    } else if (dist > 0.35) {
        emitSparks(_hit, 2, 0.9);
    }
}

export function updateMagicTrail(dt, elapsedSec) {
    if (!trailPoints) return;

    const theme = getTheme(STATE.theme);
    trailPoints.material.color.set(theme.materials.garland.color);
    if (handOrb) handOrb.material.color.set(theme.materials.garland.color);

    // 手势检测到手掌时，在主场景 3D 空间映射魔法光球并持续拖尾
    if (STATE.cameraEnabled && STATE.hand.detected && !STATE.renderMode) {
        const nx = STATE.hand.x * 0.85;
        const ny = -STATE.hand.y * 0.78;
        if (projectNdcToInteractionPlane(nx, ny, _hit)) {
            handOrb.visible = true;
            handOrb.position.lerp(_hit, 0.35);
            const pulse = 1.85 + 0.35 * Math.sin(elapsedSec * 7.0);
            handOrb.scale.set(pulse, pulse, 1);
            emitSparks(handOrb.position, 2, 1.1);
        }
    } else if (handOrb) {
        handOrb.visible = false;
    }

    // 更新粒子池
    for (let i = 0; i < POOL_SIZE; i++) {
        if (ages[i] >= maxAges[i]) {
            positions[i * 3 + 1] = -999;
            continue;
        }
        ages[i] += dt;
        if (ages[i] >= maxAges[i]) {
            positions[i * 3 + 1] = -999;
            continue;
        }
        velocities[i * 3] *= 1 - 1.8 * dt;
        velocities[i * 3 + 1] -= 1.2 * dt;
        velocities[i * 3 + 2] *= 1 - 1.8 * dt;

        positions[i * 3] += velocities[i * 3] * dt;
        positions[i * 3 + 1] += velocities[i * 3 + 1] * dt;
        positions[i * 3 + 2] += velocities[i * 3 + 2] * dt;
    }

    trailPoints.geometry.attributes.position.needsUpdate = true;
}
