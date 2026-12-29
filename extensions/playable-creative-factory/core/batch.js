'use strict';
/*
 * Build hàng loạt: build Cocos MỘT lần (Build panel → Web Mobile + playable-ads-builder như thường), rồi nhân bản
 * đã đóng gói ra N creative bằng cách chèn JSON của từng creative vào HTML:
 *   <head><script id="pcf-creative">window.__PCF_CREATIVE__={...};</script>…
 * CreativeLoader (runtime ≥ v2) đọc biến này ở mọi bản, kể cả release, nên không phải build lại cho từng creative.
 *
 * Bản gốc:  build/playable/<Name>/<Kênh>_<Name>.html | .zip   (output mặc định của playable-ads-builder)
 * Kết quả:  build/creatives/<Name>/<Đợt>/<Kênh>/<Kênh>_<Name>_<id>.html | .zip   + pcf-batch.json (danh sách, dung lượng)
 * Mặc định chỉ build bản đã duyệt mà chưa build hoặc đã sửa sau lần build (core/builds.js). Mỗi đợt một thư mục; build thêm
 * vào đợt đã có thì chỉ thay file của creative được chọn, file khác giữ nguyên.
 * Zip (Facebook, Google, Mintegral, TikTok…): vá mọi file .html có <head> trong zip, entry khác chép nguyên.
 * Không phụ thuộc editor: dùng được từ main.js và cli.js.
 */
const fs = require('fs');
const path = require('path');
const store = require('./store');
const builds = require('./builds');
const zip = require('./zip');
const assetsets = require('./assetsets');
const groupbuild = require('./groupbuild');

/** Giới hạn dung lượng từng mạng: lấy của Ply Preview (cùng bộ extension) nếu có, không thì 5 MB (Facebook HTML 2 MB). */
let plyLimit = null;
try { plyLimit = require('../../ply-preview/core/scan').limitFor; } catch (e) { /* không có ply-preview */ }
function limitFor(channel, ext) {
    if (plyLimit) { try { const l = plyLimit(channel, ext === 'zip' ? 'zip' : 'html'); if (l && l.bytes) return { bytes: l.bytes, note: l.note || '' }; } catch (e) { /* bỏ qua */ } }
    return { bytes: channel === 'Facebook' && ext !== 'zip' ? 2e6 : 5e6, note: '' };
}
/** Đuôi file mạng sẽ ra (playable-ads-builder): mạng zip. */
const ZIP_CHANNELS = new Set(['Facebook', 'Google', 'Mintegral', 'TikTok', 'Pangle', 'Snapchat', 'Kwai', 'Kuaishou', 'OceanEngine', 'Tencent', 'BIGO', 'MyTarget']);
const SAFE = 0.97; // nhóm phải dưới 97% giới hạn (ước tính có sai số)

const MIN_RUNTIME = 2;            // CreativeLoader v1 chỉ đọc __PCF_CREATIVE__ ở preview / debug
const FILE_RE = /^([A-Za-z0-9]+)_(.+)\.(html|zip)$/;
const MANIFEST = 'pcf-batch.json';
const TAG_RE = /<script id="pcf-creative">[\s\S]*?<\/script>/g;
/** Khoá chỉ dùng cho tool / người duyệt: không đưa vào playable (prompt, ghi chú nội bộ). */
const STRIP_SCENE = ['scene', 'branch', 'build', 'name']; // khoá chỉ để tool biết build scene nào
const STRIP_KEYS = store.TOOL_KEYS;
const LINE_SEP = new RegExp('[' + String.fromCharCode(0x2028, 0x2029) + ']', 'g'); // U+2028/2029 hợp lệ trong JSON, không hợp lệ trong <script>

const yieldLoop = () => new Promise((r) => setImmediate(r));
function stat(f) { try { return fs.statSync(f); } catch (e) { return null; } }
function mb(n) { return (n / 1048576).toFixed(2) + ' MB'; }
function rel(project, p) { const r = path.relative(project, p); return r && !r.startsWith('..') && !path.isAbsolute(r) ? r.split(path.sep).join('/') : p; }

/** File playable trong một thư mục: [{channel, file, base, ext, size, mtime}]. */
function scanDir(dir) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return []; }
    const out = [];
    for (const name of names) {
        const m = FILE_RE.exec(name);
        if (!m) continue;
        const file = path.join(dir, name);
        const st = stat(file);
        if (!st || !st.isFile()) continue;
        out.push({ channel: m[1], file, name, base: name.slice(0, -(m[3].length + 1)), ext: m[3], size: st.size, mtime: st.mtimeMs });
    }
    return out.sort((a, b) => a.channel.localeCompare(b.channel));
}

/** Thư mục có thể làm bản gốc: build/playable/* và Output Path trong cấu hình builder, mới nhất trước. */
function candidates(project) {
    const dirs = new Set();
    const root = path.join(project, 'build', 'playable');
    try { for (const d of fs.readdirSync(root)) dirs.add(path.join(root, d)); } catch (e) { /* chưa build */ }
    const cfg = store.readJson(path.join(project, 'settings', 'v2', 'packages', 'playable-ads-builder.json'), {});
    if (cfg && typeof cfg.outputPath === 'string' && cfg.outputPath.trim()) dirs.add(path.resolve(project, cfg.outputPath.trim()));
    const out = [];
    for (const dir of dirs) {
        const files = scanDir(dir);
        if (!files.length) continue;
        out.push({ dir, files: files.length, builtAt: Math.max(...files.map((f) => f.mtime)) });
    }
    return out.sort((a, b) => b.builtAt - a.builtAt);
}

function defaultOut(project, from, round) {
    return path.join(project, 'build', 'creatives', path.basename(from || 'playable'), round || '');
}

/** File sửa muộn nhất trong assets/ (trừ active.json: build hàng loạt ghi đè nó bằng JSON tiêm). */
function newestAsset(project) {
    const root = path.join(project, 'assets');
    const skip = path.join(root, '9.Levels', 'creatives', 'active.json').toLowerCase();
    let best = { mtime: 0, file: '' };
    for (const r of store.listFiles(root)) {
        const f = path.join(root, r);
        if (f.toLowerCase() === skip || f.toLowerCase() === skip + '.meta') continue;
        const st = stat(f);
        if (st && st.mtimeMs > best.mtime) best = { mtime: st.mtimeMs, file: f };
    }
    return best;
}

/**
 * Bundle script của bản web-mobile có code đọc __PCF_CREATIVE__ không? Ở bản release, khối `if (DEBUG || PREVIEW)`
 * của runtime v1 bị loại khi build nên chuỗi này biến mất; runtime v2 thì luôn còn.
 * @returns {'yes'|'no'|'unknown'}
 */
