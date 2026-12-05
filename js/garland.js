/**
 * 双螺旋暖光灯串（InstancedMesh，v3.0 支持多形态雕塑轮廓 + 许愿光浪脉冲）。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, themeMaterials } from './scene.js';
import { getTheme } from './themes.js';
import { clamp, closedFormSpring, mulberry32, smoothstep } from './utils.js';

let garlandMesh = null;
let garlandMaterial = null;
let bulbs = [];

const _dummy = new THREE.Object3D();
const _pos = new THREE.Vector3();

export function createGarland() {
    const count = CONFIG.particles.garlandCount;
    if (!count) return;

    const theme = getTheme(STATE.theme);
    const rand = mulberry32(CONFIG.seed + 505);

    const geometry = new THREE.SphereGeometry(0.16, 12, 12);
    garlandMaterial = new THREE.MeshStandardMaterial({
        color: theme.materials.garland.color,
        emissive: theme.materials.garland.emissive,
        emissiveIntensity: 1.55,
        roughness: 0.15,
        metalness: 0.1,
    });
    themeMaterials.garland = garlandMaterial;

    garlandMesh = new THREE.InstancedMesh(geometry, garlandMaterial, count);
    garlandMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    garlandMesh.frustumCulled = false;
    mainGroup.add(garlandMesh);

    const h = CONFIG.particles.treeHeight;
    const rBase = CONFIG.particles.treeRadius;
    const turns = 3.5;

    bulbs = [];
    for (let i = 0; i < count; i++) {
        const strand = i % 2;
        const u = i / Math.max(1, count - 1);
        const y = -h * 0.47 + u * h * 0.94;
        const tierWave = 1 + 0.11 * Math.sin(u * Math.PI * 6);
        const r = Math.max(rBase * (1 - u * 0.95) * tierWave, 0.7) + 0.35;
        const angle = u * Math.PI * 2 * turns + strand * Math.PI;

        const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);

        // HEART 轮廓灯带：沿心形双层发光边界
        const hu = u * Math.PI * 2;
        const sinH = Math.sin(hu);
        const hx = 16 * sinH * sinH * sinH * 0.70;
        const hy = (13 * Math.cos(hu) - 5 * Math.cos(2 * hu) - 2 * Math.cos(3 * hu) - Math.cos(4 * hu)) * 0.70 + 2.2;
        const hz = (strand === 0 ? 1.5 : -1.5) * Math.sin(hu * 3);
        const heartPos = new THREE.Vector3(hx, hy, hz);

        // SNOWFLAKE 轮廓灯带：沿 6 条主晶枝均匀分布
        const arm = i % 6;
        const armFrac = ((i - arm) / 6) / Math.max(1, Math.floor(count / 6));
        const sa = arm * (Math.PI / 3);
        const sr = 1.6 + armFrac * 10.2;
        const snowflakePos = new THREE.Vector3(Math.cos(sa) * sr, Math.sin(sa) * sr + 1.6, (strand === 0 ? 0.55 : -0.55));

        // SCATTER 星河弧带
        const scatterR = 10 + u * 13 + (rand() - 0.5) * 3;
        const scatterAng = angle * 1.4;
        const scatterPos = new THREE.Vector3(
            Math.cos(scatterAng) * scatterR,
            (u - 0.5) * 14 + Math.sin(u * Math.PI * 4) * 3,
            Math.sin(scatterAng) * scatterR
        );

        bulbs.push({
            u,
            phase: u * Math.PI * 8 + strand * 1.4,
            treePos,
            heartPos,
            snowflakePos,
            scatterPos,
        });
    }
}

function getBulbPos(b, mode) {
    if (mode === 'HEART') return b.heartPos;
    if (mode === 'SNOWFLAKE') return b.snowflakePos;
    if (mode === 'SCATTER' || mode === 'FOCUS') return b.scatterPos;
    return b.treePos;
}

export function updateGarland(
    elapsedSec,
    mode,
    prevMode,
    transitionElapsed,
    introElapsed,
    introDone,
    loopDuration = 16,
    wishWaveElapsed = -1
) {
    if (!garlandMesh || !bulbs.length) return;

    const tauLoop = (Math.PI * 2) / Math.max(loopDuration, 1);
    const blend = clamp(closedFormSpring(transitionElapsed, 7.6, 0.66), 0, 1.05);

    for (let i = 0; i < bulbs.length; i++) {
        const b = bulbs[i];
        const fromP = getBulbPos(b, prevMode);
        const toP = getBulbPos(b, mode);
        _pos.lerpVectors(fromP, toP, blend);

        let wave = 0.64 + 0.50 * Math.sin(elapsedSec * tauLoop * 7 - b.u * 9.0 + b.phase * 0.15);

        // 许愿命中树顶星后的自顶向下金色脉冲光浪
        if (wishWaveElapsed >= 0 && wishWaveElapsed < 2.2) {
            const front = 1.1 - wishWaveElapsed * 0.72;
            const dist = Math.abs(b.u - front);
            if (dist < 0.20) {
                wave += 1.25 * Math.cos((dist / 0.20) * (Math.PI / 2));
            }
        }

        let introLight = 1.0;
        if (!introDone) {
            const appearStart = b.u * 1.85;
            introLight = smoothstep(appearStart, appearStart + 0.45, introElapsed);
        }

        const focusScale = mode === 'FOCUS' ? 0.62 : 1.0;
        const scale = Math.max(0.001, wave * introLight * focusScale);

        _dummy.position.copy(_pos);
        _dummy.scale.setScalar(scale);
        _dummy.updateMatrix();
        garlandMesh.setMatrixAt(i, _dummy.matrix);
    }

    garlandMesh.instanceMatrix.needsUpdate = true;
}
