/**
 * 真实拍立得相卡系统：
 *  - 1:1.22 经典拍立得比例（暖米相纸纹 + 香槟金细边框 + 烫金背面 + 手写配文/日期）
 *  - 兼容字符串与对象格式 manifest.json
 *  - 支持聚焦后编辑配文并持久化到 localStorage
 *  - 无外网时自动挂载 6 张手绘风圣诞明信片
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, themeMaterials } from './scene.js';
import { getTheme } from './themes.js';
import { Particle, particleSystem } from './particle.js';
import {
    CHRISTMAS_CARD_META,
    createChristmasCardTexture,
    createPaperTexture,
    createPolaroidBackTexture,
    createSnowflakeTexture,
    mulberry32,
} from './utils.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const CAPTION_STORAGE_KEY = 'grand-luxury-tree:captions:v2';

const photoMeshGroup = new THREE.Group();
const textureLoader = new THREE.TextureLoader();
textureLoader.setCrossOrigin('anonymous');

let sharedGeo = null;
let sharedMat = null;
let layoutQueued = false;
const photoRecords = []; // { id, group, captionMesh, captionTex, caption, date }

function ensureSharedResources() {
    if (sharedGeo) return;
    const theme = getTheme(STATE.theme);

    sharedGeo = {
        rim:     new THREE.BoxGeometry(1.42, 1.72, 0.036),
        paper:   new THREE.PlaneGeometry(1.34, 1.64),
        caption: new THREE.PlaneGeometry(1.18, 0.28),
    };

    const frameMat = new THREE.MeshStandardMaterial({
        color: theme.materials.gold.color,
        metalness: 0.88,
        roughness: 0.30,
        envMapIntensity: 0.85,
    });
    themeMaterials.photoFrame = frameMat;

    sharedMat = {
        frame: frameMat,
        // 用柔和基础材质 + 0xbab2a4 压低峰值亮度，避免贴近镜头时触发 Bloom 泛白糊掉照片与手写配文
        paper: new THREE.MeshBasicMaterial({
            map: createPaperTexture(),
            color: 0xbab2a4,
        }),
        back: new THREE.MeshBasicMaterial({
            map: createPolaroidBackTexture(),
            color: 0xbcb4a6,
        }),
    };
}

export function initPhotos() {
    ensureSharedResources();
    mainGroup.add(photoMeshGroup);
}

export function photoCount() {
    return photoRecords.length;
}

export function getPhotoRecords() {
    return photoRecords;
}

export function getPhotoGroupByIndex(idx) {
    if (!photoRecords.length) return null;
    const safe = ((idx % photoRecords.length) + photoRecords.length) % photoRecords.length;
    return photoRecords[safe].group;
}

export function getPhotoRecordByGroup(group) {
    return photoRecords.find((r) => r.group === group) || null;
}

export function getRaycasterTargets() {
    return photoMeshGroup.children;
}

export function resolvePhotoGroupFromHit(object) {
    let cur = object;
    while (cur) {
        if (cur.userData?.isPolaroid) return cur;
        if (cur.userData?.photoGroup) return cur.userData.photoGroup;
        cur = cur.parent;
    }
    return null;
}

function loadStoredCaptions() {
    try {
        const raw = localStorage.getItem(CAPTION_STORAGE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function saveStoredCaption(id, caption, date) {
    try {
        const map = loadStoredCaptions();
        map[id] = { caption, date };
        localStorage.setItem(CAPTION_STORAGE_KEY, JSON.stringify(map));
    } catch {
        // ignore storage quota errors
    }
}

function renderCaptionTexture(caption, date) {
    const w = 512;
    const h = 120;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#f6f1e7';
    ctx.fillRect(0, 0, w, h);

    // 主配文
    ctx.fillStyle = '#2d241d';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 32px "LXGW WenKai", "PingFang SC", "Microsoft YaHei", serif';
    const text = (caption || 'Winter Memories').slice(0, 22);
    ctx.fillText(text, w / 2, 46);

    // 底部日期
    ctx.fillStyle = '#8b7760';
    ctx.font = '500 20px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(date || '2026.12.25', w / 2, 92);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export function updatePhotoCaption(group, newCaption, newDate) {
    const rec = getPhotoRecordByGroup(group);
    if (!rec) return null;

    rec.caption = newCaption.trim() || rec.caption;
    rec.date = newDate.trim() || rec.date;

    const nextTex = renderCaptionTexture(rec.caption, rec.date);
    rec.captionMesh.material.map?.dispose?.();
    rec.captionMesh.material.map = nextTex;
    rec.captionMesh.material.needsUpdate = true;

    saveStoredCaption(rec.id, rec.caption, rec.date);
    return rec;
}

export async function loadInitialPhotos() {
    const manifestEntries = await readManifest();

    if (manifestEntries.length) {
        await Promise.all(
            manifestEntries.map((entry) =>
                loadPhotoUrl(`./images/${entry.file}`, {
                    id: `manifest:${entry.file}`,
                    caption: entry.caption || cleanFilename(entry.file),
                    date: entry.date || '2026.12.25',
                })
            )
        );
    } else if (CONFIG.preload.fallbackImages.length) {
        await Promise.all(
            CONFIG.preload.fallbackImages.map((url, idx) =>
                loadPhotoUrl(url, {
                    id: `fallback:${idx}`,
                    caption: CHRISTMAS_CARD_META[idx % CHRISTMAS_CARD_META.length].caption,
                    date: CHRISTMAS_CARD_META[idx % CHRISTMAS_CARD_META.length].date,
                })
            )
        );
    }

    // 离线 / 无配置时，默认挂载 6 张手绘圣诞主题明信片
    if (photoCount() === 0) {
        for (let i = 0; i < CONFIG.photos.placeholderCount; i++) {
            const meta = CHRISTMAS_CARD_META[i % CHRISTMAS_CARD_META.length];
            addPhotoToScene(createChristmasCardTexture(i), {
                id: `christmas-card-${i}`,
                caption: meta.caption,
                date: meta.date,
            });
        }
    }
}

async function readManifest() {
    try {
        const res = await fetch(CONFIG.preload.manifest, { cache: 'no-cache' });
        if (!res.ok) return [];
        const list = await res.json();
        if (!Array.isArray(list)) return [];
        return list
            .map((item) => {
                if (typeof item === 'string') return { file: item };
                if (item && typeof item.file === 'string') return item;
                return null;
            })
            .filter(Boolean);
    } catch {
        return [];
    }
}

function loadPhotoUrl(url, meta) {
    return new Promise((resolve) => {
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                addPhotoToScene(texture, meta);
                resolve(true);
            },
            undefined,
            () => {
                console.warn(`[photos] 加载失败: ${url}`);
                resolve(false);
            }
        );
    });
}

function cleanFilename(name) {
    return name
        .replace(/\.[^/.]+$/, '')
        .replace(/[_-]+/g, ' ')
        .trim() || 'Christmas Memory';
}

export function addPhotoToScene(texture, meta = {}) {
    if (photoCount() >= CONFIG.photos.maxCount) {
        texture.dispose();
        return false;
    }

    ensureSharedResources();

    const stored = loadStoredCaptions();
    const id = meta.id || `photo-${photoRecords.length}`;
    const saved = stored[id];
    const caption = saved?.caption || meta.caption || 'Winter Memory';
    const date = saved?.date || meta.date || '2026.12.25';

    // 照片内容区域（1.16 x 1.16 框内保持原图比例裁切适配）
    let imgW = 1.16;
    let imgH = 1.16;
    if (texture.image && texture.image.width && texture.image.height) {
        const aspect = texture.image.width / texture.image.height;
        if (aspect > 1) imgH = imgW / aspect;
        else imgW = imgH * aspect;
    }

    const group = new THREE.Group();
    const idx = photoRecords.length;
    group.userData = { isPolaroid: true, photoIndex: idx };

    // 香槟金底座框
    const rimMesh = new THREE.Mesh(sharedGeo.rim, sharedMat.frame);
    rimMesh.userData.photoGroup = group;

    // 正面暖米相纸
    const frontPaper = new THREE.Mesh(sharedGeo.paper, sharedMat.paper);
    frontPaper.position.z = 0.021;
    frontPaper.userData.photoGroup = group;

    // 背面烫金封底
    const backPaper = new THREE.Mesh(sharedGeo.paper, sharedMat.back);
    backPaper.position.z = -0.021;
    backPaper.rotation.y = Math.PI;
    backPaper.userData.photoGroup = group;

    // 照片本体（压低峰值白点至 0xc8c8c8，确保 ACES 下色彩饱和且零 Bloom 溢光）
    const photoMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(imgW, imgH),
        new THREE.MeshBasicMaterial({
            map: texture,
            color: 0xc8c8c8,
            side: THREE.FrontSide,
        })
    );
    photoMesh.position.set(0, 0.14, 0.025);
    photoMesh.userData.photoGroup = group;

    // 底部手写配文区（同步压低纸底亮度，保证黑墨手写字锐利可读）
    const captionTex = renderCaptionTexture(caption, date);
    const captionMesh = new THREE.Mesh(
        sharedGeo.caption,
        new THREE.MeshBasicMaterial({ map: captionTex, color: 0xbab2a4 })
    );
    captionMesh.position.set(0, -0.60, 0.025);
    captionMesh.userData.photoGroup = group;

    // 暖光背衬柔光圈（增强树上远景的记忆画廊存在感）
    const haloSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: createSnowflakeTexture(true),
            color: '#FFE0A3',
            transparent: true,
            opacity: 0.18,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        })
    );
    haloSprite.position.set(0, 0, -0.06);
    haloSprite.scale.set(2.3, 2.7, 1);

    group.add(haloSprite, rimMesh, frontPaper, backPaper, photoMesh, captionMesh);
    group.scale.setScalar(1.18);

    photoMeshGroup.add(group);

    const photoRand = mulberry32(CONFIG.seed + 900 + idx * 31);
    const particle = new Particle(group, 'PHOTO', false, null, photoRand);
    particleSystem.push(particle);

    photoRecords.push({ id, group, captionMesh, caption, date });
    queueLayout();
    return true;
}

function queueLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    queueMicrotask(() => {
        layoutQueued = false;
        updatePhotoLayout();
    });
}

export function updatePhotoLayout() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    if (!photos.length) return;

    const fullH = CONFIG.particles.treeHeight;
    const h = fullH * 0.86;
    const stepY = h / photos.length;

    photos.forEach((p, i) => {
        const y = -h / 2 + stepY * i + stepY / 2;
        const t = (y + fullH / 2) / fullH;
        const tierPhase = (t * 6) % 1;
        const tierFlare = 1.0 + 0.14 * (1.0 - tierPhase);
        const r = Math.max(CONFIG.particles.treeRadius * (1.0 - t) * tierFlare, 1.5) + 3.0;
        const angle = t * Math.PI * 2 * CONFIG.photos.loops + i * GOLDEN_ANGLE;

        p.hNorm = t;
        p.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);

        // HEART 形态：环绕心形外圈浪漫轨道
        const orbitA = (i / Math.max(1, photos.length)) * Math.PI * 2;
        p.posHeart.set(
            Math.cos(orbitA) * 14.5,
            Math.sin(orbitA) * 10.5 + 2.0,
            Math.sin(orbitA * 2) * 3.8
        );

        // SNOWFLAKE 形态：环绕六芒晶雪外圈
        p.posSnowflake.set(
            Math.cos(orbitA + Math.PI / 6) * 14.0,
            Math.sin(orbitA + Math.PI / 6) * 11.5 + 1.6,
            Math.cos(orbitA * 3) * 2.5
        );

        if (!p.fromPos || p.fromPos.lengthSq() === 0) {
            p.fromPos.copy(p.posTree);
            p.mesh.position.copy(p.posTree);
        }
    });
}

export function handleImageUpload(event, onLoaded) {
    const files = Array.from(event.target.files || []).filter((f) => f.type.startsWith('image/'));
    event.target.value = '';
    if (!files.length) return;

    const room = CONFIG.photos.maxCount - photoCount();
    if (room <= 0) {
        console.warn(`[photos] 已达到 ${CONFIG.photos.maxCount} 张上限`);
        return;
    }

    const slice = files.slice(0, room);
    let done = 0;
    slice.forEach((file) => {
        const url = URL.createObjectURL(file);
        const d = file.lastModified ? new Date(file.lastModified) : new Date();
        const dateStr = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;

        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                addPhotoToScene(texture, {
                    id: `upload:${file.name}`,
                    caption: cleanFilename(file.name),
                    date: dateStr,
                });
                URL.revokeObjectURL(url);
                done++;
                if (done === slice.length) onLoaded?.(slice.length);
            },
            undefined,
            () => {
                console.warn(`[photos] 无法读取 ${file.name}`);
                URL.revokeObjectURL(url);
                done++;
                if (done === slice.length) onLoaded?.(slice.length);
            }
        );
    });
}
