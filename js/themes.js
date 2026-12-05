/**
 * 圣诞主题数值定义与平滑插值引擎。
 * 默认首屏主题为经典暖金圣诞（noel-gold）。
 */
import * as THREE from 'three';

export const THEME_ORDER = ['noel-gold', 'aurora-ice', 'velvet-crimson'];

export const THEMES = {
    'noel-gold': {
        id: 'noel-gold',
        name: '经典暖金圣诞',
        enName: 'Noel Gold',
        swatch: '#E8C170',
        bg: '#07110E',
        fog: '#07110E',
        fogDensity: 0.0125,
        lights: {
            keyColor: '#FFD199',
            keyIntensity: 1100,
            rimColor: '#9BC4FF',
            rimIntensity: 680,
            innerColor: '#FFB85C',
            innerIntensity: 2.6,
            fillColor: '#FFE8C2',
            fillIntensity: 0.75,
            hemiSky: '#28453B',
            hemiGround: '#070B09',
            hemiIntensity: 0.65,
        },
        bloom: {
            threshold: 0.78,
            strength: 0.42,
            radius: 0.48,
        },
        materials: {
            gold:    { color: '#E8C170', metalness: 0.92, roughness: 0.24, emissive: '#3B2808', emissiveIntensity: 0.28 },
            foliage: { color: '#0D331E', metalness: 0.14, roughness: 0.62, emissive: '#04140A', emissiveIntensity: 0.25 },
            accent:  { color: '#A61C2B', metalness: 0.25, roughness: 0.14, clearcoat: 1.0,  emissive: '#30050A', emissiveIntensity: 0.25 },
            crystal: { color: '#FFF0D1', metalness: 0.10, roughness: 0.08, clearcoat: 1.0,  emissive: '#8A6228', emissiveIntensity: 0.45 },
            garland: { color: '#FFE09E', emissive: '#FFBE55' },
            star:    { color: '#FFE4A3', emissive: '#FFB347' },
            dust:    '#FFE6B3',
            snow:    '#FFFFFF',
            ring:    '#E8C170',
        },
        poster: {
            titleTop: '#FFFDF7',
            titleBottom: '#E8C170',
            glow: 'rgba(232, 193, 112, 0.48)',
            subtitle: 'rgba(232, 193, 112, 0.72)',
        },
        sky: {
            zenith: '#030807',
            horizon: '#0D211B',
            auroraA: '#2D6B54',
            auroraB: '#B88940',
            auroraStrength: 0.28,
        },
        cssVars: {
            '--bg-deep': '#07110E',
            '--bg-glow': '#10261E',
            '--accent': '#E8C170',
            '--accent-soft': '#FCEEA7',
            '--accent-rgb': '232, 193, 112',
            '--panel-bg': 'rgba(10, 20, 16, 0.72)',
            '--hud-skeleton': '#E8C170',
        },
    },

    'aurora-ice': {
        id: 'aurora-ice',
        name: '冰雪极光圣诞',
        enName: 'Aurora Ice',
        swatch: '#6CE8D6',
        bg: '#040E17',
        fog: '#040E17',
        fogDensity: 0.013,
        lights: {
            keyColor: '#DCF3FF',
            keyIntensity: 1060,
            rimColor: '#54E3CA',
            rimIntensity: 740,
            innerColor: '#6CE2F0',
            innerIntensity: 2.4,
            fillColor: '#D2ECFA',
            fillIntensity: 0.80,
            hemiSky: '#163D4A',
            hemiGround: '#030A10',
            hemiIntensity: 0.70,
        },
        bloom: {
            threshold: 0.76,
            strength: 0.44,
            radius: 0.50,
        },
        materials: {
            gold:    { color: '#DCEAF4', metalness: 0.90, roughness: 0.18, emissive: '#163445', emissiveIntensity: 0.28 },
            foliage: { color: '#113A44', metalness: 0.18, roughness: 0.52, emissive: '#051B22', emissiveIntensity: 0.28 },
            accent:  { color: '#38C2B4', metalness: 0.34, roughness: 0.12, clearcoat: 1.0,  emissive: '#0D4B47', emissiveIntensity: 0.34 },
            crystal: { color: '#E2F8FF', metalness: 0.14, roughness: 0.06, clearcoat: 1.0,  emissive: '#58DEC9', emissiveIntensity: 0.46 },
            garland: { color: '#A8F2FF', emissive: '#62DFEB' },
            star:    { color: '#ECFBFF', emissive: '#8CEEFF' },
            dust:    '#B6F2FF',
            snow:    '#F2FAFF',
            ring:    '#7CEAE2',
        },
        poster: {
            titleTop: '#FFFFFF',
            titleBottom: '#8CEEFF',
            glow: 'rgba(124, 234, 226, 0.42)',
            subtitle: 'rgba(182, 242, 255, 0.76)',
        },
        sky: {
            zenith: '#02080E',
            horizon: '#0A2530',
            auroraA: '#3DE0C5',
            auroraB: '#AEEBFF',
            auroraStrength: 0.34,
        },
        cssVars: {
            '--bg-deep': '#040E17',
            '--bg-glow': '#0A2530',
            '--accent': '#7CEAE2',
            '--accent-soft': '#E6FBFF',
            '--accent-rgb': '124, 234, 226',
            '--panel-bg': 'rgba(6, 18, 26, 0.72)',
            '--hud-skeleton': '#54E3CA',
        },
    },

    'velvet-crimson': {
        id: 'velvet-crimson',
        name: '绯红壁炉圣诞',
        enName: 'Velvet Crimson',
        swatch: '#E27A53',
        bg: '#14080B',
        fog: '#14080B',
        fogDensity: 0.013,
        lights: {
            keyColor: '#FFB36B',
            keyIntensity: 1120,
            rimColor: '#FFE2A8',
            rimIntensity: 660,
            innerColor: '#FF7E3D',
            innerIntensity: 2.8,
            fillColor: '#FFD6B0',
            fillIntensity: 0.72,
            hemiSky: '#421922',
            hemiGround: '#110608',
            hemiIntensity: 0.65,
        },
        bloom: {
            threshold: 0.78,
            strength: 0.44,
            radius: 0.48,
        },
        materials: {
            gold:    { color: '#D9A441', metalness: 0.90, roughness: 0.28, emissive: '#3D2205', emissiveIntensity: 0.26 },
            foliage: { color: '#112B19', metalness: 0.12, roughness: 0.65, emissive: '#08140B', emissiveIntensity: 0.22 },
            accent:  { color: '#7A1222', metalness: 0.20, roughness: 0.22, clearcoat: 0.85, emissive: '#3D0610', emissiveIntensity: 0.30 },
            crystal: { color: '#FFDAB3', metalness: 0.12, roughness: 0.09, clearcoat: 1.0,  emissive: '#B85D24', emissiveIntensity: 0.45 },
            garland: { color: '#FFBE76', emissive: '#FF8C3B' },
            star:    { color: '#FFE0B0', emissive: '#FF9E44' },
            dust:    '#FFD099',
            snow:    '#FFF6EC',
            ring:    '#D9A441',
        },
        poster: {
            titleTop: '#FFF8F0',
            titleBottom: '#F0A85B',
            glow: 'rgba(240, 168, 91, 0.48)',
            subtitle: 'rgba(255, 214, 176, 0.75)',
        },
        sky: {
            zenith: '#0A0406',
            horizon: '#260E14',
            auroraA: '#A63A32',
            auroraB: '#D98E45',
            auroraStrength: 0.30,
        },
        cssVars: {
            '--bg-deep': '#14080B',
            '--bg-glow': '#2B1016',
            '--accent': '#F0A85B',
            '--accent-soft': '#FFE4C2',
            '--accent-rgb': '240, 168, 91',
            '--panel-bg': 'rgba(24, 10, 14, 0.74)',
            '--hud-skeleton': '#F0A85B',
        },
    },
};