function bundleHasLoader(project, builtAt) {
    const f = path.join(project, 'build', 'web-mobile', 'assets', 'main', 'index.js');
    const st = stat(f);
    // chỉ tin khi web-mobile là của chính lần build này (builder đóng gói ngay sau khi Cocos build xong)
    if (!st || st.mtimeMs > builtAt + 60e3 || builtAt - st.mtimeMs > 30 * 60e3) return 'unknown';
    try { return fs.readFileSync(f, 'utf8').includes('__PCF_CREATIVE__') ? 'yes' : 'no'; } catch (e) { return 'unknown'; }
}

/** id đã duyệt (còn file JSON). */
function approvedIds(project) {
    const b = store.readBoard(project);
    return store.creativeIds(project).filter((id) => !(b.items[id] || {}).hidden && store.statusById(project, id, b.items[id]) === 'approved');
}

/**
 * Dung lượng: bản build có sẵn (từng mạng, so giới hạn) và kế hoạch nhóm (mỗi nhóm một bản build với kho = asset nhóm cần).
 * @returns {{channels:{channel,ext,size,limit,note}[], over:[], groups:{ids,assets,est:{},max,over:[]}[], exact, groupsHint, khoAssets}}
 */
function sizePlan(project, ids, files, channels, mode) {
    const extOf = (ch) => { const f = files.find((x) => x.channel === ch); return f ? f.ext : (ZIP_CHANNELS.has(ch) ? 'zip' : 'html'); };
    const chans = channels.map((ch) => { const f = files.find((x) => x.channel === ch); const l = limitFor(ch, extOf(ch)); return { channel: ch, ext: extOf(ch), size: f ? f.size : 0, limit: l.bytes, note: l.note }; });
    const over = chans.filter((c) => c.size && c.size > c.limit);
    const res = { channels: chans, over, groups: [], exact: false, groupsHint: 0, khoAssets: 0 };
    if (!ids.length) return res;
    const a = assetsets.analyze(project, ids);
    if (!a) return res;
    res.khoAssets = a.kho.entries.length;
    const model = assetsets.sizeModel(project, a.kho, files.filter((f) => channels.includes(f.channel)).length ? files.filter((f) => channels.includes(f.channel)) : chans.map((c) => ({ channel: c.channel, size: 0 })));
    res.exact = model.exact;
    const lim = {}; for (const c of chans) lim[c.channel] = c.limit;
    const estOf = (refs) => { const e = model.estimate(refs); const out = {}; for (const c of chans) out[c.channel] = e[c.channel] != null ? e[c.channel] : e['*'] || 0; return out; };
    const fits = (refs) => { const e = estOf(refs); return chans.every((c) => !e[c.channel] || e[c.channel] <= lim[c.channel] * SAFE); };
    const groups = mode === 'groups' ? assetsets.plan(ids, a.sets, model, fits) : [{ ids: ids.slice(), refs: new Set([].concat(...ids.map((id) => [...a.sets[id]]))) }];
    res.groups = groups.map((g) => {
        const est = estOf(g.refs);
        const max = Math.max(0, ...Object.values(est));
        return { ids: g.ids, assets: g.refs.size, refs: [...g.refs], est, max, over: chans.filter((c) => est[c.channel] > c.limit).map((c) => c.channel) };
    });
    if (mode === 'single') res.groupsHint = res.groups[0] ? res.groups[0].max : 0;
    return res;
}

const DEFAULT_PATTERN = '{kenh}_{ten}_{nhan}';

/**
 * Tên file của một creative trong một mạng theo mẫu. Biến: {kenh} mạng, {ten} Name ở Build panel, {nhan} "Tên khi build"
 * (trống thì = id), {id}, {game}. Kết quả chỉ gồm A-Z a-z 0-9 _ - . (không có đuôi).
 */
function fileBase(pattern, v) {
    const p = String(pattern || '').trim() || DEFAULT_PATTERN;
    const out = p.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? String(v[k]) : m));
    return store.safeFile(out) || store.safeFile(v.kenh + '_' + v.id);
}

/**
 * Tên file cho mọi creative × một mạng (tên trùng nhau thì thêm _<id>). src: {channel, base, ext}
 * old: pcf-batch.json đang có trong thư mục kết quả: không lấy tên file của creative khác đã nằm ở đó.
 */
function fileNames(project, src, ids, pattern, board, game, old) {
    const ten = src.base.startsWith(src.channel + '_') ? src.base.slice(src.channel.length + 1) : src.base;
    const raw = ids.map((id) => fileBase(pattern, { kenh: src.channel, ten, id, nhan: ((board.items[id] || {}).label) || id, game }));
    const count = {};
    for (const f of (old && old.channels && old.channels[src.channel] && old.channels[src.channel].files) || []) {
        if (!ids.includes(f.id)) { const b = path.basename(f.file).replace(/\.(html|zip)$/i, '').toLowerCase(); count[b] = (count[b] || 0) + 1; }
    }
    for (const r of raw) count[r.toLowerCase()] = (count[r.toLowerCase()] || 0) + 1;
    const res = {};
    ids.forEach((id, i) => { res[id] = (count[raw[i].toLowerCase()] > 1 && !raw[i].includes(id) ? raw[i] + '_' + id : raw[i]) + '.' + src.ext; });
    return res;
}

const SCENE_PATTERN = '{kenh}_{nhan}'; // Tên khi build của ver đã là tên đầy đủ (Cosplaydom_ver45_poppy_NoIntro)

/** Build theo scene: project chưa data hoá (không có CreativeLoader) hoặc mọi creative được chọn đều chạy theo scene. */
function useScene(project, o) {
    const ids = o.ids && o.ids.length ? o.ids : approvedIds(project);
    const list = ids.map((id) => store.readCreative(project, id)).filter(Boolean);
    return !store.runtimeStatus(project).version || (list.length > 0 && list.every((c) => c.scene));
}

/**
 * Danh sách để chọn build và các bản sẽ build. o như check(): ids = đúng các bản này; không có = bản cần build; all = mọi bản đã duyệt.
 * @returns {{rows:object[], wanted:string[], approved:string[], picked:boolean, mixed:Map<string,string[]>, error:string}} error: sổ build hỏng
 */
