'use strict';
/**
 * Dò mọi thứ prompt cần: level + script trong ripper, thư mục asset, số ver, nhánh git, scene.
 * Chỉ đọc. File duy nhất được ghi là cache ở temp/ của project.
 */

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const DEFAULT_ASSET_ROOT = 'F:\\AssetGame\\AssetCosplaydom';
const RIPPER_SUB = path.join('RipperCosplaydom', 'ExportedProject', 'Assets');
const SCRIPT_SUB = path.join('Scripts', 'Assembly-CSharp');
const LEVEL_SUB = path.join('_GAME', 'Levels');
const IMAGE_RE = /\.(png|jpe?g|webp)$/i;
const ARCHIVE_RE = /\.(rar|zip|7z)$/i;
const CACHE_VERSION = 1;
/** Script nằm trong nhiều level hơn số này là script dùng chung. */
const OWN_SCRIPT_MAX_LEVELS = 2;

const slash = (p) => p.split(path.sep).join('/');

function isDir(p) {
    try { return fs.statSync(p).isDirectory(); } catch (e) { return false; }
}

function readDir(p) {
    try { return fs.readdirSync(p, { withFileTypes: true }); } catch (e) { return []; }
}

function walk(dir, out = []) {
    for (const e of readDir(dir)) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else out.push(p);
    }
    return out;
}

/** "110. Porcelain Queen" -> "porcelainqueen", "Thần đèn" -> "thanden" */
function normalize(text) {
    return String(text || '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .toLowerCase()
        .replace(/^\s*\d+(\.\d+)?\s*[._-]?\s*/, '')
        .replace(/[^a-z0-9]/g, '');
}

function levelKey(folderName) {
    return normalize(folderName.replace(/^(LevelCosplay|LvCosplay|Level|Lv)_?/i, '')) || normalize(folderName);
}

function editDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        for (let j = 1; j <= b.length; j++) {
            row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = row;
    }
    return prev[b.length];
}

/** 0 = không liên quan, 100 = trùng khít. */
function score(query, key) {
    const q = normalize(query);
    if (!q || !key) return 0;
    if (q === key) return 100;
    if (Math.min(q.length, key.length) >= 3 && (key.includes(q) || q.includes(key))) {
        return 60 + Math.round(30 * Math.min(q.length, key.length) / Math.max(q.length, key.length));
    }
    // Gõ lệch chính tả một chút: Freya / Freyja, Dracula / Dracular
    if (Math.min(q.length, key.length) >= 4 && editDistance(q, key) <= (q.length >= 8 ? 2 : 1)) return 55;
    return 0;
}