export function getTheme(id) {
    return THEMES[id] || THEMES['noel-gold'];
}

export function applyThemeCssVars(id) {
    const theme = getTheme(id);
    const root = document.documentElement;
    for (const [key, val] of Object.entries(theme.cssVars)) {
        root.style.setProperty(key, val);
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', theme.bg);
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();

function lerpColor(targetColor, hexA, hexB, alpha) {
    _cA.set(hexA);
    _cB.set(hexB);
    targetColor.copy(_cA).lerp(_cB, alpha);
}

function lerpNum(a, b, alpha) {
    return a + (b - a) * alpha;
}

/**
 * 将两个主题按 alpha ∈ [0, 1] 插值写入场景灯光、雾效、Bloom 与材质。
 * 同时支持实时 0.75s 平滑过渡，以及 renderAt(t) 中直接传入任意时刻参数。
 */
export function applyBlendedThemeToScene(fromId, toId, alpha, targets) {
    const a = getTheme(fromId);
    const b = getTheme(toId);
    const t = Math.max(0, Math.min(1, alpha));

    if (targets.scene) {
        if (!targets.scene.background) targets.scene.background = new THREE.Color();
        lerpColor(targets.scene.background, a.bg, b.bg, t);
        if (targets.scene.fog) {
            lerpColor(targets.scene.fog.color, a.fog, b.fog, t);
            targets.scene.fog.density = lerpNum(a.fogDensity, b.fogDensity, t);
        }
    }

    if (targets.lights) {
        const L = targets.lights;
        if (L.key) {
            lerpColor(L.key.color, a.lights.keyColor, b.lights.keyColor, t);
            L.key.intensity = lerpNum(a.lights.keyIntensity, b.lights.keyIntensity, t);
        }
        if (L.rim) {
            lerpColor(L.rim.color, a.lights.rimColor, b.lights.rimColor, t);
            L.rim.intensity = lerpNum(a.lights.rimIntensity, b.lights.rimIntensity, t);
        }
        if (L.inner) {
            lerpColor(L.inner.color, a.lights.innerColor, b.lights.innerColor, t);
            L.inner.baseIntensity = lerpNum(a.lights.innerIntensity, b.lights.innerIntensity, t);
        }
        if (L.fill) {
            lerpColor(L.fill.color, a.lights.fillColor, b.lights.fillColor, t);
            L.fill.intensity = lerpNum(a.lights.fillIntensity, b.lights.fillIntensity, t);
        }
        if (L.hemi) {
            lerpColor(L.hemi.color, a.lights.hemiSky, b.lights.hemiSky, t);
            lerpColor(L.hemi.groundColor, a.lights.hemiGround, b.lights.hemiGround, t);
            L.hemi.intensity = lerpNum(a.lights.hemiIntensity, b.lights.hemiIntensity, t);
        }
    }

    if (targets.bloomPass) {
        targets.bloomPass.threshold = lerpNum(a.bloom.threshold, b.bloom.threshold, t);
        targets.bloomPass.strength = lerpNum(a.bloom.strength, b.bloom.strength, t);
        targets.bloomPass.radius = lerpNum(a.bloom.radius, b.bloom.radius, t);
    }

    if (targets.materials) {
        const M = targets.materials;
        for (const key of ['gold', 'foliage', 'accent', 'crystal']) {
            const mat = M[key];
            if (!mat) continue;
            const ma = a.materials[key];
            const mb = b.materials[key];
            lerpColor(mat.color, ma.color, mb.color, t);
            lerpColor(mat.emissive, ma.emissive, mb.emissive, t);
            mat.metalness = lerpNum(ma.metalness, mb.metalness, t);
            mat.roughness = lerpNum(ma.roughness, mb.roughness, t);
            mat.emissiveIntensity = lerpNum(ma.emissiveIntensity, mb.emissiveIntensity, t);
            if ('clearcoat' in mat && ma.clearcoat !== undefined && mb.clearcoat !== undefined) {
                mat.clearcoat = lerpNum(ma.clearcoat, mb.clearcoat, t);
            }
        }
        if (M.garland) {
            lerpColor(M.garland.color, a.materials.garland.color, b.materials.garland.color, t);
            lerpColor(M.garland.emissive, a.materials.garland.emissive, b.materials.garland.emissive, t);
        }
        if (M.star) {
            lerpColor(M.star.color, a.materials.star.color, b.materials.star.color, t);
            lerpColor(M.star.emissive, a.materials.star.emissive, b.materials.star.emissive, t);
        }
        if (M.dust) {
            lerpColor(M.dust.color, a.materials.dust, b.materials.dust, t);
        }
        if (M.ring) {
            lerpColor(M.ring.color, a.materials.ring, b.materials.ring, t);
        }
        if (M.snowFar) lerpColor(M.snowFar.color, a.materials.snow, b.materials.snow, t);
        if (M.snowNear) lerpColor(M.snowNear.color, a.materials.snow, b.materials.snow, t);
        if (M.photoFrame) lerpColor(M.photoFrame.color, a.materials.gold.color, b.materials.gold.color, t);
        if (M.skyUniforms) {
            lerpColor(M.skyUniforms.uZenith.value, a.sky.zenith, b.sky.zenith, t);
            lerpColor(M.skyUniforms.uHorizon.value, a.sky.horizon, b.sky.horizon, t);
            lerpColor(M.skyUniforms.uAuroraA.value, a.sky.auroraA, b.sky.auroraA, t);
            lerpColor(M.skyUniforms.uAuroraB.value, a.sky.auroraB, b.sky.auroraB, t);
            M.skyUniforms.uAuroraStrength.value = lerpNum(a.sky.auroraStrength, b.sky.auroraStrength, t);
        }
        if (M.ribbonUniforms) {
            lerpColor(M.ribbonUniforms.uColor.value, a.materials.garland.color, b.materials.garland.color, t);
        }
        if (M.auraMaterial) {
            lerpColor(M.auraMaterial.color, a.materials.garland.emissive, b.materials.garland.emissive, t);
        }
    }
}
