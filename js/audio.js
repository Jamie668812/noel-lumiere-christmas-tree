/**
 * 内置多曲目圣诞 BGM 点唱机 & Web Audio 交互拟音引擎（v3.0）。
 *
 * 内置 6 首可切换曲目：
 *  0. 願い〜あの頃のキミへ〜 · 當山みれい（内置 MP3）
 *  1. Replay (姐姐真漂亮) · SHINee（内置 MP3）
 *  2. Silent Night · 平安夜（三声部复调合成）
 *  3. Jingle Bells · 铃儿响叮当（钢片琴 + 雪橇铃）
 *  4. We Wish You a Merry Christmas（圣诞圆舞曲）
 *  5. Aurora Lullaby · 冬夜极光（极光氛围分解和弦）
 * 并支持用户导入自定义本地 MP3。
 */
import { STATE } from './config.js';

export const BUILTIN_TRACKS = [
    {
        id: 'mp3-wish',
        title: '願い〜あの頃のキミへ〜 · 當山みれい',
        type: 'file',
        src: './assets/audio/bgm-01.mp3',
    },
    {
        id: 'mp3-replay',
        title: 'Replay (姐姐真漂亮) · SHINee',
        type: 'file',
        src: './assets/audio/bgm-02.mp3',
    },
    {
        id: 'silent-night',
        title: 'Silent Night · 平安夜',
        type: 'synth',
        beatSec: 0.70,
        sleighBells: false,
        seq: [
            [67, 0.75], [69, 0.25], [67, 0.5], [64, 1.5],
            [67, 0.75], [69, 0.25], [67, 0.5], [64, 1.5],
            [74, 1.0],  [74, 0.5],  [71, 1.5],
            [72, 1.0],  [72, 0.5],  [67, 1.5],
            [69, 1.0],  [69, 0.5],  [72, 0.75], [71, 0.25], [69, 0.5],
            [67, 0.75], [69, 0.25], [67, 0.5],  [64, 1.5],
            [74, 1.0],  [74, 0.5],  [77, 0.75], [74, 0.25], [71, 0.5],
            [72, 1.5],  [76, 1.5],
            [72, 0.75], [67, 0.25], [64, 0.5],  [67, 0.75], [65, 0.25], [62, 0.5],
            [60, 2.0],  [0, 1.0],
        ],
        chords: {
            0: [48, 55, 60], 4: [48, 55, 60], 8: [43, 50, 55], 11: [48, 55, 60],
            14: [53, 57, 60], 19: [48, 55, 60], 23: [43, 50, 55], 28: [48, 55, 60],
            32: [43, 50, 55], 36: [48, 55, 60],
        },
    },
    {
        id: 'jingle-bells',
        title: 'Jingle Bells · 铃儿响叮当',
        type: 'synth',
        beatSec: 0.44,
        sleighBells: true,
        seq: [
            [64, 0.5], [64, 0.5], [64, 1.0],
            [64, 0.5], [64, 0.5], [64, 1.0],
            [64, 0.5], [67, 0.5], [60, 0.75], [62, 0.25], [64, 1.5], [0, 0.5],
            [65, 0.5], [65, 0.5], [65, 0.75], [65, 0.25],
            [65, 0.5], [64, 0.5], [64, 0.5], [64, 0.5],
            [64, 0.5], [62, 0.5], [62, 0.5], [64, 0.5], [62, 1.0], [67, 1.0],
            [64, 0.5], [64, 0.5], [64, 1.0],
            [64, 0.5], [64, 0.5], [64, 1.0],
            [64, 0.5], [67, 0.5], [60, 0.75], [62, 0.25], [64, 1.5], [0, 0.5],
            [65, 0.5], [65, 0.5], [65, 0.75], [65, 0.25],
            [65, 0.5], [64, 0.5], [64, 0.5], [64, 0.5],
            [67, 0.5], [67, 0.5], [65, 0.5], [62, 0.5], [60, 1.5], [0, 0.5],
        ],
        chords: {
            0: [48, 52, 55], 6: [48, 52, 55], 12: [53, 57, 60], 17: [48, 52, 55],
            20: [50, 54, 57], 25: [43, 47, 50], 26: [48, 52, 55], 38: [53, 57, 60],
            46: [43, 47, 50], 50: [48, 52, 55],
        },
    },
    {
        id: 'we-wish',
        title: 'We Wish You a Merry Christmas',
        type: 'synth',
        beatSec: 0.48,
        sleighBells: true,
        seq: [
            [62, 0.5], [67, 0.5], [67, 0.25], [69, 0.25], [67, 0.25], [66, 0.25],
            [64, 0.5], [64, 0.5], [64, 0.5],
            [69, 0.5], [69, 0.25], [71, 0.25], [69, 0.25], [67, 0.25],
            [66, 0.5], [62, 0.5], [62, 0.5],
            [71, 0.5], [71, 0.25], [72, 0.25], [71, 0.25], [69, 0.25],
            [67, 0.5], [64, 0.5], [62, 0.25], [62, 0.25],
            [64, 0.5], [69, 0.5], [66, 0.5], [67, 1.5], [0, 0.5],
        ],
        chords: {
            0: [43, 47, 50], 6: [48, 52, 55], 9: [50, 54, 57], 14: [47, 50, 54],
            17: [48, 52, 55], 22: [43, 47, 50], 26: [48, 52, 55], 28: [50, 54, 57], 29: [43, 47, 50],
        },
    },
    {
        id: 'aurora-lullaby',
        title: 'Aurora Lullaby · 冬夜极光',
        type: 'synth',
        beatSec: 0.66,
        sleighBells: false,
        seq: [
            [60, 0.5], [67, 0.5], [72, 0.5], [74, 0.5], [76, 1.0], [72, 1.0],
            [57, 0.5], [64, 0.5], [69, 0.5], [71, 0.5], [72, 1.0], [67, 1.0],
            [53, 0.5], [60, 0.5], [65, 0.5], [69, 0.5], [72, 1.0], [69, 1.0],
            [55, 0.5], [62, 0.5], [67, 0.5], [71, 0.5], [74, 1.5], [0, 0.5],
        ],
        chords: {
            0: [48, 55, 60], 6: [45, 52, 57], 12: [41, 48, 53], 18: [43, 50, 55],
        },
    },
];

