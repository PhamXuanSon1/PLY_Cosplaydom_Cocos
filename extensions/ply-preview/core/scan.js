'use strict';
/*
 * Quét một thư mục tổng, tìm các file playable và gom theo version.
 * Nhận 3 dạng: HTML đơn (*.html), zip có trang HTML (*.zip), thư mục có index.html.
 * Kênh lấy từ tên file/thư mục: AppLovin_X.html, X_AppLovin.html, X_Tiktok/...
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const zip = require('./zip');

const CHANNELS = [
    'UnityPlayworks', 'AppLovin', 'Unity', 'Google', 'Facebook', 'IronSource', 'Mintegral', 'Moloco',
    'TikTok', 'Liftoff', 'Vungle', 'MRAID', 'Chartboost', 'InMobi', 'Snapchat', 'PureHTML', 'Video',
    'OceanEngine', 'Pangle', 'Kuaishou', 'Kwai', 'Tencent', 'BIGO', 'MyTarget',
];
const ALIASES = { fb: 'Facebook', admob: 'Google', mtg: 'Mintegral', ironsrc: 'IronSource' };
const LOOKUP = new Map();
CHANNELS.forEach((c) => LOOKUP.set(c.toLowerCase(), c));
Object.keys(ALIASES).forEach((k) => LOOKUP.set(k, ALIASES[k]));

/** Thứ tự hiện kênh trong một version */
const ORDER = ['AppLovin', 'Unity', 'Google', 'Facebook', 'Mintegral', 'Moloco', 'TikTok', 'IronSource', 'Liftoff',
    'Vungle', 'MRAID', 'Chartboost', 'InMobi', 'Snapchat', 'Pangle', 'OceanEngine', 'Kuaishou', 'Kwai', 'Tencent',
    'BIGO', 'MyTarget', 'UnityPlayworks', 'Video', 'PureHTML'];

/** Kênh mở store bằng chính link trong PlayableSDK (docs/03 §2): thiếu link là lỗi */
const NEEDS_STORE = new Set(['AppLovin', 'Unity', 'MRAID', 'Chartboost', 'InMobi', 'Video']);

const MB = 1000 * 1000;
function limitFor(channel, kind) {
    const lim = { bytes: 5 * MB, maxFiles: 0, note: '' };
    if (channel === 'Facebook') {
        if (kind === 'html') { lim.bytes = 2 * MB; lim.note = 'Meta: HTML đơn nên dưới 2 MB (developer docs)'; }
        lim.maxFiles = 100;
    } else if (channel === 'Google') {
        lim.maxFiles = 512; lim.note = 'Google Ads: zip ≤ 5 MB, ≤ 512 file';
    } else if (channel === 'IronSource') {
        lim.note = 'ironSource Ads direct đã ngừng từ 30/4/2026';
    }
    return lim;
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'library', 'temp', 'local', 'profiles', 'web-mobile',
    'web-desktop', 'settings', 'assets', 'extensions']);
const MAX_DEPTH = 6;
/** Dấu hiệu kỹ thuật của một trang playable (không dùng chữ chung chung như "cocos" để tránh nhận nhầm trang tài liệu) */
const PLAYABLE_MARK = /window\.__zip|__adapter_zip__|PlayableSDK|System\.import|GameCanvas|<canvas/i;