function choose(project, o, board) {
    const contract = store.readContract(project);
    let built = {}, error = '';
    try { built = builds.latest(project); } catch (e) { error = e.message; }
    const approved = approvedIds(project);
    const picked = Array.isArray(o.ids);
    const listed = store.creativeIds(project).filter((id) => approved.includes(id) || (picked && o.ids.includes(id)) || (o.show || []).includes(id)).sort();
    const rows = listed.map((id) => {
        const s = store.summary(project, id, board, contract, built);
        return { id, name: s.name, status: s.status, round: s.round, label: s.label, build: s.build, need: store.needsBuild(s), late: s.late, no: s.votes.filter((v) => v.status === 'rejected').map((v) => v.by) };
    });
    const wanted = picked ? o.ids : o.all ? approved : rows.filter((r) => r.need).map((r) => r.id);
    return { rows, wanted, approved, picked, mixed: new Map(rows.filter((r) => r.status === 'mixed').map((r) => [r.id, r.no])), error };
}
function mixedReason(no) { return 'còn ' + no.join(', ') + ' loại: sửa theo góp ý, hoặc bấm Duyệt trên board để quyết'; }
function noneMsg(c) { return c.picked ? 'Chưa tích creative nào.' : c.approved.length ? 'Mọi bản đã duyệt đều đã build rồi. Tích bản muốn build lại.' : 'Chưa có creative nào được duyệt: Duyệt các bản muốn xuất trước.'; }

/** Script của game có đọc window.__PCF_CREATIVE__ (intro, storeFromMap) không: thiếu thì mọi ver của một scene ra giống nhau. */
function readsVariant(project) {
    const root = path.join(project, 'assets');
    return store.listFiles(root).some((f) => {
        if (!/\.ts$/.test(f)) return false;
        try { return fs.readFileSync(path.join(root, f), 'utf8').includes('__PCF_CREATIVE__'); } catch (e) { return false; }
    });
}

/**
 * Ghi chú build theo scene (thư mục nào của creative nào, file + dung lượng + giờ build từng mạng): .pcf/builds.json,
 * không để trong thư mục kết quả để gửi đi chỉ có file của các mạng. Khoá = đường dẫn thư mục.
 */
function buildsFile(project) { return path.join(project, '.pcf', 'builds.json'); }
function buildKey(project, dir) { return rel(project, path.resolve(dir)).toLowerCase(); }
/** Ghi chú của một thư mục (null nếu không có). Bản tool cũ để pcf-batch.json ngay trong thư mục: vẫn đọc được. */
function readBuild(project, dir) {
    return (store.readJson(buildsFile(project), null) || {})[buildKey(project, dir)] || store.readJson(path.join(dir, MANIFEST), null);
}
function writeBuild(project, dir, rec) {
    const all = store.readJson(buildsFile(project), null) || {};
    all[buildKey(project, dir)] = rec;
    fs.mkdirSync(path.dirname(buildsFile(project)), { recursive: true });
    fs.writeFileSync(buildsFile(project), JSON.stringify(all, null, 2) + '\n');
    fs.rmSync(path.join(dir, MANIFEST), { force: true });
}

/** Thư mục của từng creative trong out: "Tên khi build" (trống = id). Trùng tên với creative khác hoặc thư mục lạ thì thêm _<id>. */
function folderNames(project, ids, board, out) {
    const res = {}, raw = {}, count = {};
    for (const id of ids) { raw[id] = store.safeFile((board.items[id] || {}).label) || id; const k = raw[id].toLowerCase(); count[k] = (count[k] || 0) + 1; }
    for (const id of ids) {
        const dir = path.join(out, raw[id]);
        let mine = true;
        if (fs.existsSync(dir)) {
            const m = readBuild(project, dir);
            let plain = false; // không có ghi chú: rỗng hoặc chỉ có file playable thì vẫn dùng lại
            try { plain = fs.readdirSync(dir).every((n) => FILE_RE.test(n)); } catch (e) { /* là file */ }
            mine = m ? m.id === id : plain;
        }
        res[id] = raw[id] !== id && (count[raw[id].toLowerCase()] > 1 || !mine) ? raw[id] + '_' + id : raw[id];
    }
    return res;
}

/** Kiểm trước khi build theo scene. Trả về cùng dạng với check(), thêm scenes: [{scene, uuid, ids}] (mỗi scene một lần build). */
function checkScene(project, o) {
    const errors = [], warnings = [], ids = [], skipped = [], scenes = [];
    const board = store.readBoard(project);
    const sel = choose(project, o, board), { wanted, mixed } = sel;
    if (sel.error) errors.push({ code: 'ledger', msg: sel.error });
    for (const id of wanted) {
        if (mixed.has(id)) { skipped.push({ id, reason: mixedReason(mixed.get(id)) }); continue; }
        const c = store.readCreative(project, id), s = store.sceneOf(project, c);
        if (!c) { skipped.push({ id, reason: 'Không đọc được JSON' }); continue; }
        if (!s) { skipped.push({ id, reason: c.build ? 'Đã có file build sẵn: ' + c.build : 'Không khai scene' }); continue; }
        const v = store.validateOne(project, id);
        if (!s.ok || v.errors.length) { skipped.push({ id, reason: s.error || v.errors[0] }); continue; }
        ids.push(id);
        const g = scenes.find((x) => x.uuid === s.uuid);
        if (g) g.ids.push(id); else scenes.push({ scene: c.scene, uuid: s.uuid, ids: [id] });
    }
    if (!wanted.length) errors.push({ code: 'noids', msg: noneMsg(sel) });
    else if (!ids.length) errors.push({ code: 'noids', msg: 'Không có creative nào build được (xem lý do ở danh sách bỏ qua).' });
    const variants = ids.map((id) => store.readCreative(project, id)).filter((c) => typeof c.intro === 'boolean' || c.storeFromMap != null);
    if (variants.length && !readsVariant(project)) errors.push({ code: 'variant', msg: 'Script của game không đọc window.__PCF_CREATIVE__ (GameManager.onLoad): bản Có intro / Không intro sẽ ra giống nhau.' });
    const cfg = groupbuild.buildOptions(project);
    if (!cfg.ok) errors.push({ code: 'config', msg: cfg.error });
    else if (!cfg.store.apple || !cfg.store.google) warnings.push('Store link ' + [!cfg.store.apple && 'iOS', !cfg.store.google && 'Android'].filter(Boolean).join(' và ') + ' đang trống ở Build panel.');
    if (!o.cocosPath || !fs.existsSync(o.cocosPath)) errors.push({ code: 'cocos', msg: 'Không tìm thấy Cocos Creator để build (chạy từ editor để tool biết đường dẫn).' });
    const channels = cfg.ok ? cfg.channels.slice().sort() : [];
    const extOf = (ch) => (ZIP_CHANNELS.has(ch) ? 'zip' : 'html');
    const size = { channels: channels.map((ch) => { const l = limitFor(ch, extOf(ch)); return { channel: ch, ext: extOf(ch), size: 0, limit: l.bytes, note: l.note }; }), over: [], groups: [], exact: false, groupsHint: 0, khoAssets: 0 };
    const labels = {};
    for (const id of ids) labels[id] = (board.items[id] || {}).label || '';
    // các mạng của một creative nằm chung thư mục: tên file luôn phải có tên mạng
    const given = String(o.pattern || '').trim() || SCENE_PATTERN;
    const pattern = given.includes('{kenh}') ? given : '{kenh}_' + given;
    const names = channels.length ? fileNames(project, { channel: channels[0], base: channels[0] + '_' + cfg.name, ext: extOf(channels[0]) }, ids, pattern, board, store.gameName(project)) : {};
    const out = o.out ? path.resolve(project, o.out) : path.join(project, 'build', 'creatives', store.safeFile(cfg.name) || 'scene');
    const folders = folderNames(project, ids, board, out);
    return {
        ok: !errors.length, project, game: store.gameName(project), from: '', folders, candidates: [], builtAt: 0, files: [], channels,
        ids, rows: sel.rows, round: '', rounds: [], existing: null, skipped, errors, warnings, out, total: ids.length * channels.length, runtime: store.runtimeStatus(project),
        pattern, labels, names, namesChannel: channels[0] || '', mode: 'scene', scenes, size,
        config: cfg.ok ? { name: cfg.name, channels: cfg.channels, store: cfg.store } : null,
    };
}

