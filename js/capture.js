/**
 * 纪念导出模块：
 *  1. 高清 PNG 海报导出（主题联动配色 + 可自定义祝福标题）
 *  2. 浏览器内一键录制 10s 分享短片（captureStream + MediaRecorder）
 */
import { STATE } from './config.js';
import { getTheme } from './themes.js';
import { composer, renderer } from './scene.js';

export async function saveImage(customTitle = 'Merry Christmas', customSubtitle = 'WINTER MEMORIES · 2026') {
    const gl = renderer.domElement;
    composer.render();

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(gl, 0, 0);
    drawPosterTypography(ctx, canvas.width, canvas.height, customTitle, customSubtitle);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;

    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    return triggerBlobDownload(blob, `christmas-tree-${STATE.theme}-${stamp}.png`);
}

function drawPosterTypography(ctx, width, height, title, subtitle) {
    const scale = width / 1600;
    const theme = getTheme(STATE.theme);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = theme.poster.glow;
    ctx.shadowBlur = 36 * scale;

    const size = Math.round(54 * scale);
    ctx.font = `400 ${size}px Cinzel, "Times New Roman", serif`;
    if ('letterSpacing' in ctx) {
        ctx.letterSpacing = `${Math.round(6 * scale)}px`;
    }

    const gradient = ctx.createLinearGradient(0, 56 * scale, 0, 56 * scale + size);
    gradient.addColorStop(0, theme.poster.titleTop);
    gradient.addColorStop(1, theme.poster.titleBottom);
    ctx.fillStyle = gradient;
    ctx.fillText(title || 'Merry Christmas', width / 2, (62 + 52) * scale);

    ctx.shadowBlur = 0;
    if ('letterSpacing' in ctx) {
        ctx.letterSpacing = `${Math.round(3 * scale)}px`;
    }
    ctx.font = `500 ${Math.round(15 * scale)}px ui-monospace, Menlo, monospace`;
    ctx.fillStyle = theme.poster.subtitle;
    ctx.fillText(subtitle || 'WINTER MEMORIES · 2026', width / 2, height - 34 * scale);
    ctx.restore();
}

export function recordShareClip({ durationMs = 10000, onProgress, onStart, onFinish } = {}) {
    if (typeof MediaRecorder === 'undefined' || !renderer?.domElement?.captureStream) {
        return Promise.reject(new Error('当前浏览器不支持 MediaRecorder 画布录屏'));
    }

    const stream = renderer.domElement.captureStream(60);
    const candidates = [
        'video/mp4;codecs=avc1',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
    ];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 10_000_000,
    });

    const chunks = [];
    recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    return new Promise((resolve, reject) => {
        const startTime = performance.now();
        let timer = 0;

        recorder.onerror = (err) => {
            clearInterval(timer);
            onFinish?.(false);
            reject(err);
        };

        recorder.onstop = () => {
            clearInterval(timer);
            stream.getTracks().forEach((t) => t.stop());
            const type = recorder.mimeType || 'video/webm';
            const ext = type.includes('mp4') ? 'mp4' : 'webm';
            const blob = new Blob(chunks, { type });
            const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
            const ok = triggerBlobDownload(blob, `christmas-tree-${STATE.theme}-${stamp}.${ext}`);
            onFinish?.(ok);
            resolve(ok);
        };

        onStart?.();
        recorder.start(250);

        timer = setInterval(() => {
            const pct = Math.min(1, (performance.now() - startTime) / durationMs);
            onProgress?.(pct);
            if (pct >= 1 && recorder.state === 'recording') {
                recorder.stop();
            }
        }, 80);
    });
}

function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const opened = isIOS() ? window.open(url, '_blank') : clickDownload(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 12000);
    return Boolean(opened);
}

function clickDownload(url, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    return true;
}

function isIOS() {
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}