function idOf(rel) {
    // hex: chạy được cả Node 14 (Creator 3.6), base64url thì không
    return crypto.createHash('sha1').update(rel).digest('hex').slice(0, 12);
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

/** Chuẩn hoá tên kênh (không phân biệt hoa thường, nhận alias). Không có thì trả null. */
function normalizeChannel(name) {
    return LOOKUP.get(String(name || '').toLowerCase()) || null;
}

/** Tách kênh và tên version từ tên file (không đuôi). Ưu tiên token đầu và cuối (quy ước đặt tên), rồi mới tới giữa. */
function splitName(base) {
    const tokens = base.split(/[_\-.\s]+/).filter(Boolean);
    const order = tokens.length ? [0, tokens.length - 1].concat(tokens.map((_, i) => i).slice(1, -1)) : [];
    for (const i of order) {
        const t = tokens[i];
        const ch = LOOKUP.get(t.toLowerCase());
        if (!ch) continue;
        const re = new RegExp('(^|[_\\-.\\s])' + escapeRe(t) + '(?=$|[_\\-.\\s])', 'i');
        const version = base.replace(re, '').replace(/^[_\-.\s]+|[_\-.\s]+$/g, '');
        return { channel: ch, version: version || base };
    }
    return { channel: null, version: base };
}

function readHeadTail(abs, size) {
    const fd = fs.openSync(abs, 'r');
    try {
        const head = Buffer.alloc(Math.min(size, 128 * 1024));
        fs.readSync(fd, head, 0, head.length, 0);
        let tail = Buffer.alloc(0);
        if (size > head.length) {
            tail = Buffer.alloc(Math.min(size - head.length, 64 * 1024));
            fs.readSync(fd, tail, 0, tail.length, size - tail.length);
        }
        return head.toString('latin1') + tail.toString('latin1');
    } finally {
        fs.closeSync(fd);
    }
}

const htmlCache = new Map(); // abs -> { mtimeMs, size, ok }
function looksLikePlayable(abs, st) {
    const hit = htmlCache.get(abs);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.ok;
    let ok = false;
    try { ok = PLAYABLE_MARK.test(readHeadTail(abs, st.size)); } catch (e) { ok = false; }
    htmlCache.set(abs, { mtimeMs: st.mtimeMs, size: st.size, ok });
    return ok;
}

/** Thư mục có index.html chỉ tính là playable khi tên có kênh hoặc index.html là trang game */
function isPlayableDir(dir) {
    if (splitName(path.basename(dir)).channel) return true;
    try {
        const p = path.join(dir, 'index.html');
        return PLAYABLE_MARK.test(readHeadTail(p, fs.statSync(p).size));
    } catch (e) {
        return false;
    }
}

const dirCache = new Map(); // dir -> { sig, stats }
/** Tổng dung lượng thư mục và ước lượng dung lượng khi nén zip (network nhận thư mục dạng zip) */
function dirStats(dir) {
    const files = [];
    let mtime = 0;
    const stack = [dir];
    while (stack.length && files.length < 5000) {
        const d = stack.pop();
        let ents;
        try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { continue; }
        for (const e of ents) {
            const p = path.join(d, e.name);
            if (e.isDirectory()) stack.push(p);
            else if (e.isFile()) {
                try { const st = fs.statSync(p); files.push({ p, size: st.size, mtime: st.mtimeMs }); if (st.mtimeMs > mtime) mtime = st.mtimeMs; } catch (er) { /* bỏ qua */ }
            }
        }
    }
    const size = files.reduce((n, f) => n + f.size, 0);
    const sig = files.length + ':' + size + ':' + mtime;
    const hit = dirCache.get(dir);
    if (hit && hit.sig === sig) return hit.stats;
    let zipSize = 22;
    // Thư mục quá lớn thì không ước lượng nén (tránh treo editor), dùng kích thước thô
    if (size > 60 * MB || files.length > 3000) {
        const stats0 = { size, files: files.length, mtime, zipSize: size };
        dirCache.set(dir, { sig, stats: stats0 });
        return stats0;
    }
    for (const f of files) {
        const nameLen = Buffer.byteLength(path.relative(dir, f.p));
        let comp = f.size;
        try { comp = Math.min(f.size, zlib.deflateRawSync(fs.readFileSync(f.p), { level: 6 }).length); } catch (e) { /* giữ kích thước thô */ }
        zipSize += comp + 30 + 46 + 2 * nameLen;
    }
    const stats = { size, files: files.length, mtime, zipSize };
    dirCache.set(dir, { sig, stats });
    return stats;
}

/** Trang HTML của một zip: index.html nông nhất, không có thì file HTML nông nhất (zip Mintegral chỉ chứa <Name>.html) */
function zipEntryOf(cd) {
    let entry = null;
    for (const name of cd.entries.keys()) {
        if (!/(^|\/)index\.html?$/i.test(name) || name.split('/').length > 3) continue;
        if (entry === null || name.length < entry.length) entry = name;
    }
    if (entry === null) {
        const htmls = Array.from(cd.entries.keys()).filter((n) => /\.html?$/i.test(n) && n.split('/').length <= 2);
        htmls.sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length);
        entry = htmls[0] || null;
    }
    const prefix = entry && entry.includes('/') ? entry.slice(0, entry.lastIndexOf('/') + 1) : '';
    return { entry, prefix, configJson: entry !== null && cd.entries.has(prefix + 'config.json') };
}