/**
 * Kiểm trước khi build hàng loạt.
 * @param {{from?:string, ids?:string[], all?:boolean, show?:string[], round?:string, out?:string}} o
 *   ids: đúng các bản này; không truyền = bản đã duyệt chưa build / đã sửa sau build; all: mọi bản đã duyệt.
 *   show: id phải có trong danh sách chọn dù chưa duyệt. round: tên đợt (trống = gợi ý).
 */
function check(project, o = {}) {
    if (useScene(project, o)) return checkScene(project, o);
    const mode = o.mode === 'groups' ? 'groups' : 'single';
    const errors = [], warnings = [];
    const cands = candidates(project);
    const from = o.from ? path.resolve(project, o.from) : (cands[0] && cands[0].dir) || '';
    const files = from ? scanDir(from) : [];
    // chế độ nhóm: tool tự build, bản build có sẵn chỉ dùng để ước tính dung lượng
    const baseErr = (e) => { if (mode === 'single') errors.push(e); };
    if (!from) baseErr({ code: 'nobuild', msg: 'Chưa có bản build playable nào trong build/playable/. Build một lần ở Build panel (Web Mobile, chọn các mạng) rồi quay lại.' });
    else if (!files.length) baseErr({ code: 'nobuild', msg: 'Thư mục ' + from + ' không có file <Kênh>_<Tên>.html / .zip của playable-ads-builder.' });
    const builtAt = files.length ? Math.max(...files.map((f) => f.mtime)) : 0;
    const oldest = files.length ? Math.min(...files.map((f) => f.mtime)) : 0;
    if (mode === 'single' && files.length && builtAt - oldest > 10 * 60e3) warnings.push('Các file trong thư mục gốc không cùng một lần build (cách nhau ' + Math.round((builtAt - oldest) / 60e3) + ' phút): có thể còn file của lần build trước.');

    const rt = store.runtimeStatus(project);
    const loaderFile = path.join(project, 'assets', '7.Scripts', 'Creative', 'CreativeLoader.ts');
    if (!rt.version) errors.push({ code: 'noruntime', msg: 'Project chưa cài runtime Creative: chạy một job ở Creative Factory để data hoá game trước.' });
    else if (rt.version < MIN_RUNTIME) errors.push({ code: 'runtime', msg: 'Runtime Creative v' + rt.version + ' chỉ nhận JSON tiêm ở bản preview. Bấm "Cập nhật runtime" (chép CreativeLoader v' + rt.latest + ') rồi Build lại một lần.' });
    else if (!rt.inScene) errors.push({ code: 'noloader', msg: 'Scene chưa có CreativeLoader: creative sẽ không được áp dụng. Chạy job data hoá hoặc gắn node Creative + CreativeLoader vào scene.' });
    else if (builtAt && mode === 'single') {
        const lst = stat(loaderFile);
        const has = bundleHasLoader(project, builtAt);
        if (has === 'no') errors.push({ code: 'rebuild', msg: 'Bản build không có CreativeLoader v' + MIN_RUNTIME + ' (build trước khi cập nhật runtime). Build lại một lần ở Build panel.' });
        else if (lst && lst.mtimeMs > builtAt) errors.push({ code: 'rebuild', msg: 'Bản build cũ hơn runtime Creative (CreativeLoader.ts sửa ' + new Date(lst.mtimeMs).toLocaleString() + '). Build lại một lần ở Build panel.' });
        else if (has === 'unknown') warnings.push('Không kiểm được bundle build/web-mobile của lần build này: hãy chắc bản gốc được build sau khi cập nhật runtime Creative v' + MIN_RUNTIME + '.');
    }
    if (builtAt && mode === 'single') {
        const na = newestAsset(project);
        if (na.mtime > builtAt + 5e3) warnings.push('assets/ có thay đổi sau lần build (' + rel(project, na.file) + ', ' + new Date(na.mtime).toLocaleString() + '): nên Build lại để bản gốc có code / asset mới nhất.');
    }

    const contract = store.readContract(project);
    const board = store.readBoard(project);
    const sel = choose(project, o, board), { rows, wanted, mixed } = sel;
    if (sel.error) errors.push({ code: 'ledger', msg: sel.error });
    const ids = [], skipped = [];
    for (const id of wanted) {
        if (mixed.has(id)) { skipped.push({ id, reason: mixedReason(mixed.get(id)) }); continue; }
        const v = store.validateOne(project, id, contract), c = store.readCreative(project, id) || {};
        // hai loại này không lấy dữ liệu từ JSON: chèn JSON vào bản build chung sẽ ra sai game
        if (c.scene) skipped.push({ id, reason: 'Chạy theo scene: build riêng ở Build panel khi đang mở scene của ver này' });
        else if (c.build) skipped.push({ id, reason: 'Đã có file build sẵn: ' + c.build });
        else if (v.errors.length) skipped.push({ id, reason: v.errors[0] });
        else ids.push(id);
    }
    if (!wanted.length) errors.push({ code: 'noids', msg: noneMsg(sel) });
    else if (!ids.length) errors.push({ code: 'noids', msg: 'Không build được bản nào đang chọn (xem danh sách bỏ qua).' });

    let channels = [...new Set(files.map((f) => f.channel))];
    let cfg = null;
    if (mode === 'groups') {
        cfg = groupbuild.buildOptions(project);
        if (!cfg.ok) errors.push({ code: 'config', msg: cfg.error });
        else channels = cfg.channels.slice().sort();
        if (!o.cocosPath || !fs.existsSync(o.cocosPath)) errors.push({ code: 'cocos', msg: 'Không tìm thấy Cocos Creator để build (chạy từ editor để tool biết đường dẫn).' });
    }
    // dung lượng: từng mạng so với giới hạn; chế độ nhóm thì gom nhóm theo ước tính
    let size = null;
    try { size = sizePlan(project, ids, files, channels, mode); } catch (e) { warnings.push('Không ước tính được dung lượng: ' + e.message); }
    if (mode === 'single' && size && size.over.length) warnings.push('Vượt giới hạn dung lượng: ' + size.over.map((x) => x.channel + ' ' + mb(x.size) + ' / ' + mb(x.limit)).join(', ') + '. Chuyển sang "Tự build theo nhóm asset" để bỏ asset creative không dùng' + (size.groupsHint ? ' (ước tính còn ' + mb(size.groupsHint) + ')' : '') + '.');
    if (mode === 'groups' && size && size.groups.some((g) => g.over.length)) warnings.push('Có creative một mình đã vượt giới hạn (xem nhóm báo đỏ): cần bớt asset của chính creative đó.');
    // xem trước tên file (mạng đầu tiên) + "Tên khi build" của từng creative
    const labels = {};
    for (const id of ids) labels[id] = (board.items[id] || {}).label || '';
    const round = store.safeFile(o.round) || store.suggestRound(project, ids);
    const out = o.out ? path.resolve(project, o.out) : defaultOut(project, from, round);
    const old = readManifest(out);
    const nameSrc = files[0] || null;
    const names = nameSrc ? fileNames(project, nameSrc, ids, o.pattern, board, store.gameName(project), old) : {};
    // thư mục đợt đã có file: nói rõ cái gì bị thay, cái gì giữ
    const oldIds = old ? [...new Set([].concat(...Object.values(old.channels || {}).map((c) => (c.files || []).map((f) => f.id))))] : [];
    const existing = old ? { replace: oldIds.filter((id) => ids.includes(id)), keep: oldIds.filter((id) => !ids.includes(id)) } : null;
    try {
        if (from && path.resolve(out).toLowerCase() === path.resolve(from).toLowerCase()) errors.push({ code: 'out', msg: 'Thư mục kết quả trùng thư mục bản gốc.' });
        else if (fs.existsSync(out)) {
            const names = fs.readdirSync(out);
            if (names.length && !names.includes(MANIFEST)) errors.push({ code: 'out', msg: 'Thư mục kết quả ' + out + ' đã có file khác (không phải kết quả build hàng loạt): chọn thư mục khác.' });
        }
    } catch (e) { errors.push({ code: 'out', msg: 'Không đọc được thư mục kết quả: ' + e.message }); }
    return {
        ok: !errors.length, project, game: store.gameName(project), from, candidates: cands, builtAt,
        files: files.map((f) => ({ channel: f.channel, name: f.name, ext: f.ext, size: f.size })), channels,
        ids, rows, round, rounds: store.roundsOf(Object.values(board.items).map((b) => ({ round: b.round || '' }))), existing, skipped, errors, warnings, out, total: ids.length * files.length, runtime: rt,
        pattern: String(o.pattern || '').trim() || DEFAULT_PATTERN, labels, names, namesChannel: files.length ? files[0].channel : '',
        mode, size, config: cfg && cfg.ok ? { name: cfg.name, channels: cfg.channels, store: cfg.store } : null,
    };
}

