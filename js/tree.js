/**
 * 圣诞树主架构（v3.0）：
 *  - 6 层冷杉枝廓 + 5 类 PBR InstancedMesh 装饰物
 *  - 立体 8 芒水晶树顶星（支持多形态隐显与许愿爆发脉冲）
 *  - 悬浮星尘粒子
 *  （底座雪丘与礼盒舞台移至 js/world.js）
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, themeMaterials } from './scene.js';
import { getTheme } from './themes.js';
import { Particle, particleSystem, registerInstancedMesh } from './particle.js';
import { closedFormSpring, createCaneTexture, mulberry32 } from './utils.js';

let starGroup = null;
let starMaterial = null;
let starHalo = null;
let starScaleSmoothed = 1;

export function getStarWorldPosition(out = new THREE.Vector3()) {
    if (!starGroup) return out.set(0, CONFIG.particles.treeHeight / 2 + 1.45, 0);
    return starGroup.getWorldPosition(out);
}

export function createTree() {
    const theme = getTheme(STATE.theme);
    const rand = mulberry32(CONFIG.seed + 101);

    const caneCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.48, 0),
        new THREE.Vector3(0, 0.28, 0),
        new THREE.Vector3(0.11, 0.48, 0),
        new THREE.Vector3(0.30, 0.36, 0),
    ]);

    const geo = {
        foliage: new THREE.ConeGeometry(0.42, 0.95, 5),
        sphere:  new THREE.SphereGeometry(0.46, 24, 24),
        box:     new THREE.BoxGeometry(0.56, 0.56, 0.56),
        crystal: new THREE.OctahedronGeometry(0.44, 0),
        cane:    new THREE.TubeGeometry(caneCurve, 14, 0.08, 8, false),
    };

    const M = theme.materials;
    const mat = {
        foliage: new THREE.MeshStandardMaterial({
            color: M.foliage.color,
            metalness: M.foliage.metalness,
            roughness: M.foliage.roughness,
            emissive: M.foliage.emissive,
            emissiveIntensity: M.foliage.emissiveIntensity,
        }),
        gold: new THREE.MeshStandardMaterial({
            color: M.gold.color,
            metalness: M.gold.metalness,
            roughness: M.gold.roughness,
            envMapIntensity: 1.85,
            emissive: M.gold.emissive,
            emissiveIntensity: M.gold.emissiveIntensity,
        }),
        accent: new THREE.MeshPhysicalMaterial({
            color: M.accent.color,
            metalness: M.accent.metalness,
            roughness: M.accent.roughness,
            clearcoat: M.accent.clearcoat,
            clearcoatRoughness: 0.12,
            emissive: M.accent.emissive,
            emissiveIntensity: M.accent.emissiveIntensity,
        }),
        crystal: new THREE.MeshPhysicalMaterial({
            color: M.crystal.color,
            metalness: M.crystal.metalness,
            roughness: M.crystal.roughness,
            clearcoat: M.crystal.clearcoat,
            emissive: M.crystal.emissive,
            emissiveIntensity: M.crystal.emissiveIntensity,
        }),
        cane: new THREE.MeshStandardMaterial({
            map: createCaneTexture(),
            roughness: 0.36,
            metalness: 0.08,
        }),
    };

    Object.assign(themeMaterials, {
        foliage: mat.foliage,
        gold: mat.gold,
        accent: mat.accent,
        crystal: mat.crystal,
    });

    const kinds = [
        { type: 'FOLIAGE',     geo: geo.foliage, mat: mat.foliage, weight: 0.44 },
        { type: 'GOLD_SPHERE', geo: geo.sphere,  mat: mat.gold,    weight: 0.22 },
        { type: 'GOLD_BOX',    geo: geo.box,     mat: mat.gold,    weight: 0.12 },
        { type: 'ACCENT_BALL', geo: geo.sphere,  mat: mat.accent,  weight: 0.11 },
        { type: 'CRYSTAL',     geo: geo.crystal, mat: mat.crystal, weight: 0.08 },
        { type: 'CANE',        geo: geo.cane,    mat: mat.cane,    weight: 0.03 },
    ];

    const assignments = rollKinds(kinds, CONFIG.particles.count, rand);

    kinds.forEach((kind, k) => {
        const total = assignments[k];
        if (!total) return;

        const instanced = makeInstancedMesh(kind.geo, kind.mat, total);
        for (let i = 0; i < total; i++) {
            const holder = new THREE.Object3D();
            const base = kind.type === 'FOLIAGE' ? 0.55 + rand() * 0.55 : 0.38 + rand() * 0.48;
            holder.scale.setScalar(base);
            holder.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
            particleSystem.push(
                new Particle(holder, kind.type, false, { mesh: instanced, index: i }, rand)
            );
        }
    });

    starGroup = createCrystalStar(theme);
    mainGroup.add(starGroup);
}

function rollKinds(kinds, total, rand) {
    const counts = new Array(kinds.length).fill(0);
    for (let i = 0; i < total; i++) {
        let r = rand();
        let k = 0;
        while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
        counts[k]++;
    }
    return counts;
}

function makeInstancedMesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mainGroup.add(mesh);
    return registerInstancedMesh(mesh);
}

function createCrystalStar(theme) {
    const group = new THREE.Group();
    group.position.set(0, CONFIG.particles.treeHeight / 2 + 1.45, 0);

    const shape = new THREE.Shape();
    const spikes = 4;
    const outerR = 1.65;
    const innerR = 0.46;
    for (let i = 0; i < spikes * 2; i++) {
        const angle = (i * Math.PI) / spikes;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();

    const mainGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.24,
        bevelEnabled: true,
        bevelThickness: 0.14,
        bevelSize: 0.10,
        bevelSegments: 2,
    });
    mainGeo.center();

    starMaterial = new THREE.MeshStandardMaterial({
        color: theme.materials.star.color,
        emissive: theme.materials.star.emissive,
        emissiveIntensity: 1.15,
        metalness: 0.92,
        roughness: 0.10,
    });
    themeMaterials.star = starMaterial;

    const starPrimary = new THREE.Mesh(mainGeo, starMaterial);
    const starSecondary = new THREE.Mesh(mainGeo, starMaterial);
    starSecondary.rotation.z = Math.PI / 4;
    starSecondary.scale.setScalar(0.76);

    const starCross = new THREE.Mesh(mainGeo, starMaterial);
    starCross.rotation.y = Math.PI / 2;
    starCross.scale.setScalar(0.68);

    const haloGeo = new THREE.TorusGeometry(1.95, 0.032, 10, 64);
    starHalo = new THREE.Mesh(haloGeo, starMaterial);
    starHalo.rotation.x = Math.PI * 0.35;

    group.add(starPrimary, starSecondary, starCross, starHalo);
    return group;
}

export function updateStarAndBase(elapsedSec, mode, introElapsed, introDone, loopDuration = 16, wishWaveElapsed = -1, deterministic = false) {
    const tauLoop = (Math.PI * 2) / Math.max(loopDuration, 1);
    if (!starGroup || !starMaterial) return;

    let introScale = 1;
    if (!introDone) {
        const bloomT = Math.max(0, introElapsed - 2.35);
        introScale = 0.001 + 0.999 * closedFormSpring(bloomT, 8.5, 0.52);
    }

    const targetModeScale =
        mode === 'TREE' ? 1.0
        : mode === 'SCATTER' ? 0.48
        : mode === 'FOCUS' ? 0.55
        : 0.001; // HEART / SNOWFLAKE 形态隐藏树顶星

    if (deterministic) {
        starScaleSmoothed = targetModeScale;
    } else {
        starScaleSmoothed += (targetModeScale - starScaleSmoothed) * 0.12;
    }

    let wishBoost = 1.0;
    let wishGlow = 0;
    if (wishWaveElapsed >= 0 && wishWaveElapsed < 1.8) {
        const decay = Math.exp(-wishWaveElapsed * 2.8);
        wishBoost = 1 + 0.45 * decay;
        wishGlow = 1.9 * decay;
    }

    starGroup.scale.setScalar(Math.max(0.0005, introScale * starScaleSmoothed * wishBoost));
    starGroup.rotation.y = elapsedSec * tauLoop * 2;
    if (starHalo) starHalo.rotation.z = elapsedSec * tauLoop;

    const basePulse = !introDone && introElapsed >= 2.35
        ? 1.55 + 0.55 * Math.sin((introElapsed - 2.35) * 6.0)
        : 1.05 + 0.25 * Math.sin(elapsedSec * tauLoop * 5);
    starMaterial.emissiveIntensity = basePulse + wishGlow;
}

export function createDust() {
    const count = CONFIG.particles.dustCount;
    if (!count) return;

    const theme = getTheme(STATE.theme);
    const rand = mulberry32(CONFIG.seed + 303);

    const geometry = new THREE.OctahedronGeometry(0.085, 0);
    const material = new THREE.MeshBasicMaterial({
        color: theme.materials.dust,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    themeMaterials.dust = material;

    const instanced = makeInstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.5 + rand() * 0.95);
        particleSystem.push(
            new Particle(holder, 'DUST', true, { mesh: instanced, index: i }, rand)
        );
    }
}