function scanRoot(root) {
    const t0 = Date.now();
    const items = [];
    const warnings = [];
    const toRel = (abs) => path.relative(root, abs).split(path.sep).join('/') || '.';

    function add(abs, kind, extra) {
        const rel = toRel(abs);
        const base = kind === 'dir' ? path.basename(abs) : path.basename(abs).replace(/\.(html?|zip)$/i, '');
        let { channel, version } = splitName(base);
        if (!channel && kind === 'zip' && extra.configJson) channel = 'TikTok';
        const lim = limitFor(channel, kind);
        const dirRel = rel === '.' ? '' : path.posix.dirname(rel);
        items.push(Object.assign({
            id: idOf(rel), rel, file: path.basename(abs), kind, channel, version,
            dir: dirRel === '.' ? '' : dirRel,
            limit: lim.bytes, maxFiles: lim.maxFiles, limitNote: lim.note,
            needsStore: channel ? NEEDS_STORE.has(channel) : false,
        }, extra));
    }

    function addDir(dir) {
        const s = dirStats(dir);
        add(dir, 'dir', { size: s.zipSize, rawSize: s.size, fileCount: s.files, mtime: s.mtime, entry: 'index.html' });
    }

    function addZip(abs, st) {
        let cd;
        try { cd = zip.readCentral(abs); } catch (er) { warnings.push(toRel(abs) + ': ' + er.message); return; }
        const z = zipEntryOf(cd);
        if (z.entry === null) { warnings.push(toRel(abs) + ': zip không có trang HTML, bỏ qua'); return; }
        add(abs, 'zip', { size: st.size, fileCount: cd.entries.size, mtime: st.mtimeMs, prefix: z.prefix, entry: z.entry, configJson: z.configJson });
    }

    const seen = new Set();
    function walk(dir, depth) {
        let real;
        try { real = fs.realpathSync(dir); } catch (e) { return; }
        if (seen.has(real)) return;
        seen.add(real);
        let ents;
        try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { warnings.push('Không đọc được ' + toRel(dir)); return; }
        if (ents.some((e) => e.isFile() && e.name.toLowerCase() === 'index.html') && isPlayableDir(dir)) {
            addDir(dir);
            return;
        }
        for (const e of ents) {
            const abs = path.join(dir, e.name);
            const low = e.name.toLowerCase();
            let isDir = e.isDirectory();
            if (e.isSymbolicLink()) { try { isDir = fs.statSync(abs).isDirectory(); } catch (er) { continue; } }
            if (isDir) {
                if (depth < MAX_DEPTH && !SKIP_DIRS.has(low) && !low.startsWith('.')) walk(abs, depth + 1);
                continue;
            }
            const isHtml = low.endsWith('.html') || low.endsWith('.htm');
            const isZip = low.endsWith('.zip');
            if (!isHtml && !isZip) continue;
            let st;
            try { st = fs.statSync(abs); } catch (er) { continue; }
            if (!st.isFile()) continue;
            if (isHtml) {
                if (looksLikePlayable(abs, st)) add(abs, 'html', { size: st.size, fileCount: 1, mtime: st.mtimeMs });
            } else {
                addZip(abs, st);
            }
        }
    }

    if (fs.existsSync(root)) walk(root, 0);
    return finish(items, warnings, t0);
}

/** Gom item thành version (theo thư mục + tên version), sắp xếp, đếm file vượt giới hạn */
function finish(items, warnings, t0) {
    const groups = new Map();
    for (const it of items) {
        const key = (it.dir ? it.dir + '/' : '') + it.version.toLowerCase();
        let g = groups.get(key);
        if (!g) {
            g = { key, name: it.version, dir: it.dir, items: [], mtime: 0 };
            groups.set(key, g);
        }
        g.items.push(it);
        if (it.mtime > g.mtime) g.mtime = it.mtime;
    }
    const rank = (c) => { const i = ORDER.indexOf(c); return i < 0 ? 99 : i; };
    const list = Array.from(groups.values());
    for (const g of list) {
        g.items.sort((a, b) => rank(a.channel) - rank(b.channel) || a.file.localeCompare(b.file));
        g.over = g.items.filter((i) => i.size > i.limit || (i.maxFiles && i.fileCount > i.maxFiles)).length;
    }
    list.sort((a, b) => (a.dir + '/' + a.name).localeCompare(b.dir + '/' + b.name, undefined, { numeric: true, sensitivity: 'base' }));
    return { items, groups: list, warnings, scanMs: Date.now() - t0 };
}