/** JSON creative gọn để nhúng (bỏ khoá chỉ dành cho tool). */
function payload(c) {
    const o = {};
    for (const k of Object.keys(c)) if (!STRIP_KEYS.includes(k)) o[k] = c[k];
    return o;
}

function scriptTag(c) {
    // an toàn trong <script>: không để "</script>", "<!--" hay U+2028/2029 làm vỡ thẻ
    const json = JSON.stringify(payload(c)).replace(/</g, '\\u003c').replace(LINE_SEP, (ch) => '\\u' + ch.charCodeAt(0).toString(16));
    return '<script id="pcf-creative">window.__PCF_CREATIVE__=' + json + ';</script>';
}

/** Chèn thẻ ngay sau <head> (trước mọi script của game). Thẻ cũ (nếu có) bị thay. */
function injectHtml(html, tag) {
    html = html.replace(TAG_RE, '');
    const m = /<head(\s[^>]*)?>/i.exec(html);
    if (!m) throw new Error('không thấy thẻ <head>');
    const at = m.index + m[0].length;
    return html.slice(0, at) + tag + html.slice(at);
}

/** Ghi một bản: html → chèn; zip → vá mọi .html có <head>. Trả về dung lượng. */
function writeOne(src, dst, tag) {
    if (src.ext === 'html') {
        fs.writeFileSync(dst, injectHtml(fs.readFileSync(src.file, 'utf8'), tag), 'utf8');
    } else {
        const n = zip.rewrite(src.file, dst, (name, read) => {
            if (!/\.html?$/i.test(name)) return null;
            const html = read().toString('utf8');
            return /<head(\s[^>]*)?>/i.test(html) ? Buffer.from(injectHtml(html, tag), 'utf8') : null;
        });
        if (!n) { try { fs.unlinkSync(dst); } catch (e) { /* bỏ qua */ } throw new Error('zip không có file .html nào có <head>'); }
    }
    return fs.statSync(dst).size;
}

function readManifest(out) {
    const m = store.readJson(path.join(out, MANIFEST), null);
    return m && m.channels && typeof m.channels === 'object' ? m : null;
}

/** Thư mục xuất phải trống hoặc là kết quả build hàng loạt (có pcf-batch.json). Không xoá gì trong đó. */
function prepareOut(out, from) {
    if (path.resolve(out).toLowerCase() === path.resolve(from).toLowerCase()) throw new Error('Thư mục xuất trùng thư mục bản gốc.');
    if (fs.existsSync(out)) {
        const names = fs.readdirSync(out);
        if (names.length && !names.includes(MANIFEST)) throw new Error('Thư mục xuất ' + out + ' đã có file khác (không phải kết quả build hàng loạt): chọn thư mục khác hoặc tự dọn.');
    }
    fs.mkdirSync(out, { recursive: true });
}

const busy = new Set(); // project đang build: panel trong Cocos và Board web chạy chung tiến trình editor
async function exclusive(project, fn) {
    const key = path.resolve(project).toLowerCase();
    if (busy.has(key)) throw new Error('Đang có một lần build hàng loạt khác chạy (ở Creative Board hoặc Board web): đợi xong.');
    busy.add(key);
    try { return await fn(); } finally { busy.delete(key); }
}

