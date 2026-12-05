/**
 * 确定性数学工具、闭式阻尼弹簧、手势滤波与程序化纹理生成。
 */
import * as THREE from 'three';

/** 确定性伪随机数生成器（Mulberry32），确保场景初始化与 renderAt(t) 100% 可复现。 */
export function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

export function lerp(a, b, t) {
    return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

/** 帧率无关阻尼系数。 */
export function damp(k, dt) {
    return 1 - Math.exp(-k * dt);
}

/**
 * 闭式解析阻尼弹簧阶跃响应（0 -> 1，零帧间积分状态）。
 * @param {number} t 已流逝时间（秒）
 * @param {number} omega 自然角频率 rad/s
 * @param {number} zeta 阻尼比（1.0 无过冲，0.8 轻弹一次，0.55-0.62 灵动两弹）
 */
export function closedFormSpring(t, omega = 9.5, zeta = 0.62) {
    if (t <= 0) return 0;
    const decay = Math.exp(-zeta * omega * t);
    if (decay < 1e-4) return 1;

    if (zeta < 0.999) {
        const s = Math.sqrt(1 - zeta * zeta);
        const wd = omega * s;
        return 1 - decay * (Math.cos(wd * t) + (zeta / s) * Math.sin(wd * t));
    }
    return 1 - decay * (1 + omega * t);
}

/** 二维 One-Euro 低延迟平滑滤波器，消除手掌微颤同时保留快速挥手响应。 */
export class OneEuroFilter2D {
    constructor(minCutoff = 1.6, beta = 0.08, dCutoff = 1.0) {
        this.minCutoff = minCutoff;
        this.beta = beta;
        this.dCutoff = dCutoff;
        this.reset();
    }

    reset() {
        this.initialized = false;
        this.x = 0;
        this.y = 0;
        this.dx = 0;
        this.dy = 0;
        this.lastT = 0;
    }

    alpha(cutoff, dt) {
        const tau = 1 / (2 * Math.PI * cutoff);
        return 1 / (1 + tau / Math.max(dt, 1e-4));
    }

    filter(nx, ny, tSec) {
        if (!this.initialized) {
            this.initialized = true;
            this.x = nx;
            this.y = ny;
            this.dx = 0;
            this.dy = 0;
            this.lastT = tSec;
            return { x: nx, y: ny, vx: 0, vy: 0 };
        }
        const dt = Math.max(tSec - this.lastT, 1 / 120);
        this.lastT = tSec;

        const vxRaw = (nx - this.x) / dt;
        const vyRaw = (ny - this.y) / dt;
        const ad = this.alpha(this.dCutoff, dt);
        this.dx = lerp(this.dx, vxRaw, ad);
        this.dy = lerp(this.dy, vyRaw, ad);

        const speed = Math.hypot(this.dx, this.dy);
        const cutoff = this.minCutoff + this.beta * speed;
        const a = this.alpha(cutoff, dt);

        this.x = lerp(this.x, nx, a);
        this.y = lerp(this.y, ny, a);
        return { x: this.x, y: this.y, vx: this.dx, vy: this.dy };
    }
}

/** 拐杖糖红白金斜纹贴图。 */
export function createCaneTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#faf5eb';
    ctx.fillRect(0, 0, 128, 128);

    ctx.fillStyle = '#991422';
    ctx.beginPath();
    for (let i = -128; i < 256; i += 32) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 32, 128);
        ctx.lineTo(i + 16, 128);
        ctx.lineTo(i - 16, 0);
    }
    ctx.fill();

    // 细金线点缀
    ctx.strokeStyle = '#d9b35f';
    ctx.lineWidth = 2;
    for (let i = -128; i < 256; i += 32) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 32, 128);
        ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 3);
    return texture;
}