let ctx = null;
let masterGain = null;
let mp3Bus = null;
let synthBus = null;
let sfxBus = null;

let schedulerId = 0;
let noteIndex = 0;
let nextNoteTime = 0;

let mediaAudioEl = null;
let mediaSource = null;
let customFileUrl = null;
let customTrackName = null;

function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
}

function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = STATE.audioMuted ? 0 : 0.65;
    masterGain.connect(ctx.destination);

    // 真实 MP3 / 自定义音频走纯净直通总线（零人工延迟混响，保留原曲干净母带音质）
    mp3Bus = ctx.createGain();
    mp3Bus.gain.value = 0.85;
    mp3Bus.connect(masterGain);

    // 立体声温暖大厅延迟混响总线（仅用于干声合成八音盒与交互拟音）
    const delayL = ctx.createDelay(1.0);
    const delayR = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.24;
    delayR.delayTime.value = 0.37;

    const fbFilter = ctx.createBiquadFilter();
    fbFilter.type = 'lowpass';
    fbFilter.frequency.value = 2400;

    const fbGain = ctx.createGain();
    fbGain.gain.value = 0.24;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.24;

    delayL.connect(delayR);
    delayR.connect(fbFilter);
    fbFilter.connect(fbGain);
    fbGain.connect(delayL);
    delayL.connect(wetGain);
    delayR.connect(wetGain);
    wetGain.connect(masterGain);

    synthBus = ctx.createGain();
    synthBus.gain.value = 0.62;
    synthBus.connect(masterGain);
    synthBus.connect(delayL);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.68;
    sfxBus.connect(masterGain);
    sfxBus.connect(delayL);

    return ctx;
}

function ensureMediaElement() {
    if (mediaAudioEl) return mediaAudioEl;
    const audioCtx = ensureContext();
    mediaAudioEl = new Audio();
    mediaAudioEl.loop = true;
    mediaAudioEl.crossOrigin = 'anonymous';
    if (audioCtx && !mediaSource) {
        mediaSource = audioCtx.createMediaElementSource(mediaAudioEl);
        mediaSource.connect(mp3Bus);
    }
    return mediaAudioEl;
}

function stopSynthScheduler() {
    if (schedulerId) {
        clearInterval(schedulerId);
        schedulerId = 0;
    }
}

function playCelestaNote(midi, time, durSec, vel = 0.14) {
    if (!ctx || !synthBus || midi <= 0) return;
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const g = ctx.createGain();
    const hg = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2.0, time);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(vel, time + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.min(2.2, durSec * 1.55));

    hg.gain.setValueAtTime(0.0001, time);
    hg.gain.exponentialRampToValueAtTime(vel * 0.22, time + 0.006);
    hg.gain.exponentialRampToValueAtTime(0.0001, time + 0.24);

    osc.connect(g);
    harm.connect(hg);
    hg.connect(g);
    g.connect(synthBus);

    osc.start(time);
    harm.start(time);
    osc.stop(time + 2.3);
    harm.stop(time + 2.3);
}

function playWarmPadChord(midis, time, durSec) {
    if (!ctx || !synthBus || !midis?.length) return;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;
    filter.connect(synthBus);

    for (const m of midis) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(m), time);
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(0.036, time + 0.28);
        g.gain.exponentialRampToValueAtTime(0.0001, time + durSec);
        osc.connect(g);
        g.connect(filter);
        osc.start(time);
        osc.stop(time + durSec + 0.1);
    }
}

function playSoftSleighTick(time) {
    if (!ctx || !synthBus) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(4800 + Math.random() * 900, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.015, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);
    osc.connect(g);
    g.connect(synthBus);
    osc.start(time);
    osc.stop(time + 0.1);
}