// ---------------------------------------------------------------- bản bất đồng bộ (server dùng bản này)
// Cùng kết quả với scanRoot nhưng không chặn tiến trình: trong Cocos Creator, tool chạy chung tiến trình với editor,
// quét đồng bộ một thư mục lớn hoặc ổ mạng chậm sẽ làm editor khựng. Đọc đĩa qua fs.promises, nén ước lượng qua zlib bất đồng bộ.
const fsp = fs.promises;
const deflateRawAsync = require('util').promisify(zlib.deflateRaw);
function limiter(n) {
    let active = 0;
    const q = [];
    const next = () => {
        if (active >= n || !q.length) return;
        active++;
        const job = q.shift();
        job.fn().then(job.ok, job.no).finally(() => { active--; next(); });
    };
    return (fn) => new Promise((ok, no) => { q.push({ fn, ok, no }); next(); });
}
const lim = limiter(16);

async function readHeadTailAsync(abs, size) {
    const fh = await fsp.open(abs, 'r');
    try {
        const head = Buffer.alloc(Math.min(size, 128 * 1024));
        await fh.read(head, 0, head.length, 0);
        let tail = Buffer.alloc(0);
        if (size > head.length) {
            tail = Buffer.alloc(Math.min(size - head.length, 64 * 1024));
            await fh.read(tail, 0, tail.length, size - tail.length);
        }
        return head.toString('latin1') + tail.toString('latin1');
    } finally {
        await fh.close();
    }
}
async function looksLikePlayableAsync(abs, st) {
    const hit = htmlCache.get(abs);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit.ok;
    let ok = false;
    try { ok = PLAYABLE_MARK.test(await lim(() => readHeadTailAsync(abs, st.size))); } catch (e) { ok = false; }
    htmlCache.set(abs, { mtimeMs: st.mtimeMs, size: st.size, ok });
    return ok;
}
async function isPlayableDirAsync(dir) {
    if (splitName(path.basename(dir)).channel) return true;
    try {
        const p = path.join(dir, 'index.html');
        const st = await fsp.stat(p);
        return PLAYABLE_MARK.test(await lim(() => readHeadTailAsync(p, st.size)));
    } catch (e) {
        return false;
    }
}
async function dirStatsAsync(dir) {
    const files = [];
    let mtime = 0;
    const stack = [dir];
    while (stack.length && files.length < 5000) {
        const d = stack.pop();
        let ents;
        try { ents = await lim(() => fsp.readdir(d, { withFileTypes: true })); } catch (e) { continue; }
        await Promise.all(ents.map(async (e) => {
            const p = path.join(d, e.name);
            if (e.isDirectory()) stack.push(p);
            else if (e.isFile()) {
                try { const st = await lim(() => fsp.stat(p)); files.push({ p, size: st.size, mtime: st.mtimeMs }); if (st.mtimeMs > mtime) mtime = st.mtimeMs; } catch (er) { /* bỏ qua */ }
            }
        }));
    }
    const size = files.reduce((n, f) => n + f.size, 0);
    const sig = files.length + ':' + size + ':' + mtime;
    const hit = dirCache.get(dir);
    if (hit && hit.sig === sig) return hit.stats;
    if (size > 60 * MB || files.length > 3000) {
        const stats0 = { size, files: files.length, mtime, zipSize: size };
        dirCache.set(dir, { sig, stats: stats0 });
        return stats0;
    }
    let zipSize = 22;
    await Promise.all(files.map((f) => lim(async () => {
        const nameLen = Buffer.byteLength(path.relative(dir, f.p));
        let comp = f.size;
        try { comp = Math.min(f.size, (await deflateRawAsync(await fsp.readFile(f.p), { level: 6 })).length); } catch (e) { /* giữ kích thước thô */ }
        zipSize += comp + 30 + 46 + 2 * nameLen;
    })));
    const stats = { size, files: files.length, mtime, zipSize };
    dirCache.set(dir, { sig, stats });
    return stats;
}
const zipCache = new Map(); // abs -> { mtimeMs, size, entries }
async function readZipAsync(abs, st) {
    const hit = zipCache.get(abs);
    if (hit && hit.mtimeMs === st.mtimeMs && hit.size === st.size) return hit;
    const cd = await lim(() => zip.readCentralAsync(abs));
    zipCache.set(abs, cd);
    return cd;
}