function rank(query, items) {
    return items
        .map((item) => ({ ...item, score: score(query, item.key) }))
        .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- ripper

function cacheFile(projectRoot) {
    return path.join(projectRoot, 'temp', 'cosplaydom-prompt', 'ripper-index.json');
}

async function buildRipperIndex(ripperRoot, onProgress) {
    const scriptRoot = path.join(ripperRoot, SCRIPT_SUB);
    const levelRoot = path.join(ripperRoot, LEVEL_SUB);
    const scenes = walk(levelRoot).filter((f) => f.endsWith('.unity'));
    const guidToScript = new Map();
    for (const file of walk(scriptRoot)) {
        if (!file.endsWith('.cs.meta')) continue;
        const m = /guid: (\w+)/.exec(await fs.promises.readFile(file, 'latin1'));
        if (m) guidToScript.set(m[1], slash(path.relative(ripperRoot, file)).slice(0, -5));
    }

    const usage = new Map();
    const levels = [];
    for (let i = 0; i < scenes.length; i++) {
        const text = await fs.promises.readFile(scenes[i], 'latin1');
        const scripts = new Set();
        for (const m of text.matchAll(/m_Script: \{fileID: -?\d+, guid: (\w+)/g)) {
            if (guidToScript.has(m[1])) scripts.add(guidToScript.get(m[1]));
        }
        for (const s of scripts) usage.set(s, (usage.get(s) || 0) + 1);
        const name = path.basename(path.dirname(scenes[i]));
        levels.push({
            name,
            key: levelKey(name),
            scene: slash(path.relative(ripperRoot, scenes[i])),
            scripts,
        });
        if (onProgress) onProgress(i + 1, scenes.length);
    }
    for (const level of levels) {
        level.scripts = [...level.scripts]
            .filter((s) => usage.get(s) <= OWN_SCRIPT_MAX_LEVELS && !/\/Cheat[^/]*\.cs$/.test(s))
            .sort();
    }
    return levels;
}

/** Danh sách level của ripper. Lần đầu quét vài giây, các lần sau lấy từ cache. */
async function ripperLevels(projectRoot, ripperRoot, { refresh = false, onProgress } = {}) {
    if (!isDir(path.join(ripperRoot, LEVEL_SUB))) return [];
    const file = cacheFile(projectRoot);
    const stamp = fs.statSync(path.join(ripperRoot, LEVEL_SUB)).mtimeMs;
    if (!refresh) {
        try {
            const cache = JSON.parse(fs.readFileSync(file, 'utf8'));
            if (cache.version === CACHE_VERSION && cache.root === ripperRoot && cache.stamp === stamp) return cache.levels;
        } catch (e) { /* chưa có cache */ }
    }
    const levels = await buildRipperIndex(ripperRoot, onProgress);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ version: CACHE_VERSION, root: ripperRoot, stamp, levels }));
    return levels;
}

// ---------------------------------------------------------------- asset

function assetFolders(assetRoot) {
    const entries = readDir(assetRoot);
    const folders = entries
        .filter((e) => e.isDirectory() && e.name !== 'RipperCosplaydom')
        .map((e) => ({ name: e.name, key: normalize(e.name), path: path.join(assetRoot, e.name) }));
    const names = new Set(folders.map((f) => f.key));
    const archives = entries
        .filter((e) => e.isFile() && ARCHIVE_RE.test(e.name))
        .map((e) => ({ name: e.name, key: normalize(e.name.replace(ARCHIVE_RE, '')), path: path.join(assetRoot, e.name) }))
        .filter((a) => !names.has(a.key));
    return { folders, archives };
}

function readHead(file, bytes) {
    const fd = fs.openSync(file, 'r');
    try {
        const buf = Buffer.alloc(bytes);
        return buf.toString('latin1', 0, fs.readSync(fd, buf, 0, bytes, 0));
    } finally {
        fs.closeSync(fd);
    }
}

/** Phiên bản Spine của file xuất, '' nếu không phải file spine. */
function spineVersion(file) {
    if (/\.json$/i.test(file)) {
        const m = /"spine"\s*:\s*"(\d+\.\d+[\w.-]*)"/.exec(readHead(file, 1000));
        return m ? m[1] : '';
    }
    const m = /\d\.\d\.\d{1,2}/.exec(readHead(file, 100));
    return m ? m[0] : '?';
}

/** Liệt kê spine, file .spine gốc và các thư mục ảnh trong một thư mục asset. */
function inspectAsset(folder) {
    const result = { path: folder, exists: isDir(folder), spines: [], projects: [], images: [], imageNames: [], imageCount: 0 };
    if (!result.exists) return result;
    const rel = (f) => slash(path.relative(folder, f));
    const files = walk(folder);
    const atlasDirs = new Set(files.filter((f) => /\.atlas(\.txt)?$/i.test(f)).map((f) => path.dirname(f)));
    const perDir = new Map();
    for (const f of files) {
        if (/\.spine$/i.test(f)) result.projects.push(rel(f));
        else if (/\.skel(\.bytes)?$/i.test(f) || (/\.json$/i.test(f) && atlasDirs.has(path.dirname(f)))) {
            const version = spineVersion(f);
            if (version) result.spines.push({ file: rel(f), version });
        } else if (IMAGE_RE.test(f) && !atlasDirs.has(path.dirname(f))) {
            const dir = rel(path.dirname(f)) || '.';
            perDir.set(dir, (perDir.get(dir) || 0) + 1);
            result.imageNames.push(path.basename(f).replace(IMAGE_RE, ''));
            result.imageCount++;
        }
    }
    result.imageNames = [...new Set(result.imageNames)].slice(0, 300);
    result.images = [...perDir].map(([dir, count]) => ({ dir, count })).sort((a, b) => a.dir.localeCompare(b.dir));
    return result;
}