/** 生成雪花或近景柔焦散景贴图。 */
export function createSnowflakeTexture(bokeh = false) {
    const size = bokeh ? 64 : 32;
    const half = size / 2;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    if (bokeh) {
        gradient.addColorStop(0, 'rgba(255,255,255,0.85)');
        gradient.addColorStop(0.55, 'rgba(255,255,255,0.45)');
        gradient.addColorStop(0.85, 'rgba(255,255,255,0.12)');
        gradient.addColorStop(1, 'rgba(255,255,255,0)');
    } else {
        gradient.addColorStop(0, 'rgba(255,255,255,1)');
        gradient.addColorStop(0.45, 'rgba(255,255,255,0.65)');
        gradient.addColorStop(1, 'rgba(255,255,255,0)');
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    return new THREE.CanvasTexture(canvas);
}

/** 暖米拍立得微粒相纸纹理。 */
export function createPaperTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f6f1e7';
    ctx.fillRect(0, 0, size, size);

    const rand = mulberry32(990125);
    for (let i = 0; i < 2400; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const alpha = 0.02 + rand() * 0.035;
        ctx.fillStyle = rand() > 0.5 ? `rgba(120, 95, 65, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
        ctx.fillRect(x, y, 1.5, 1.5);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/** 拍立得背面烫金压纹贴图。 */
export function createPolaroidBackTexture() {
    const w = 256;
    const h = 312;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#efe7d8';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(184, 146, 74, 0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    // 中心烫金八角雪花
    ctx.save();
    ctx.translate(w / 2, h / 2 - 14);
    ctx.strokeStyle = 'rgba(184, 146, 74, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -34);
        ctx.moveTo(0, -20);
        ctx.lineTo(-10, -28);
        ctx.moveTo(0, -20);
        ctx.lineTo(10, -28);
        ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(155, 120, 56, 0.8)';
    ctx.font = '600 13px Cinzel, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.fillText('MERRY CHRISTMAS', w / 2, h - 54);
    ctx.font = '400 11px ui-monospace, Menlo, monospace';
    ctx.fillText('WINTER MEMORIES · 2026', w / 2, h - 34);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

export const CHRISTMAS_CARD_META = [
    { caption: '雪夜木屋与第一棵圣诞树', date: '2026.12.24' },
    { caption: '平安夜响起的鎏金铃铛', date: '2026.12.24' },
    { caption: '加倍棉花糖热可可时光', date: '2026.12.25' },
    { caption: '极光雪山与月下驯鹿', date: '2026.12.25' },
    { caption: '掌心里的水晶雪景球', date: '2026.12.25' },
    { caption: '冬青花环与暖烛松果香', date: '2026.12.26' },
];

/**
 * 生成 6 张 768x768 胶片/水彩风高细节圣诞明信片。
 */
export function createChristmasCardTexture(index) {
    const size = 768;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cardIdx = ((index % 6) + 6) % 6;

    const themes = [
        { top: '#0c1f24', mid: '#1c3a3a', bot: '#091114', glow: 'rgba(255,208,135,0.34)', gold: '#f2cb7a', accent: '#c84237' },
        { top: '#1a1126', mid: '#2f1e3d', bot: '#0c0814', glow: 'rgba(255,216,145,0.30)', gold: '#f4d382', accent: '#c93838' },
        { top: '#2b1318', mid: '#472125', bot: '#13080a', glow: 'rgba(255,196,130,0.36)', gold: '#f8cf95', accent: '#d96045' },
        { top: '#061529', mid: '#123857', bot: '#040a14', glow: 'rgba(110,235,220,0.32)', gold: '#bfefff', accent: '#67e8d6' },
        { top: '#102229', mid: '#1d414a', bot: '#081014', glow: 'rgba(255,224,162,0.30)', gold: '#f3d189', accent: '#75cfa8' },
        { top: '#241410', mid: '#3f221b', bot: '#100907', glow: 'rgba(255,194,120,0.34)', gold: '#f1bd72', accent: '#b3282d' },
    ];
    const T = themes[cardIdx];

    // 1. 多层水彩天空渐变
    const sky = ctx.createLinearGradient(0, 0, 0, size);
    sky.addColorStop(0, T.top);
    sky.addColorStop(0.58, T.mid);
    sky.addColorStop(1, T.bot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size, size);

    // 2. 柔焦暖光晕（景深氛围）
    const rad = ctx.createRadialGradient(size * 0.5, size * 0.44, 20, size * 0.5, size * 0.44, size * 0.48);
    rad.addColorStop(0, T.glow);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, size, size);

    // 3. 散景光斑 + 繁星
    const rand = mulberry32(6100 + cardIdx * 131);
    for (let i = 0; i < 18; i++) {
        const bx = 50 + rand() * (size - 100);
        const by = 50 + rand() * (size - 160);
        const br = 12 + rand() * 32;
        const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        bg.addColorStop(0, 'rgba(255, 240, 205, 0.16)');
        bg.addColorStop(1, 'rgba(255, 240, 205, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 70; i++) {
        const sx = 32 + rand() * (size - 64);
        const sy = 32 + rand() * (size - 90);
        const sr = 1 + rand() * 2.6;
        ctx.fillStyle = `rgba(255, 248, 232, ${0.28 + rand() * 0.62})`;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
    }

    // 4. 主题精细插画主体
    ctx.save();
    ctx.translate(size / 2, size * 0.52);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (cardIdx === 0) {
        // 雪夜木屋 + 圣诞树
        ctx.fillStyle = '#dce6ec';
        ctx.beginPath();
        ctx.ellipse(0, 220, 420, 110, 0, 0, Math.PI * 2);
        ctx.fill();
        // 远景冷杉
        ctx.fillStyle = '#113327';
        for (const [tx, ty, sc] of [[-210, 120, 0.85], [205, 115, 0.9], [-125, 130, 0.6]]) {
            ctx.beginPath();
            ctx.moveTo(tx, ty - 140 * sc);
            ctx.lineTo(tx + 72 * sc, ty);
            ctx.lineTo(tx - 72 * sc, ty);
            ctx.closePath();
            ctx.fill();
        }
        // 暖光木屋
        ctx.fillStyle = '#5c3322';
        ctx.fillRect(-120, 10, 175, 120);
        ctx.fillStyle = '#381e15';
        ctx.beginPath();
        ctx.moveTo(-142, 18);
        ctx.lineTo(-32, -72);
        ctx.lineTo(78, 18);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#eef5fa';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(-140, 16);
        ctx.lineTo(-32, -72);
        ctx.lineTo(76, 16);
        ctx.stroke();
        // 温暖透光窗
        ctx.fillStyle = '#ffd57a';
        ctx.shadowColor = '#ffb84d';
        ctx.shadowBlur = 24;
        ctx.fillRect(-88, 42, 46, 46);
        ctx.fillRect(-16, 42, 46, 46);
        ctx.shadowBlur = 0;
        // 前景华丽圣诞树
        ctx.fillStyle = '#144d33';
        for (let l = 0; l < 4; l++) {
            const w = 105 - l * 19;
            const y = 78 - l * 46;
            ctx.beginPath();
            ctx.moveTo(105, y - 64);
            ctx.lineTo(105 + w, y + 32);
            ctx.lineTo(105 - w, y + 32);
            ctx.closePath();
            ctx.fill();
        }
        drawStarShape(ctx, 105, -134, 22, 9, 5, T.gold);
        for (const [ox, oy] of [[86, -42], [128, -12], [72, 34], [136, 56], [104, 18]]) {
            ctx.fillStyle = T.accent;
            ctx.beginPath();
            ctx.arc(ox, oy, 8, 0, Math.PI * 2);
            ctx.fill();
        }
    } else if (cardIdx === 1) {
        // 鎏金双铃 + 冬青枝叶
        for (const dir of [-1, 1]) {
            ctx.save();
            ctx.translate(dir * 58, 22);
            ctx.rotate(dir * 0.28);
            const bellGrad = ctx.createLinearGradient(-60, -80, 60, 80);
            bellGrad.addColorStop(0, '#fff3c4');
            bellGrad.addColorStop(0.5, '#e6b85c');
            bellGrad.addColorStop(1, '#9c6e22');
            ctx.fillStyle = bellGrad;
            ctx.beginPath();
            ctx.moveTo(-64, 72);
            ctx.quadraticCurveTo(-54, -64, 0, -82);
            ctx.quadraticCurveTo(54, -64, 64, 72);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#7a4d12';
            ctx.beginPath();
            ctx.ellipse(0, 72, 64, 14, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = T.gold;
            ctx.beginPath();
            ctx.arc(0, 86, 16, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        ctx.fillStyle = '#1f5e3b';
        for (const a of [-0.9, -0.45, 0.45, 0.9]) {
            ctx.save();
            ctx.translate(0, -86);
            ctx.rotate(a);
            ctx.beginPath();
            ctx.ellipse(0, -42, 18, 46, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        ctx.fillStyle = T.accent;
        ctx.beginPath();
        ctx.ellipse(-44, -84, 46, 20, -0.35, 0, Math.PI * 2);
        ctx.ellipse(44, -84, 46, 20, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -82, 18, 0, Math.PI * 2);
        ctx.fill();
    } else if (cardIdx === 2) {
        // 焦糖热可可 + 棉花糖 + 肉桂棒
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(0, 152, 145, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        const mugGrad = ctx.createLinearGradient(-100, -40, 100, 140);
        mugGrad.addColorStop(0, '#c8483c');
        mugGrad.addColorStop(1, '#7a1c1f');
        ctx.fillStyle = mugGrad;
        ctx.beginPath();
        ctx.roundRect(-98, -32, 196, 178, [12, 12, 42, 42]);
        ctx.fill();
        ctx.strokeStyle = '#a82d2b';
        ctx.lineWidth = 22;
        ctx.beginPath();
        ctx.arc(98, 52, 44, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
        // 奶油泡沫 + 棉花糖
        ctx.fillStyle = '#fff5e6';
        for (const [mx, my, mr] of [[-55, -36, 28], [-12, -46, 32], [35, -38, 28], [66, -28, 22]]) {
            ctx.beginPath();
            ctx.arc(mx, my, mr, 0, Math.PI * 2);
            ctx.fill();
        }
        // 拐杖糖与肉桂
        ctx.strokeStyle = '#fffaf0';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(38, -38);
        ctx.lineTo(86, -124);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 232, 198, 0.52)';
        ctx.lineWidth = 6;
        for (const sx of [-42, 2, 40]) {
            ctx.beginPath();
            ctx.moveTo(sx, -84);
            ctx.bezierCurveTo(sx - 26, -130, sx + 26, -165, sx, -210);
            ctx.stroke();
        }
    } else if (cardIdx === 3) {
        // 极光雪山 + 满月 + 驯鹿剪影（纯净翡翠冰青极光，无紫色）
        const aur = ctx.createLinearGradient(-280, -240, 260, -60);
        aur.addColorStop(0, 'rgba(64, 232, 208, 0)');
        aur.addColorStop(0.5, 'rgba(76, 224, 206, 0.40)');
        aur.addColorStop(1, 'rgba(174, 235, 255, 0)');
        ctx.fillStyle = aur;
        ctx.beginPath();
        ctx.ellipse(0, -145, 320, 72, -0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8f2dc';
        ctx.shadowColor = '#bfefff';
        ctx.shadowBlur = 32;
        ctx.beginPath();
        ctx.arc(110, -130, 56, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        // 远近雪山
        ctx.fillStyle = '#0f2842';
        ctx.beginPath();
        ctx.moveTo(-340, 180);
        ctx.lineTo(-140, -30);
        ctx.lineTo(-10, 70);
        ctx.lineTo(130, -55);
        ctx.lineTo(340, 180);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#d7ecf7';
        ctx.beginPath();
        ctx.ellipse(0, 210, 390, 95, 0, 0, Math.PI * 2);
        ctx.fill();
        // 剪影驯鹿
        ctx.fillStyle = '#081321';
        ctx.beginPath();
        ctx.ellipse(-18, 92, 34, 17, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#081321';
        ctx.beginPath();
        ctx.moveTo(-40, 104); ctx.lineTo(-46, 146);
        ctx.moveTo(-26, 104); ctx.lineTo(-22, 146);
        ctx.moveTo(4, 102); ctx.lineTo(2, 146);
        ctx.moveTo(14, 102); ctx.lineTo(22, 146);
        ctx.moveTo(8, 84); ctx.lineTo(26, 48);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(34, 44, 16, 10, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(26, 36); ctx.lineTo(16, 8); ctx.moveTo(20, 20); ctx.lineTo(32, 12);
        ctx.moveTo(32, 35); ctx.lineTo(46, 10);
        ctx.stroke();
    } else if (cardIdx === 4) {
        // 玻璃水晶雪景球
        const globe = ctx.createRadialGradient(-45, -75, 18, 0, -24, 162);
        globe.addColorStop(0, 'rgba(255,255,255,0.34)');
        globe.addColorStop(0.7, 'rgba(135,205,235,0.12)');
        globe.addColorStop(1, 'rgba(255,255,255,0.42)');
        ctx.fillStyle = globe;
        ctx.strokeStyle = 'rgba(240,250,255,0.72)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, -24, 158, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // 球内雪丘与小松树
        ctx.fillStyle = '#e8f1f5';
        ctx.beginPath();
        ctx.arc(0, -24, 152, 0.35, Math.PI - 0.35);
        ctx.fill();
        ctx.fillStyle = '#18543d';
        ctx.beginPath();
        ctx.moveTo(0, -132);
        ctx.lineTo(64, 54);
        ctx.lineTo(-64, 54);
        ctx.closePath();
        ctx.fill();
        drawStarShape(ctx, 0, -138, 18, 7, 5, T.gold);
        // 胡桃木底座
        const baseG = ctx.createLinearGradient(-110, 96, 110, 175);
        baseG.addColorStop(0, '#804d2c');
        baseG.addColorStop(1, '#3d2111');
        ctx.fillStyle = baseG;
        ctx.beginPath();
        ctx.roundRect(-114, 102, 228, 66, 14);
        ctx.fill();
        ctx.fillStyle = T.gold;
        ctx.fillRect(-76, 124, 152, 18);
    } else {
        // 暖烛松果冬青花环
        ctx.strokeStyle = '#1a4f33';
        ctx.lineWidth = 48;
        ctx.beginPath();
        ctx.arc(0, -10, 126, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#276e47';
        ctx.lineWidth = 22;
        ctx.setLineDash([18, 14]);
        ctx.beginPath();
        ctx.arc(0, -10, 128, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            ctx.fillStyle = i % 2 === 0 ? T.accent : T.gold;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * 126, -10 + Math.sin(a) * 126, 11, 0, Math.PI * 2);
            ctx.fill();
        }
        // 中央暖光蜡烛
        ctx.fillStyle = '#f5ead6';
        ctx.beginPath();
        ctx.roundRect(-24, -46, 48, 118, 6);
        ctx.fill();
        ctx.fillStyle = '#ffcf66';
        ctx.shadowColor = '#ff9d2e';
        ctx.shadowBlur = 32;
        ctx.beginPath();
        ctx.ellipse(0, -76, 13, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
    ctx.restore();

    // 5. 细金内框 + 柔和胶片暗角
    ctx.strokeStyle = 'rgba(242, 203, 122, 0.36)';
    ctx.lineWidth = 3;
    ctx.strokeRect(28, 28, size - 56, size - 56);

    const vig = ctx.createRadialGradient(size / 2, size / 2, size * 0.32, size / 2, size / 2, size * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function drawStarShape(ctx, cx, cy, outerR, innerR, points, fill) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
        const angle = (i * Math.PI) / points - Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
}
