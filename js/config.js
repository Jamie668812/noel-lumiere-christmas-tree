/**
 * 全局配置与运行时状态（v3.0 多形态雕塑 + 许愿贺卡 + 内置点唱机）。
 */
export const CONFIG = {
    seed: 20261225,

    quality: {
        high:   { count: 1600, dustCount: 1800, snowFarCount: 900, snowNearCount: 180, garlandCount: 220, pixelRatio: 2 },
        medium: { count: 1050, dustCount: 1100, snowFarCount: 550, snowNearCount: 110, garlandCount: 160, pixelRatio: 1.5 },
        low:    { count: 700,  dustCount: 650,  snowFarCount: 350, snowNearCount: 70,  garlandCount: 110, pixelRatio: 1 },
    },

    particles: {
        treeHeight: 24,
        treeRadius: 8.4,
    },

    render: {
        pixelRatio: 2,
    },

    camera: {
        fov: 38,
        z: 59,
        targetY: 2.1,
        minDistance: 16,
        maxDistance: 120,
    },

    photos: {
        maxCount: 120,
        loops: 3.2,
        placeholderCount: 6,
    },

    preload: {
        manifest: './images/manifest.json',
        fallbackImages: [],
    },

    gestures: {
        fistEnterRatio: 1.45,
        fistExitRatio: 1.62,
        openEnterRatio: 1.78,
        openExitRatio: 1.60,
        pinchRatio: 0.34,
        minHandSize: 0.035,
        holdMs: 180,
        peaceHoldMs: 400,
        cooldownMs: 450,
        peaceCooldownMs: 1200,
        waveVelocityThreshold: 1.35,
        waveCooldownMs: 550,
        deadzone: 0.025,
    },

    introDuration: 3.0,
    themeTransitionDuration: 0.75,
};

export const SHAPE_MODES = ['TREE', 'HEART', 'SNOWFLAKE', 'SCATTER'];

export const STATE = {
    mode: 'TREE',                  // TREE | HEART | SNOWFLAKE | SCATTER | FOCUS
    prevMode: 'TREE',
    lastShapeMode: 'TREE',

    theme: 'noel-gold',            // 默认经典暖金圣诞
    prevTheme: 'noel-gold',
    themeBlend: 1,

    focusTarget: null,
    focusedPhotoIndex: -1,
    hoveredPhotoGroup: null,

    hand: {
        detected: false,
        x: 0,
        y: 0,
        gesture: 'NONE',
        progress: 0,
    },

    rotation: { x: 0, y: 0 },
    userControllingCamera: false,

    cameraEnabled: false,
    cameraStatus: 'idle',          // idle | loading | ready | error
    cameraDelegate: null,          // GPU | CPU | null

    audioMuted: true,
    audioStarted: false,
    audioTrackIndex: 0,

    tourMode: false,
    introElapsed: 0,
    introDone: false,

    wishWaveElapsed: -1,           // >= 0 时触发树身自顶向下金色光浪

    greeting: {
        active: false,
        to: '',
        msg: '',
        from: '',
    },

    renderMode: false,
    elapsed: 0,
};

export function applyQuality() {
    const forced = new URLSearchParams(location.search).get('quality');
    const valid = forced !== null && Object.prototype.hasOwnProperty.call(CONFIG.quality, forced);
    const tier = valid ? forced : detectTier();

    const { count, dustCount, snowFarCount, snowNearCount, garlandCount, pixelRatio } = CONFIG.quality[tier];
    Object.assign(CONFIG.particles, { count, dustCount, snowFarCount, snowNearCount, garlandCount });
    Object.assign(CONFIG.render, { pixelRatio });
    CONFIG.activeQuality = tier;

    return tier;
}

function detectTier() {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const narrow = Math.min(window.innerWidth, window.innerHeight) < 500;

    if (isTouch && (narrow || cores <= 4)) return 'low';
    if (isTouch || cores <= 4) return 'medium';
    return 'high';
}