// ---------------------------------------------------------------- project

function git(projectRoot, args) {
    return new Promise((resolve) => {
        execFile('git', args, { cwd: projectRoot, windowsHide: true, timeout: 10000 }, (err, out) => resolve(err ? '' : out));
    });
}

async function projectInfo(projectRoot) {
    const [branchText, current, status] = await Promise.all([
        git(projectRoot, ['branch', '-a', '--format=%(refname:short)']),
        git(projectRoot, ['branch', '--show-current']),
        git(projectRoot, ['status', '--porcelain', '--', 'assets/6.Scenes']),
    ]);
    const branches = [...new Set(branchText.split(/\r?\n/).map((b) => b.trim().replace(/^origin\//, '')).filter(Boolean))];
    const versions = [];
    for (const b of branches) {
        const m = /^Cosplaydom_ver(\d+)_(.+)$/i.exec(b);
        if (m) versions.push({ branch: b, number: Number(m[1]), name: m[2], key: normalize(m[2]) });
    }
    versions.sort((a, b) => b.number - a.number);
    const scenes = readDir(path.join(projectRoot, 'assets', '6.Scenes'))
        .filter((e) => e.isFile() && e.name.endsWith('.scene'))
        .map((e) => e.name.slice(0, -6));
    const dirtyScenes = status.split(/\r?\n/)
        .map((l) => l.slice(3).replace(/"/g, '').trim())
        .filter((l) => l.endsWith('.scene'))
        .map((l) => path.basename(l, '.scene'));
    return { branches, currentBranch: current.trim(), versions, scenes, dirtyScenes, spine: projectSpine(projectRoot) };
}

/** Phiên bản Spine project đang bật trong Project Settings, vd "4.2". */
function projectSpine(projectRoot) {
    try {
        const text = fs.readFileSync(path.join(projectRoot, 'settings', 'v2', 'packages', 'engine.json'), 'utf8');
        const m = /"includeModules"\s*:\s*\[[^\]]*"spine-(\d+\.\d+)"/.exec(text);
        return m ? m[1] : '';
    } catch (e) {
        return '';
    }
}

function branchSlug(name) {
    return String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

/**
 * Số ver + nhánh cho một nhân vật. Đã có nhánh (kể cả tên gần giống) thì dùng lại, chưa có thì lấy số kế tiếp.
 * `number` là số người dùng tự nhập, để trống thì tự tính.
 */
function versionFor(name, versions, number) {
    const best = rank(name, versions).find((v) => v.score > 0 && (!number || v.number === number));
    if (best) return { number: best.number, branch: best.branch, exists: true, from: '' };
    const n = number || (versions.length ? versions[0].number : 0) + 1;
    const slug = branchSlug(name);
    // main thường chậm hơn các nhánh ver, nên ver mới tách từ ver gần nhất.
    const from = versions.length ? versions[0].branch : 'main';
    return { number: n, branch: slug ? `Cosplaydom_ver${n}_${slug}` : '', exists: false, from };
}

module.exports = {
    DEFAULT_ASSET_ROOT, RIPPER_SUB, normalize, score, rank,
    ripperLevels, assetFolders, inspectAsset, projectInfo, versionFor, isDir,
};
