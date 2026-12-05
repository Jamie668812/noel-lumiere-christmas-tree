/**
 * Three.js 电影级渲染管线：
 * ACESFilmicToneMapping + 38° 镜头 + 三点色温布光 + 克制分层 Bloom + OutputPass。
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { CONFIG, STATE } from './config.js';
import { applyBlendedThemeToScene, getTheme } from './themes.js';

export let scene;
export let camera;
export let renderer;
export let composer;
export let controls;
export let mainGroup;
export let bloomPass;

export const sceneLights = {};
export const themeMaterials = {};

const VignetteShader = {
    uniforms: {
        tDiffuse: { value: null },
        offset: { value: 1.05 },
        darkness: { value: 1.15 },
    },
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float offset;
        uniform float darkness;
        varying vec2 vUv;
        void main() {
            vec4 texel = texture2D(tDiffuse, vUv);
            vec2 uv = (vUv - vec2(0.5)) * vec2(offset);
            float vig = clamp(1.0 - dot(uv, uv) * (darkness - 1.0) * 1.4, 0.42, 1.0);
            gl_FragColor = vec4(texel.rgb * vig, texel.a);
        }
    `,
};

export function initScene() {
    const container = document.getElementById('canvas-container');
    const theme = getTheme(STATE.theme);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.bg);
    scene.fog = new THREE.FogExp2(theme.fog, theme.fogDensity);

    camera = new THREE.PerspectiveCamera(
        CONFIG.camera.fov,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
    );
    camera.position.set(0, 2.5, CONFIG.camera.z);

    renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.render.pixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    mainGroup = new THREE.Group();
    scene.add(mainGroup);

    setupEnvironment();
    setupLights(theme);
    setupControls();
    setupPostProcessing(theme);

    window.addEventListener('resize', onResize);
}

function setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
}

function setupLights(theme) {
    const L = theme.lights;

    const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiIntensity);
    scene.add(hemi);
    sceneLights.hemi = hemi;

    const inner = new THREE.PointLight(L.innerColor, L.innerIntensity, 28, 1.4);
    inner.position.set(0, 2, 0);
    inner.baseIntensity = L.innerIntensity;
    mainGroup.add(inner);
    sceneLights.inner = inner;

    const key = new THREE.SpotLight(L.keyColor, L.keyIntensity);
    key.position.set(28, 38, 40);
    key.angle = 0.52;
    key.penumbra = 0.62;
    scene.add(key);
    sceneLights.key = key;

    const rim = new THREE.SpotLight(L.rimColor, L.rimIntensity);
    rim.position.set(-30, 24, -32);
    rim.angle = 0.55;
    rim.penumbra = 0.68;
    scene.add(rim);
    sceneLights.rim = rim;

    const fill = new THREE.DirectionalLight(L.fillColor, L.fillIntensity);
    fill.position.set(0, 6, 48);
    scene.add(fill);
    sceneLights.fill = fill;
}

function setupControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = CONFIG.camera.minDistance;
    controls.maxDistance = CONFIG.camera.maxDistance;
    controls.target.set(0, CONFIG.camera.targetY, 0);

    controls.addEventListener('start', () => {
        STATE.userControllingCamera = true;
        if (STATE.tourMode) STATE.tourMode = false;
    });
    controls.addEventListener('end', () => {
        STATE.userControllingCamera = false;
    });

    controls.update();
}

function setupPostProcessing(theme) {
    const size = new THREE.Vector2(window.innerWidth, window.innerHeight);

    bloomPass = new UnrealBloomPass(
        size,
        theme.bloom.strength,
        theme.bloom.radius,
        theme.bloom.threshold
    );

    const vignettePass = new ShaderPass(VignetteShader);
    const outputPass = new OutputPass();

    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloomPass);
    composer.addPass(vignettePass);
    composer.addPass(outputPass);
}

/** 根据当前时间与 FOCUS 状态更新主题插值与灯光景深压暗。 */
export function updateSceneLighting(elapsedSec, focusDimFactor = 1.0, loopDuration = 16) {
    applyBlendedThemeToScene(STATE.prevTheme, STATE.theme, STATE.themeBlend, {
        scene,
        lights: sceneLights,
        bloomPass,
        materials: themeMaterials,
    });

    if (sceneLights.inner) {
        const tauLoop = (Math.PI * 2) / Math.max(loopDuration, 1);
        const pulse = 0.88 + 0.14 * Math.sin(elapsedSec * tauLoop * 5);
        sceneLights.inner.intensity = sceneLights.inner.baseIntensity * pulse * focusDimFactor;
    }
    if (sceneLights.key) sceneLights.key.intensity *= focusDimFactor;
    if (sceneLights.rim) sceneLights.rim.intensity *= focusDimFactor;
    if (bloomPass) bloomPass.strength *= 0.45 + 0.55 * focusDimFactor;
}

export function setRendererSize(width, height, pixelRatio = null) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (pixelRatio !== null) {
        renderer.setPixelRatio(pixelRatio);
    }
    renderer.setSize(width, height);
    composer.setSize(width, height);
    if (bloomPass) {
        bloomPass.setSize(width, height);
    }
}

function onResize() {
    if (STATE.renderMode) return;
    setRendererSize(
        window.innerWidth,
        window.innerHeight,
        Math.min(window.devicePixelRatio || 1, CONFIG.render.pixelRatio)
    );
}
