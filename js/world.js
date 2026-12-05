/**
 * 电影级冬夜空间世界层（v3.0）：
 *  1. 极光/暖金夜空天幕 Shader 穹顶（含远山松林剪影 + 繁星 + 流动光幕）
 *  2. 柔和雪丘微光舞台 + 12 个树下丝带蝴蝶结圣诞礼盒
 *  3. 贯穿树身的 2.8 圈金色流光螺旋丝带
 *  4. 树芯柔和体积光晕
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, scene, themeMaterials } from './scene.js';
import { getTheme } from './themes.js';
import { closedFormSpring, mulberry32 } from './utils.js';

let skyMesh = null;
let skyUniforms = null;
let stageGroup = null;
let stageScaleSmoothed = 1;
let ribbonMesh = null;
let ribbonUniforms = null;
let ribbonScaleSmoothed = 1;
let auraSprite = null;
let auraMaterial = null;
let ringMaterial = null;

function createRadialGlowTexture(innerRgba, midRgba, outerRgba, size = 256) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const h = size / 2;
    const g = ctx.createRadialGradient(h, h, 0, h, h, h);
    g.addColorStop(0, innerRgba);
    g.addColorStop(0.45, midRgba);
    g.addColorStop(1, outerRgba);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function createWorld() {
    const theme = getTheme(STATE.theme);
    createSkyDome(theme);
    createSnowyStageAndGifts(theme);
    createFlowingRibbon(theme);
    createCoreAura(theme);
}

function createSkyDome(theme) {
    const S = theme.sky;
    skyUniforms = {
        uTime: { value: 0 },
        uZenith: { value: new THREE.Color(S.zenith) },
        uHorizon: { value: new THREE.Color(S.horizon) },
        uAuroraA: { value: new THREE.Color(S.auroraA) },
        uAuroraB: { value: new THREE.Color(S.auroraB) },
        uAuroraStrength: { value: S.auroraStrength },
    };

    const mat = new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        vertexShader: `
            varying vec3 vDir;
            void main() {
                vDir = normalize(position);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uZenith;
            uniform vec3 uHorizon;
            uniform vec3 uAuroraA;
            uniform vec3 uAuroraB;
            uniform float uAuroraStrength;
            varying vec3 vDir;

            float hash21(vec2 p) {
                p = fract(p * vec2(234.34, 435.345));
                p += dot(p, p + 34.23);
                return fract(p.x * p.y);
            }

            void main() {
                vec3 d = normalize(vDir);
                float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);

                // 深邃冬夜天幕渐层
                vec3 col = mix(uHorizon, uZenith, pow(smoothstep(0.32, 0.92, h), 0.85));

                // 柔和流动极光 / 暖金天幕光带
                float angle = atan(d.z, d.x);
                float wave1 = sin(angle * 3.0 + uTime * 0.3927) * 0.5 + 0.5;
                float wave2 = sin(angle * 5.0 - uTime * 0.7854 + d.y * 6.0) * 0.5 + 0.5;
                float band = exp(-pow((d.y - (0.16 + 0.09 * wave1)) * 5.2, 2.0));
                float curtain = band * (0.45 + 0.55 * wave2) * smoothstep(-0.05, 0.12, d.y);
                vec3 auroraCol = mix(uAuroraA, uAuroraB, wave2);
                col += auroraCol * curtain * uAuroraStrength;

                // 远景微闪繁星
                if (d.y > 0.02) {
                    vec2 starUv = vec2(angle * 22.0, d.y * 44.0);
                    vec2 cell = floor(starUv);
                    vec2 f = fract(starUv) - 0.5;
                    float rnd = hash21(cell);
                    if (rnd > 0.965) {
                        float starDist = length(f);
                        float twinkle = 0.65 + 0.35 * sin(uTime * 1.5708 + rnd * 50.0);
                        float star = smoothstep(0.22, 0.02, starDist) * twinkle * smoothstep(0.02, 0.25, d.y);
                        col += vec3(0.95, 0.96, 1.0) * star * 0.55;
                    }
                }

                // 远山松林地平线剪影
                float ridge = -0.11 + 0.045 * sin(angle * 7.0) + 0.025 * sin(angle * 19.0 + 1.2) + 0.012 * sin(angle * 43.0);
                float forestMask = smoothstep(ridge + 0.02, ridge - 0.015, d.y);
                col = mix(col, uZenith * 0.45, forestMask * 0.82);

                gl_FragColor = vec4(col, 1.0);
            }
        `,
    });

    skyMesh = new THREE.Mesh(new THREE.SphereGeometry(260, 40, 24), mat);
    scene.add(skyMesh);
    themeMaterials.skyUniforms = skyUniforms;
}

function createSnowyStageAndGifts(theme) {
    stageGroup = new THREE.Group();
    stageGroup.position.set(0, -CONFIG.particles.treeHeight / 2 - 0.65, 0);

    // 1. 径向柔边积雪光晕地面（无生硬边界）
    const snowTex = createRadialGlowTexture(
        'rgba(235, 242, 250, 0.24)',
        'rgba(185, 200, 215, 0.09)',
        'rgba(0, 0, 0, 0.0)'
    );
    const snowGroundMat = new THREE.MeshBasicMaterial({
        map: snowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
    });
    const snowDisc = new THREE.Mesh(new THREE.CircleGeometry(15.5, 64), snowGroundMat);
    snowDisc.rotation.x = -Math.PI / 2;
    snowDisc.position.y = -0.04;
    stageGroup.add(snowDisc);

    // 2. 双层细金星环
    ringMaterial = new THREE.MeshBasicMaterial({
        color: theme.materials.ring,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    themeMaterials.ring = ringMaterial;

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(8.9, 9.12, 80), ringMaterial);
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(new THREE.RingGeometry(5.8, 5.94, 64), ringMaterial);
    innerRing.rotation.x = -Math.PI / 2;
    stageGroup.add(outerRing, innerRing);

    // 3. 12 个精致圣诞丝带礼盒堆
    const rand = mulberry32(CONFIG.seed + 888);
    const boxPalette = [
        new THREE.MeshPhysicalMaterial({ color: '#9B1B2B', roughness: 0.26, metalness: 0.18, clearcoat: 0.8 }),
        new THREE.MeshPhysicalMaterial({ color: '#144229', roughness: 0.34, metalness: 0.14, clearcoat: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#DFB664', roughness: 0.24, metalness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: '#EFE5D3', roughness: 0.52, metalness: 0.08 }),
    ];
    const ribbonMat = new THREE.MeshStandardMaterial({
        color: '#F3D287',
        metalness: 0.88,
        roughness: 0.22,
        emissive: '#3D2908',
        emissiveIntensity: 0.2,
    });

    const bowGeo = new THREE.TorusGeometry(0.18, 0.045, 8, 16);

    for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + (rand() - 0.5) * 0.28;
        const dist = 4.6 + rand() * 3.8;
        const w = 0.85 + rand() * 0.85;
        const h = 0.65 + rand() * 0.95;
        const d = 0.85 + rand() * 0.85;

        const gift = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxPalette[i % boxPalette.length]);
        body.position.y = h / 2;

        // 十字丝带
        const bandA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, h + 0.03, Math.min(w, d) * 0.18), ribbonMat);
        bandA.position.y = h / 2;
        const bandB = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, d) * 0.18, h + 0.03, d + 0.04), ribbonMat);
        bandB.position.y = h / 2;

        // 顶部双耳蝴蝶结
        const bowL = new THREE.Mesh(bowGeo, ribbonMat);
        bowL.position.set(-0.14, h + 0.12, 0);
        bowL.rotation.set(0.3, 0.4, 0.4);
        const bowR = new THREE.Mesh(bowGeo, ribbonMat);
        bowR.position.set(0.14, h + 0.12, 0);
        bowR.rotation.set(0.3, -0.4, -0.4);

        gift.add(body, bandA, bandB, bowL, bowR);
        gift.position.set(Math.cos(ang) * dist, 0, Math.sin(ang) * dist);
        gift.rotation.y = rand() * Math.PI * 2;
        stageGroup.add(gift);
    }

    mainGroup.add(stageGroup);
}

function createFlowingRibbon(theme) {
    const pts = [];
    const segs = 120;
    const h = CONFIG.particles.treeHeight;
    const rBase = CONFIG.particles.treeRadius;
    const turns = 2.8;

    for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const y = -h * 0.46 + u * h * 0.92;
        const tierWave = 1 + 0.10 * Math.sin(u * Math.PI * 6);
        const r = Math.max(rBase * (1 - u * 0.94) * tierWave, 0.85) + 0.65;
        const a = u * Math.PI * 2 * turns;
        pts.push(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r));
    }

    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 180, 0.13, 8, false);

    ribbonUniforms = {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(theme.materials.garland.color) },
        uOpacity: { value: 0.72 },
    };

    const mat = new THREE.ShaderMaterial({
        uniforms: ribbonUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform vec3 uColor;
            uniform float uOpacity;
            varying vec2 vUv;
            void main() {
                float headFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
                float flow = 0.55 + 0.45 * sin(vUv.x * 22.0 - uTime * 2.3562);
                float sparkle = pow(max(0.0, sin(vUv.x * 48.0 - uTime * 3.927)), 6.0);
                vec3 col = uColor * (0.75 + 0.5 * flow) + vec3(1.0, 0.96, 0.85) * sparkle * 0.75;
                gl_FragColor = vec4(col, headFade * uOpacity * (0.55 + 0.45 * flow));
            }
        `,
    });

    ribbonMesh = new THREE.Mesh(geo, mat);
    mainGroup.add(ribbonMesh);
    themeMaterials.ribbonUniforms = ribbonUniforms;
}

function createCoreAura(theme) {
    const tex = createRadialGlowTexture(
        'rgba(255, 232, 182, 0.55)',
        'rgba(255, 198, 120, 0.18)',
        'rgba(0, 0, 0, 0.0)'
    );
    auraMaterial = new THREE.SpriteMaterial({
        map: tex,
        color: theme.materials.garland.emissive,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    auraSprite = new THREE.Sprite(auraMaterial);
    auraSprite.position.set(0, 1.0, 0);
    auraSprite.scale.set(22, 28, 1);
    mainGroup.add(auraSprite);
    themeMaterials.auraMaterial = auraMaterial;
}

export function updateWorld(elapsedSec, mode, introElapsed, introDone, loopDuration = 16, deterministic = false) {
    const tauLoop = (Math.PI * 2) / Math.max(loopDuration, 1);

    if (skyUniforms) {
        skyUniforms.uTime.value = elapsedSec;
    }

    const showTreeStage = mode === 'TREE' ? 1.0 : 0.0005;
    if (deterministic) {
        stageScaleSmoothed = showTreeStage;
        ribbonScaleSmoothed = mode === 'TREE' ? 1.0 : 0.0005;
    } else {
        stageScaleSmoothed += (showTreeStage - stageScaleSmoothed) * 0.10;
        const targetRib = mode === 'TREE' ? 1.0 : 0.0005;
        ribbonScaleSmoothed += (targetRib - ribbonScaleSmoothed) * 0.10;
    }

    if (stageGroup) {
        const introStage = introDone ? 1.0 : closedFormSpring(introElapsed, 6.5, 0.75);
        const s = Math.max(0.0005, stageScaleSmoothed * introStage);
        stageGroup.scale.setScalar(s);
        stageGroup.visible = s > 0.01;
    }

    if (ribbonMesh && ribbonUniforms) {
        ribbonUniforms.uTime.value = elapsedSec;
        const introRib = introDone ? 1.0 : Math.min(1, Math.max(0, (introElapsed - 0.6) / 1.8));
        ribbonMesh.scale.setScalar(Math.max(0.0005, ribbonScaleSmoothed * introRib));
        ribbonMesh.visible = ribbonScaleSmoothed > 0.02;
    }

    if (auraSprite && auraMaterial) {
        const pulse = 0.13 + 0.04 * Math.sin(elapsedSec * tauLoop * 3);
        const modeFade = mode === 'FOCUS' ? 0.45 : 1.0;
        auraMaterial.opacity = pulse * modeFade;
    }
}