/**
 * Ghi kết quả vào thư mục đợt, gộp với pcf-batch.json đã có: chỉ thay file của (creative, mạng) được build lại.
 * head: phần đầu manifest (from, mode…); chans: các mạng được chọn.
 */
function openOut(project, ck, chans, head, log) {
    prepareOut(ck.out, ck.from || path.join(project, 'build', 'playable', '__none__'));
    const old = readManifest(ck.out);
    const board = store.readBoard(project);
    const at = new Date().toISOString();
    const m = Object.assign({}, old, { tool: 'playable-creative-factory', game: ck.game, round: ck.round, createdAt: (old && old.createdAt) || at, updatedAt: at, pattern: ck.pattern }, head);
    m.creatives = ((old && old.creatives) || []).slice();
    m.channels = (old && old.channels) || {};
    m.failed = ((old && old.failed) || []).filter((f) => !(ck.ids.includes(f.id) && chans.includes(f.channel)));
    const fresh = [], failed = [], done = {}, vers = {}, tags = {};
    for (const id of ck.ids) {
        const c = store.readCreative(project, id);
        vers[id] = store.version(c, board.items[id]);
        tags[id] = scriptTag(c);
        done[id] = new Set();
        const i = m.creatives.findIndex((x) => x.id === id);
        const row = { id, name: c.name || id, label: (board.items[id] || {}).label || '' };
        if (i >= 0) m.creatives[i] = row; else m.creatives.push(row);
    }
    const save = () => fs.writeFileSync(path.join(ck.out, MANIFEST), JSON.stringify(m, null, 2) + '\n');
    save(); // có manifest ngay từ đầu: tắt máy giữa chừng thì lần sau vẫn build tiếp được vào thư mục này
    const fail = (id, channel, error) => { const f = { id, channel, error }; failed.push(f); m.failed.push(f); };
    return {
        manifest: m, failed, fail,
        names: (src, ids, pattern) => fileNames(project, src, ids, pattern, board, ck.game, old),
        channel(src, info) { fs.mkdirSync(path.join(ck.out, src.channel), { recursive: true }); return (m.channels[src.channel] = Object.assign({ files: [] }, m.channels[src.channel], info)); },
        /** Ghi một file; tên cũ của cùng creative + mạng (đổi nhãn, đổi mẫu tên) thì xoá sau khi file mới ghi xong. */
        write(src, id, name, extra) {
            const ch = m.channels[src.channel];
            try {
                const size = writeOne(src, path.join(ck.out, src.channel, name), tags[id]);
                const entry = Object.assign({ id, file: src.channel + '/' + name, size, ver: vers[id] }, extra ? extra(size) : {});
                for (const f of ch.files.filter((x) => x.id === id && x.file.toLowerCase() !== entry.file.toLowerCase())) {
                    if (ch.files.some((x) => x.id !== id && x.file.toLowerCase() === f.file.toLowerCase())) continue; // tên cũ đã thuộc về creative khác
                    const abs = path.resolve(ck.out, f.file);
                    if (abs.toLowerCase().startsWith(path.resolve(ck.out).toLowerCase() + path.sep)) { try { fs.unlinkSync(abs); } catch (e) { /* đã chép đi / xoá tay */ } }
                }
                ch.files = ch.files.filter((x) => x.id !== id).concat(entry);
                fresh.push(entry);
                done[id].add(src.channel);
                return entry;
            } catch (e) {
                const msg = String(e && e.message || e);
                fail(id, src.channel, msg);
                log('LỖI ' + src.channel + ' ' + id + ': ' + msg);
                return null;
            }
        },
        fresh: (channel) => fresh.filter((f) => f.file.startsWith(channel + '/')),
        /** Luôn gọi (kể cả khi dừng / lỗi): ghi manifest, và ghi sổ các creative đã đủ mọi mạng được chọn. */
        finish(ms) {
            m.ms = ms;
            for (const id of ck.ids) for (const [ch, v] of Object.entries(m.channels)) {
                if (!chans.includes(ch) && v.files.some((f) => f.id === id && f.ver !== vers[id])) log('⚠ ' + id + ': file ' + ch + ' trong thư mục này vẫn là bản cũ (lần này không chọn mạng đó).');
            }
            save();
            const full = ck.ids.filter((id) => chans.every((c) => done[id].has(c)));
            if (full.length) {
                builds.add(project, { at: new Date().toISOString(), round: ck.round, out: rel(project, ck.out), mode: ck.mode, from: m.from || '', builtAt: m.builtAt || '', channels: chans.slice(), items: full.map((id) => ({ id, ver: vers[id], channels: chans.slice() })) });
                store.setRound(project, full, ck.round, true);
            }
            if (full.length < ck.ids.length) log('⚠ ' + (ck.ids.length - full.length) + ' creative chưa đủ mọi mạng: vẫn tính là chưa build.');
        },
    };
}

/**
 * Build hàng loạt.
 * @param {{from?:string, ids?:string[], channels?:string[], out?:string, onLog?:(l:string)=>void, onProgress?:(done:number,total:number)=>void, shouldStop?:()=>boolean}} o
 */
/** Mỗi lúc một lần build cho mỗi project: theo scene, theo nhóm asset, hoặc chèn vào bản build có sẵn. */
function run(project, o = {}) { return exclusive(project, () => (useScene(project, o) ? runScenes(project, o) : o.mode === 'groups' ? runGroups(project, o) : runSingle(project, o))); }

async function runSingle(project, o) {
    const log = o.onLog || (() => {});
    const ck = check(project, o);
    if (!ck.ok) throw new Error(ck.errors.map((e) => e.msg).join('\n'));
    const files = scanDir(ck.from).filter((f) => !o.channels || !o.channels.length || o.channels.includes(f.channel));
    if (!files.length) throw new Error('Không có mạng nào được chọn.');
    for (const w of ck.warnings) log('⚠ ' + w);
    for (const s of ck.skipped) log('Bỏ qua ' + s.id + ': ' + s.reason);
    const t0 = Date.now();
    const total = files.length * ck.ids.length;
    log('Bản gốc: ' + rel(project, ck.from) + ' (' + new Date(ck.builtAt).toLocaleString() + ') · ' + ck.ids.length + ' creative × ' + files.length + ' mạng = ' + total + ' file · đợt ' + ck.round);
    const chans = files.map((f) => f.channel);
    const w = openOut(project, ck, chans, { mode: 'single', from: rel(project, ck.from), builtAt: new Date(ck.builtAt).toISOString() }, log);
    let done = 0;
    try {
        for (const src of files) {
            const fnames = w.names(src, ck.ids, o.pattern);
            w.channel(src, { template: src.name, templateSize: src.size });
            for (const id of ck.ids) {
                if (o.shouldStop && o.shouldStop()) throw new Error('Đã dừng.');
                w.write(src, id, fnames[id]);
                done++;
                if (o.onProgress) o.onProgress(done, total);
                await yieldLoop();
            }
            const fresh = w.fresh(src.channel);
            const max = fresh.reduce((m, f) => Math.max(m, f.size), 0);
            log('OK ' + src.channel + ': ' + fresh.length + ' file' + (max ? ', lớn nhất ' + mb(max) : ''));
        }
    } finally { w.finish(Date.now() - t0); }
    return report(project, ck, w, total, chans, Date.now() - t0, log);
}

