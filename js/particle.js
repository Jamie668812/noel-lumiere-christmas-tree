/**
 * 确定性多形态粒子系统（v3.0）：
 *  - 支持 4 种 3D 雕塑形态（TREE 圣诞树 / HEART 立体星光爱心 / SNOWFLAKE 六芒冰晶雪花 / SCATTER 星云）+ FOCUS 拍立得特写
 *  - 高度分层 Stagger + 漩涡螺旋轨迹 + 闭式解析弹簧阻尼回弹
 *  - 既支持实时平滑形变，也支持 ?render=1 纯函数 renderAt(t)
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { camera, mainGroup } from './scene.js';
import { clamp, closedFormSpring, mulberry32, smoothstep } from './utils.js';

const _tmpScale = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _invMatrix = new THREE.Matrix4();
const _camWorldPos = new THREE.Vector3();
const _focusWorldPos = new THREE.Vector3();
const _swirlPos = new THREE.Vector3();
const _introOrigin = new THREE.Vector3();

export const particleSystem = [];
export const instancedMeshes = [];

let activeMode = 'TREE';
let modeTransitionStart = -10;

export function registerInstancedMesh(mesh) {
    instancedMeshes.push(mesh);
    return mesh;
}

export function notifyModeTransition(newMode, elapsedSec) {
    if (newMode === activeMode) return;
    for (const p of particleSystem) {
        p.snapshotTransitionStart();
    }
    STATE.prevMode = activeMode;
    activeMode = newMode;
    modeTransitionStart = elapsedSec;
}

export function getModeTransitionElapsed(elapsedSec) {
    return Math.max(0, elapsedSec - modeTransitionStart);
}

export class Particle {
    constructor(mesh, type, isDust = false, instanced = null, rand = mulberry32(CONFIG.seed)) {
        this.mesh = mesh;
        this.type = type;
        this.isDust = isDust;
        this.instanced = instanced;

        this.posTree = new THREE.Vector3();
        this.posHeart = new THREE.Vector3();
        this.posSnowflake = new THREE.Vector3();
        this.posScatter = new THREE.Vector3();
        this.fromPos = new THREE.Vector3();

        this.baseScale = mesh.scale.x;
        this.hNorm = 0.5;
        this.swirlSign = rand() > 0.5 ? 1 : -1;
        this.phase = rand() * Math.PI * 2;
        this.initRot = mesh.rotation.clone();

        const speedMult = type === 'PHOTO' ? 0.25 : 1.6;
        this.spinSpeed = new THREE.Vector3(
            (rand() - 0.5) * speedMult,
            (rand() - 0.5) * speedMult,
            (rand() - 0.5) * speedMult
        );

        this.calculatePositions(rand);
        this.fromPos.copy(this.posTree);
        this.mesh.position.copy(this.posTree);
    }

    calculatePositions(rand) {
        this.randomizeScatterPosition(this.isDust ? 11 : 8, this.isDust ? 19 : 13, rand);
        this.calculateHeartPosition(rand);
        this.calculateSnowflakePosition(rand);

        if (this.type === 'PHOTO') {
            this.posTree.set(0, 0, 0);
            return;
        }

        const h = CONFIG.particles.treeHeight;
        const t = Math.pow(rand(), 0.86);
        this.hNorm = t;
        const y = t * h - h / 2;

        // 6 层冷杉枝裙轮廓
        const tierPhase = (t * 6) % 1;
        const tierFlare = 1.0 + 0.16 * (1.0 - tierPhase) * (1.0 - t * 0.35);

        const coneR = CONFIG.particles.treeRadius * Math.pow(1.0 - t, 0.94) * tierFlare;
        const rMax = Math.max(coneR, 0.45);
        const radialFill = this.type === 'FOLIAGE' ? 0.55 + rand() * 0.45 : 0.86 + rand() * 0.22;
        const r = rMax * radialFill;
        const angle = t * 44 * Math.PI + rand() * Math.PI * 2;

        this.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    /** 3D 饱满立体参数方程心形雕塑。 */
    calculateHeartPosition(rand) {
        if (this.type === 'PHOTO') return;

        const u = rand() * Math.PI * 2;
        const sinU = Math.sin(u);
        const hx = 16 * sinU * sinU * sinU;
        const hy = 13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u);

        const scale = this.isDust ? 0.82 : 0.66;
        // 偏向外壳采样，勾勒锐利饱满心形轮廓
        const fill = this.isDust ? 0.92 + rand() * 0.38 : 0.35 + Math.pow(rand(), 0.42) * 0.65;
        const zDepth = this.isDust ? 6.2 : 4.5 * Math.sqrt(Math.max(0.06, 1 - fill * fill * 0.72));
        const hz = (rand() * 2 - 1) * zDepth;

        this.posHeart.set(hx * scale * fill, hy * scale * fill + 2.2, hz);
    }

    /** 3D 六芒分形冰晶雪花雕塑（中心晶核 + 6 主枝 + 两级 ±60° 侧枝）。 */
    calculateSnowflakePosition(rand) {
        if (this.type === 'PHOTO') return;

        if (this.isDust) {
            const ang = rand() * Math.PI * 2;
            const rad = 4.0 + rand() * 12.5;
            this.posSnowflake.set(Math.cos(ang) * rad, Math.sin(ang) * rad + 1.6, (rand() - 0.5) * 6.0);
            return;
        }

        const arm = Math.floor(rand() * 6);
        const baseAngle = arm * (Math.PI / 3);
        const roll = rand();
        let lx = 0;
        let ly = 0;
        let lz = (rand() - 0.5) * 1.1;

        if (roll < 0.16) {
            // 中心六角晶核
            const t = rand();
            const r = 1.0 + rand() * 2.1;
            const a1 = baseAngle;
            const a2 = baseAngle + Math.PI / 3;
            lx = Math.cos(a1) * r * (1 - t) + Math.cos(a2) * r * t;
            ly = Math.sin(a1) * r * (1 - t) + Math.sin(a2) * r * t;
            lz *= 1.4;
        } else if (roll < 0.60) {
            // 6 条主晶枝
            const d = 1.8 + rand() * 9.8;
            const spread = (rand() - 0.5) * (0.65 * (1 - d / 14));
            const ca = Math.cos(baseAngle);
            const sa = Math.sin(baseAngle);
            lx = ca * d - sa * spread;
            ly = sa * d + ca * spread;
            lz *= 1.1 - d / 15;
        } else {
            // 两级 ±60° 侧枝
            const tier = rand() < 0.55 ? 0 : 1;
            const rootDist = tier === 0 ? 4.8 : 7.8;
            const maxBranch = tier === 0 ? 3.9 : 2.5;
            const side = rand() > 0.5 ? 1 : -1;
            const branchAngle = baseAngle + side * (Math.PI / 3);
            const bd = rand() * maxBranch;
            const jitter = (rand() - 0.5) * 0.28;

            lx = Math.cos(baseAngle) * rootDist + Math.cos(branchAngle) * bd - Math.sin(branchAngle) * jitter;
            ly = Math.sin(baseAngle) * rootDist + Math.sin(branchAngle) * bd + Math.cos(branchAngle) * jitter;
            lz *= 0.75;
        }

        this.posSnowflake.set(lx, ly + 1.6, lz);
    }

    randomizeScatterPosition(minR, spread, rand) {
        const r = minR + rand() * spread;
        const theta = rand() * Math.PI * 2;
        const phi = Math.acos(2 * rand() - 1);
        this.posScatter.set(
            r * Math.sin(phi) * Math.cos(theta),
            r * Math.sin(phi) * Math.sin(theta),
            r * Math.cos(phi)
        );
    }

    getPosForMode(mode) {
        if (mode === 'HEART') return this.posHeart;
        if (mode === 'SNOWFLAKE') return this.posSnowflake;
        if (mode === 'SCATTER' || mode === 'FOCUS') return this.posScatter;
        return this.posTree;
    }

    snapshotTransitionStart() {
        this.fromPos.copy(this.mesh.position);
    }

    update(ctx) {
        const {
            mode,
            focusTargetMesh,
            elapsedSec,
            introElapsed,
            introDone,
            deterministic,
            loopDuration = 16,
            wishWaveElapsed = -1,
        } = ctx;

        const tauLoop = (Math.PI * 2) / Math.max(loopDuration, 1);
        const isFocused = mode === 'FOCUS' && this.mesh === focusTargetMesh;

        // 1. 目标位置
        if (isFocused) {
            camera.getWorldPosition(_camWorldPos);
            camera.getWorldDirection(_tmpDir);
            _focusWorldPos.copy(_camWorldPos).addScaledVector(_tmpDir, 13.5);
            _invMatrix.copy(mainGroup.matrixWorld).invert();
            _tmpTarget.copy(_focusWorldPos).applyMatrix4(_invMatrix);
        } else {
            _tmpTarget.copy(this.getPosForMode(mode));
        }

        // 2. 闭式弹簧位移
        if (!introDone && mode === 'TREE') {
            const delay = this.hNorm * 1.15;
            const localT = Math.max(0, introElapsed - delay);
            const sp = closedFormSpring(localT, 7.6, 0.65);

            _introOrigin.set(
                this.posTree.x * 0.25,
                -CONFIG.particles.treeHeight * 0.56,
                this.posTree.z * 0.25
            );
            _swirlPos.lerpVectors(_introOrigin, _tmpTarget, sp);
            const swirlAng = this.swirlSign * 1.4 * Math.sin(Math.PI * clamp(localT / 1.4, 0, 1));
            rotateXZ(_swirlPos, swirlAng);
            this.mesh.position.copy(_swirlPos);
        } else if (deterministic) {
            const { fromMode, toMode, prevFocusMesh, progressSec } = deterministic;
            let origin = this.getPosForMode(fromMode);
            if (prevFocusMesh && prevFocusMesh === this.mesh) {
                camera.getWorldPosition(_camWorldPos);
                camera.getWorldDirection(_tmpDir);
                _focusWorldPos.copy(_camWorldPos).addScaledVector(_tmpDir, 13.5);
                _invMatrix.copy(mainGroup.matrixWorld).invert();
                origin = _introOrigin.copy(_focusWorldPos).applyMatrix4(_invMatrix);
            }

            const dest = isFocused ? _tmpTarget : this.getPosForMode(toMode);
            const isPhotoFlight = isFocused || (prevFocusMesh && prevFocusMesh === this.mesh);
            const delay = isPhotoFlight ? 0 : this.hNorm * 0.38;
            const localT = Math.max(0, progressSec - delay);
            const zeta = this.type === 'PHOTO' ? 0.80 : 0.62;
            const omega = isPhotoFlight ? 10.5 : 8.8;
            const sp = closedFormSpring(localT, omega, zeta);

            _swirlPos.lerpVectors(origin, dest, sp);
            if (!isPhotoFlight && fromMode !== toMode) {
                const swirlAng = this.swirlSign * 1.15 * Math.sin(Math.PI * clamp(localT / 1.5, 0, 1));
                rotateXZ(_swirlPos, swirlAng);
            }
            this.mesh.position.copy(_swirlPos);
        } else {
            const transElapsed = Math.max(0, elapsedSec - modeTransitionStart);
            const delay = isFocused ? 0 : this.hNorm * 0.34;
            const localT = Math.max(0, transElapsed - delay);
            const zeta = this.type === 'PHOTO' ? 0.80 : 0.62;
            const omega = isFocused ? 11.0 : 8.8;

            if (localT <= 0) {
                this.mesh.position.copy(this.fromPos);
            } else {
                const sp = closedFormSpring(localT, omega, zeta);
                _swirlPos.lerpVectors(this.fromPos, _tmpTarget, sp);
                if (!isFocused && transElapsed < 1.8) {
                    const swirlAng = this.swirlSign * 1.05 * Math.sin(Math.PI * clamp(localT / 1.4, 0, 1));
                    rotateXZ(_swirlPos, swirlAng);
                }
                this.mesh.position.copy(_swirlPos);
            }
        }

        // 3. 旋转朝向
        if (isFocused) {
            this.mesh.lookAt(camera.position);
        } else if (mode === 'SCATTER' || mode === 'FOCUS') {
            this.mesh.rotation.set(
                this.initRot.x + this.spinSpeed.x * elapsedSec,
                this.initRot.y + this.spinSpeed.y * elapsedSec,
                this.initRot.z + this.spinSpeed.z * elapsedSec
            );
        } else if (this.type === 'PHOTO') {
            if (mode === 'HEART' || mode === 'SNOWFLAKE') {
                this.mesh.lookAt(camera.position);
            } else {
                this.mesh.lookAt(0, this.mesh.position.y, 0);
                this.mesh.rotateY(Math.PI);
            }
        } else {
            this.mesh.rotation.set(
                this.initRot.x * 0.15,
                this.initRot.y + elapsedSec * tauLoop,
                this.initRot.z * 0.15
            );
        }

        // 4. 缩放（含悬停微放大、许愿光浪脉冲与开场点亮）
        let s = this.targetScale(mode, isFocused, elapsedSec, tauLoop);

        // 许愿流星命中树顶后的自顶向下光浪膨胀
        if (wishWaveElapsed >= 0 && wishWaveElapsed < 2.2 && !isFocused) {
            const waveFront = 1.1 - wishWaveElapsed * 0.72;
            const dist = Math.abs(this.hNorm - waveFront);
            if (dist < 0.22) {
                s *= 1 + 0.42 * Math.cos((dist / 0.22) * (Math.PI / 2));
            }
        }

        if (!introDone && mode === 'TREE') {
            const delay = this.hNorm * 1.15;
            s *= smoothstep(delay, delay + 0.55, introElapsed);
        }
        this.mesh.scale.copy(_tmpScale.setScalar(Math.max(0.0001, s)));

        if (this.instanced) {
            this.mesh.updateMatrix();
            this.instanced.mesh.setMatrixAt(this.instanced.index, this.mesh.matrix);
        }
    }

    targetScale(mode, isFocused, elapsedSec, tauLoop) {
        if (this.isDust) {
            const twinkle = 0.72 + 0.42 * Math.sin(elapsedSec * tauLoop * 8 + this.phase);
            if (mode === 'TREE') return this.baseScale * 0.25 * twinkle;
            if (mode === 'HEART' || mode === 'SNOWFLAKE') return this.baseScale * 0.45 * twinkle;
            if (mode === 'FOCUS') return this.baseScale * 0.65 * twinkle;
            return this.baseScale * twinkle;
        }
        if (this.type === 'PHOTO') {
            const isHovered = !isFocused && STATE.hoveredPhotoGroup === this.mesh;
            const hoverBoost = isHovered ? 1.10 : 1.0;
            if (isFocused) return 4.2;
            if (mode === 'SCATTER') return this.baseScale * 1.85 * hoverBoost;
            if (mode === 'FOCUS') return this.baseScale * 0.62;
            return this.baseScale * hoverBoost;
        }
        if (mode === 'FOCUS') return this.baseScale * 0.72;
        return this.baseScale;
    }
}

function rotateXZ(vec, angle) {
    if (Math.abs(angle) < 1e-5) return;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const x = vec.x;
    const z = vec.z;
    vec.x = x * c - z * s;
    vec.z = x * s + z * c;
}

export function updateParticles(ctx) {
    for (const p of particleSystem) p.update(ctx);
    for (const m of instancedMeshes) m.instanceMatrix.needsUpdate = true;
}