function startSynthTrack(track) {
    if (!ctx) return;
    stopSynthScheduler();
    noteIndex = 0;
    nextNoteTime = ctx.currentTime + 0.05;

    const tick = () => {
        if (!ctx || STATE.audioMuted) return;
        while (nextNoteTime < ctx.currentTime + 0.35) {
            const [midi, beats] = track.seq[noteIndex];
            const dur = beats * track.beatSec;
            if (midi > 0) {
                playCelestaNote(midi, nextNoteTime, dur, 0.13);
            }
            const chord = track.chords?.[noteIndex];
            if (chord) {
                playWarmPadChord(chord, nextNoteTime, Math.max(1.6, dur * 3.5));
            }
            if (track.sleighBells && noteIndex % 2 === 0) {
                playSoftSleighTick(nextNoteTime);
            }
            nextNoteTime += dur;
            noteIndex = (noteIndex + 1) % track.seq.length;
        }
    };

    schedulerId = setInterval(tick, 110);
    tick();
}

async function activateCurrentTrack() {
    if (STATE.audioMuted) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
    }

    stopSynthScheduler();

    if (customFileUrl) {
        const el = ensureMediaElement();
        if (el.src !== customFileUrl) el.src = customFileUrl;
        el.play().catch(() => {});
        return;
    }

    const track = BUILTIN_TRACKS[STATE.audioTrackIndex] || BUILTIN_TRACKS[0];
    if (track.type === 'file') {
        const el = ensureMediaElement();
        const targetAbs = new URL(track.src, location.href).href;
        if (el.src !== targetAbs) {
            el.src = track.src;
        }
        try {
            await el.play();
        } catch (err) {
            console.warn('[audio] 内置 MP3 播放失败，自动回退至平安夜八音盒:', err);
            const fallback = BUILTIN_TRACKS.find((t) => t.type === 'synth');
            if (fallback) startSynthTrack(fallback);
        }
    } else {
        if (mediaAudioEl && !mediaAudioEl.paused) mediaAudioEl.pause();
        startSynthTrack(track);
    }
}

export function getCurrentTrackTitle() {
    if (customTrackName) return `自定义 · ${customTrackName}`;
    return (BUILTIN_TRACKS[STATE.audioTrackIndex] || BUILTIN_TRACKS[0]).title;
}

export async function setAudioMuted(muted) {
    STATE.audioMuted = muted;
    if (muted) {
        if (masterGain && ctx) {
            masterGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.08);
        }
        stopSynthScheduler();
        if (mediaAudioEl && !mediaAudioEl.paused) mediaAudioEl.pause();
        return false;
    }

    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
    }
    STATE.audioStarted = true;
    masterGain.gain.setTargetAtTime(0.65, audioCtx.currentTime, 0.08);
    await activateCurrentTrack();
    return true;
}

export async function toggleAudio() {
    return setAudioMuted(!STATE.audioMuted);
}

export async function nextTrack() {
    customFileUrl = null;
    customTrackName = null;
    STATE.audioTrackIndex = (STATE.audioTrackIndex + 1) % BUILTIN_TRACKS.length;
    if (STATE.audioMuted) {
        await setAudioMuted(false);
    } else {
        await activateCurrentTrack();
    }
    return getCurrentTrackTitle();
}

export async function loadCustomBgmFile(file) {
    if (!file) return false;
    if (customFileUrl) URL.revokeObjectURL(customFileUrl);
    customFileUrl = URL.createObjectURL(file);
    customTrackName = file.name.replace(/\.[^/.]+$/, '');
    await setAudioMuted(false);
    return true;
}

export function playSfx(type) {
    if (STATE.audioMuted || !ctx || !sfxBus || ctx.state !== 'running') return;
    const t = ctx.currentTime;

    if (type === 'tree') {
        [72, 76, 79, 83, 86].forEach((m, idx) => playBell(midiToFreq(m), t + idx * 0.06, 0.08, 0.72));
    } else if (type === 'scatter') {
        playWhoosh(t);
        [84, 88, 91].forEach((m, idx) => playBell(midiToFreq(m), t + 0.08 + idx * 0.07, 0.055, 0.6));
    } else if (type === 'focus') {
        playBell(midiToFreq(79), t, 0.085, 0.55);
        playBell(midiToFreq(84), t + 0.08, 0.095, 0.85);
    } else if (type === 'theme') {
        [88, 95, 100].forEach((m, idx) => playBell(midiToFreq(m), t + idx * 0.03, 0.05, 0.42));
    } else if (type === 'star' || type === 'wish') {
        [72, 76, 79, 84, 88, 91].forEach((m, idx) => playBell(midiToFreq(m), t + idx * 0.045, 0.085, 1.35));
    } else if (type === 'brush') {
        const notes = [84, 86, 88, 91, 93];
        const m = notes[Math.floor(Math.random() * notes.length)];
        playBell(midiToFreq(m), t, 0.032, 0.35);
    }
}

function playBell(freq, time, amp, dur) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(amp, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(time);
    osc.stop(time + dur + 0.05);
}

function playWhoosh(time) {
    const len = Math.floor(ctx.sampleRate * 0.42);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, time);
    filter.frequency.exponentialRampToValueAtTime(1900, time + 0.32);
    filter.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(0.10, time + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.42);

    src.connect(filter);
    filter.connect(g);
    g.connect(sfxBus);
    src.start(time);
}