function report(project, ck, w, total, chans, ms, log) {
    const ok = total - w.failed.length;
    log('Xong ' + ok + '/' + total + ' file trong ' + (ms / 1000).toFixed(1) + ' s → ' + rel(project, ck.out));
    return { ok: !w.failed.length, out: ck.out, round: ck.round, total, written: ok, failed: w.failed, channels: chans.slice(), ms };
}

/**
 * Build hàng loạt theo scene: mỗi scene một lần Cocos build (trên bản copy project, scene đó là scene mở đầu), rồi chèn JSON
 * của từng ver (intro, storeFromMap) vào HTML. Kết quả: mỗi creative một thư mục chứa đủ các mạng.
 * Trong game, GameManager đọc window.__PCF_CREATIVE__. o thêm: cocosPath, onPhase(text).
 */
async function runScenes(project, o = {}) {
    project = path.resolve(project);
    const log = o.onLog || (() => {});
    const phase = o.onPhase || (() => {});
    const ck = checkScene(project, o);
    if (!ck.ok) throw new Error(ck.errors.map((e) => e.msg).join('\n'));
    const chans = o.channels && o.channels.length ? ck.channels.filter((c) => o.channels.includes(c)) : ck.channels;
    if (!chans.length) throw new Error('Không có mạng nào được chọn.');
    for (const w of ck.warnings) log('⚠ ' + w);
    for (const s of ck.skipped) log('Bỏ qua ' + s.id + ': ' + s.reason);
    const t0 = Date.now(), total = ck.ids.length * chans.length;
    log(ck.scenes.length + ' scene · ' + ck.ids.length + ' creative × ' + chans.length + ' mạng = ' + total + ' file');
    const cfg = groupbuild.buildOptions(project);
    const pab = cfg.options.packages['playable-ads-builder'];
    for (const k of Object.keys(pab)) if (/^channel_/.test(k)) pab[k] = chans.includes(k.slice(8));
    const board = store.readBoard(project);
    const failed = [];
    let written = 0;
    const ws = groupbuild.wsDir(project);
    let done = 0;
    // nội dung lúc bắt đầu build: sửa creative / scene trong lúc đang build thì vẫn tính là "sửa sau build"
    const stamps = {}, full = [];
    for (const id of ck.ids) { const c = store.readCreative(project, id); stamps[id] = { ver: store.version(c, board.items[id]), scene: store.sceneSig(project, c) }; }
    try {
        phase('Chép project sang thư mục build tạm…');
        groupbuild.prepareWs(project, ws, log);
        // build hết rồi mới ghi đè kết quả cũ: build lỗi thì kết quả lần trước vẫn còn
        const built = [];
        for (let i = 0; i < ck.scenes.length; i++) {
            const s = ck.scenes[i], tag = 'Scene ' + (i + 1) + '/' + ck.scenes.length;
            if (o.shouldStop && o.shouldStop()) throw new Error('Đã dừng.');
            phase(tag + ': Cocos build ' + path.basename(s.scene) + '…');
            log(tag + ': build ' + s.scene + ' cho ' + s.ids.join(', ') + '…');
            const outDir = path.join(ws, 'out', 's' + (i + 1));
            const opt = Object.assign({}, cfg.options, { startScene: s.uuid, scenes: [{ url: s.scene, uuid: s.uuid }] });
            const r = await groupbuild.buildOut(ws, opt, outDir, { cocos: o.cocosPath, onLog: log, onSpawn: o.onSpawn, shouldStop: o.shouldStop });
            if (o.shouldStop && o.shouldStop()) throw new Error('Đã dừng.');
            if (!r.ok) throw new Error(tag + ' (' + path.basename(s.scene) + '): ' + r.error);
            const files = scanDir(outDir).filter((f) => chans.includes(f.channel));
            log(tag + ' build xong trong ' + Math.round(r.ms / 1000) + ' s: ' + files.map((f) => f.channel + ' ' + mb(f.size)).join(', '));
            built.push({ s, files });
        }
        phase('Xuất file từng creative…');
        for (const { s, files } of built) {
            for (const id of s.ids) {
                const cr = Object.assign({}, store.readCreative(project, id));
                const name = cr.name || id;
                for (const k of STRIP_SCENE) delete cr[k];
                const tag = scriptTag(cr), dir = path.join(ck.out, ck.folders[id]);
                fs.mkdirSync(dir, { recursive: true });
                // chỉ thay file của các mạng vừa build; mạng khác đã build trước đó và creative khác giữ nguyên
                const old = readBuild(project, dir) || { files: [] };
                const rec = { tool: 'playable-creative-factory', mode: 'scene', game: ck.game, id, name, label: (board.items[id] || {}).label || '', scene: s.scene, files: old.files.slice() };
                for (const ch of chans) {
                    if (o.shouldStop && o.shouldStop()) throw new Error('Đã dừng.');
                    try {
                        const src = files.find((f) => f.channel === ch);
                        if (!src) throw new Error('bản build không có file của mạng này');
                        const file = fileNames(project, src, [id], ck.pattern, board, ck.game)[id];
                        const size = writeOne(src, path.join(dir, file), tag);
                        for (const x of rec.files) if (x.channel === ch && x.file !== file && path.basename(x.file) === x.file) fs.rmSync(path.join(dir, x.file), { force: true }); // đổi tên: bỏ file tên cũ
                        const lim = limitFor(ch, src.ext).bytes;
                        rec.files = rec.files.filter((x) => x.channel !== ch).concat([{ channel: ch, file, size, over: size > lim, builtAt: new Date().toISOString() }]);
                        written++;
                        if (size > lim) log('⚠ ' + ch + ' ' + id + ': ' + mb(size) + ' vượt giới hạn ' + mb(lim));
                    } catch (e) {
                        failed.push({ id, channel: ch, error: String(e && e.message || e) });
                        log('LỖI ' + ch + ' ' + id + ': ' + (e && e.message || e));
                    }
                    done++;
                    if (o.onProgress) o.onProgress(done, total);
                    await yieldLoop();
                }
                if (!failed.some((f) => f.id === id)) full.push(id);
                rec.files.sort((x, y) => x.channel.localeCompare(y.channel));
                writeBuild(project, dir, rec);
                log('OK ' + id + ' → ' + ck.folders[id] + '/ (' + chans.length + ' mạng)');
            }
        }
    } finally {
        phase('Dọn thư mục build tạm…');
        try { groupbuild.cleanup(ws); } finally {
            // sổ build: chỉ ghi creative đủ mọi mạng đã chọn
            if (full.length) builds.add(project, { at: new Date().toISOString(), round: '', out: rel(project, ck.out), mode: 'scene', from: '', builtAt: '', channels: chans.slice(), items: full.map((id) => Object.assign({ id, channels: chans.slice() }, stamps[id])) });
        }
    }
    const ms = Date.now() - t0;
    log('Xong ' + written + '/' + total + ' file trong ' + Math.round(ms / 1000) + ' s → ' + rel(project, ck.out));
    const open = ck.ids.length === 1 ? path.join(ck.out, ck.folders[ck.ids[0]]) : ck.out; // build một creative: mở thẳng thư mục của nó
    return { ok: !failed.length, out: ck.out, open, total, written, failed, channels: chans, ms };
}