async function scanRootAsync(root) {
    const t0 = Date.now();
    const items = [];
    const warnings = [];
    const toRel = (abs) => path.relative(root, abs).split(path.sep).join('/') || '.';
    function add(abs, kind, extra) {
        const rel = toRel(abs);
        const base = kind === 'dir' ? path.basename(abs) : path.basename(abs).replace(/\.(html?|zip)$/i, '');
        let { channel, version } = splitName(base);
        if (!channel && kind === 'zip' && extra.configJson) channel = 'TikTok';
        const l = limitFor(channel, kind);
        const dirRel = rel === '.' ? '' : path.posix.dirname(rel);
        items.push(Object.assign({
            id: idOf(rel), rel, file: path.basename(abs), kind, channel, version,
            dir: dirRel === '.' ? '' : dirRel,
            limit: l.bytes, maxFiles: l.maxFiles, limitNote: l.note,
            needsStore: channel ? NEEDS_STORE.has(channel) : false,
        }, extra));
    }
    const seen = new Set();
    async function walk(dir, depth) {
        let real;
        try { real = await fsp.realpath(dir); } catch (e) { return; }
        if (seen.has(real)) return;
        seen.add(real);
        let ents;
        try { ents = await lim(() => fsp.readdir(dir, { withFileTypes: true })); } catch (e) { warnings.push('Không đọc được ' + toRel(dir)); return; }
        if (ents.some((e) => e.isFile() && e.name.toLowerCase() === 'index.html') && await isPlayableDirAsync(dir)) {
            const st = await dirStatsAsync(dir);
            add(dir, 'dir', { size: st.zipSize, rawSize: st.size, fileCount: st.files, mtime: st.mtime, entry: 'index.html' });
            return;
        }
        await Promise.all(ents.map(async (e) => {
            const abs = path.join(dir, e.name);
            const low = e.name.toLowerCase();
            let isDir = e.isDirectory();
            if (e.isSymbolicLink()) { try { isDir = (await fsp.stat(abs)).isDirectory(); } catch (er) { return; } }
            if (isDir) {
                if (depth < MAX_DEPTH && !SKIP_DIRS.has(low) && !low.startsWith('.')) await walk(abs, depth + 1);
                return;
            }
            const isHtml = low.endsWith('.html') || low.endsWith('.htm');
            const isZip = low.endsWith('.zip');
            if (!isHtml && !isZip) return;
            let st;
            try { st = await lim(() => fsp.stat(abs)); } catch (er) { return; }
            if (!st.isFile()) return;
            if (isHtml) {
                if (await looksLikePlayableAsync(abs, st)) add(abs, 'html', { size: st.size, fileCount: 1, mtime: st.mtimeMs });
                return;
            }
            let cd;
            try { cd = await readZipAsync(abs, st); } catch (er) { warnings.push(toRel(abs) + ': ' + er.message); return; }
            const z = zipEntryOf(cd);
            if (z.entry === null) { warnings.push(toRel(abs) + ': zip không có trang HTML, bỏ qua'); return; }
            add(abs, 'zip', { size: st.size, fileCount: cd.entries.size, mtime: st.mtimeMs, prefix: z.prefix, entry: z.entry, configJson: z.configJson });
        }));
    }
    let exists = false;
    try { exists = (await fsp.stat(root)).isDirectory(); } catch (e) { exists = false; }
    if (exists) await walk(root, 0);
    // Đọc song song nên thứ tự tìm thấy không cố định: sắp theo đường dẫn để kết quả giống hệt bản đồng bộ
    items.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
    warnings.sort();
    return finish(items, warnings, t0);
}

module.exports = { scanRootAsync, scanRoot, splitName, normalizeChannel, CHANNELS, NEEDS_STORE, SKIP_DIRS, looksLikePlayable, zipEntryOf, idOf, limitFor, ORDER };