/**
 * Build hàng loạt theo nhóm asset: mỗi nhóm một bản Cocos build (kho chỉ còn asset của nhóm, trên bản copy project),
 * rồi chèn JSON của từng creative trong nhóm. o thêm: cocosPath, onPhase(text).
 */
async function runGroups(project, o = {}) {
    project = path.resolve(project);
    const log = o.onLog || (() => {});
    const phase = o.onPhase || (() => {});
    const ck = check(project, o);
    if (!ck.ok) throw new Error(ck.errors.map((e) => e.msg).join('\n'));
    if (!ck.size || !ck.size.groups.length) throw new Error('Không lập được kế hoạch nhóm (kho CreativeAssets.prefab?).');
    const chans = (o.channels && o.channels.length ? ck.channels.filter((c) => o.channels.includes(c)) : ck.channels);
    if (!chans.length) throw new Error('Không có mạng nào được chọn.');
    for (const w of ck.warnings) log('⚠ ' + w);
    for (const s of ck.skipped) log('Bỏ qua ' + s.id + ': ' + s.reason);
    const t0 = Date.now();
    const groups = ck.size.groups;
    const total = ck.ids.length * chans.length;
    log(groups.length + ' nhóm build · ' + ck.ids.length + ' creative × ' + chans.length + ' mạng = ' + total + ' file');
    groups.forEach((g, i) => log('  Nhóm ' + (i + 1) + ': ' + g.ids.join(', ') + ' · ' + g.assets + '/' + ck.size.khoAssets + ' asset kho · ước tính ' + mb(g.max)));
    const w = openOut(project, ck, chans, { mode: 'groups' }, log);
    w.manifest.groups = w.manifest.groups || [];
    const a = assetsets.analyze(project, ck.ids);
    const cfg = groupbuild.buildOptions(project);
    // chỉ đóng gói các mạng được chọn
    const pab = cfg.options.packages['playable-ads-builder'];
    for (const k of Object.keys(pab)) if (/^channel_/.test(k)) pab[k] = chans.includes(k.slice(8));
    const ws = groupbuild.wsDir(project);
    let done = 0;
    try {
        phase('Chép project sang thư mục build tạm…');
        groupbuild.prepareWs(project, ws, log);
        for (let gi = 0; gi < groups.length; gi++) {
            const g = groups[gi];
            if (o.shouldStop && o.shouldStop()) throw new Error('Đã dừng.');
            phase('Nhóm ' + (gi + 1) + '/' + groups.length + ': Cocos build (' + g.assets + ' asset)…');
            log('Nhóm ' + (gi + 1) + '/' + groups.length + ': build Cocos…');
            const outDir = path.join(ws, 'out', 'g' + (gi + 1));
            const r = await groupbuild.buildGroup(ws, a.kho, new Set(g.refs), cfg.options, outDir, {
                cocos: o.cocosPath, onLog: log, onSpawn: o.onSpawn, shouldStop: o.shouldStop,
            });
            if (o.shouldStop && o.shouldStop()) throw new Error('Đã dừng.');
            if (!r.ok) throw new Error('Nhóm ' + (gi + 1) + ': ' + r.error);
            const files = scanDir(outDir).filter((f) => chans.includes(f.channel));
            log('Nhóm ' + (gi + 1) + ' build xong trong ' + Math.round(r.ms / 1000) + ' s: ' + files.map((f) => f.channel + ' ' + mb(f.size)).join(', '));
            w.manifest.groups.push({ at: new Date().toISOString(), ids: g.ids, assets: g.assets, estimate: g.est, templates: files.map((f) => ({ channel: f.channel, name: f.name, size: f.size })), ms: r.ms });
            phase('Nhóm ' + (gi + 1) + '/' + groups.length + ': chèn JSON creative…');
            for (const src of files) {
                w.channel(src);
                // tên file tính trên mọi creative của lần build (không chỉ nhóm này): hai nhóm không giẫm tên nhau
                const fnames = w.names(src, ck.ids, o.pattern);
                const lim = limitFor(src.channel, src.ext).bytes;
                for (const id of g.ids) {
                    if (o.shouldStop && o.shouldStop()) throw new Error('Đã dừng.');
                    const f = w.write(src, id, fnames[id], (size) => ({ group: gi + 1, over: size > lim }));
                    if (f && f.over) log('⚠ ' + src.channel + ' ' + id + ': ' + mb(f.size) + ' vượt giới hạn ' + mb(lim));
                    done++;
                    if (o.onProgress) o.onProgress(done, total);
                    await yieldLoop();
                }
            }
            // mạng được chọn mà bản build nhóm không ra file
            for (const c of chans) if (!files.some((f) => f.channel === c)) { for (const id of g.ids) w.fail(id, c, 'bản build nhóm không có file của mạng này'); done += g.ids.length; }
        }
    } finally {
        phase('Dọn thư mục build tạm…');
        try { groupbuild.cleanup(ws); } finally { w.finish(Date.now() - t0); }
    }
    return report(project, ck, w, total, chans, Date.now() - t0, log);
}

module.exports = { readBuild, writeBuild, check, run, limitFor, sizePlan, fileBase, fileNames, DEFAULT_PATTERN, candidates, scanDir, defaultOut, injectHtml, scriptTag, payload, approvedIds, MIN_RUNTIME, MANIFEST };
