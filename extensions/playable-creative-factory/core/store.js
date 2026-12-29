'use strict';
/*
 * Kho creative của một project game:
 *   creatives/contract.json      hợp đồng của game (AI viết lúc data hoá): params, skin slot, feature, luật cốt lõi, asset
 *   creatives/levels/<id>.json   mỗi creative một file (schema pcf-creative/1)
 *   creatives/thumbs/<id>.jpg    ảnh xem nhanh (tool chụp)
 *   creatives/board.json         trạng thái duyệt (tool ghi): pending | approved | done (đã build / giao xong) | rejected | error;
 *                                hidden = đã xoá khỏi board (file vẫn còn), deleted = đã xoá hẳn (giữ id để không cấp lại),
 *                                webShown = hiện trên Board web (không có trường này = KHÔNG hiện)
 *                                round = đợt (V1, V2…) để chọn bản build và đặt thư mục kết quả
 *   creatives/builds.json        sổ build: lần nào, đợt nào, creative nào (core/builds.js)
 *   creatives/_trash/<giờ>/      bản bị loại đã dọn (vẫn khôi phục được)
 *   assets/9.Levels/creatives/active.json   creative đang chạy trong scene (nút Áp dụng)
 *   .pcf/                        dữ liệu làm việc của tool (job, log, tool cho AI), không vào git
 * Không phụ thuộc editor: dùng được từ main.js và cli.js.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { validateCreative, validateContract, ID_RE } = require('./validate');

const ROOT = path.join(__dirname, '..');
const RUNTIME_TPL = path.join(ROOT, 'templates', 'runtime');
const STATUSES = ['pending', 'approved', 'done', 'rejected', 'mixed', 'error']; // mixed = người duyệt chọn khác nhau, chờ dev chốt
const TOOL_KEYS = ['$schema', 'notes', 'source', 'created', 'thumb', 'tags', 'base'];
const NOTED = ['approved', 'rejected', 'comment'];

function P(project) {
    const c = path.join(project, 'creatives');
    return {
        root: c,
        contract: path.join(c, 'contract.json'),
        board: path.join(c, 'board.json'),
        levels: path.join(c, 'levels'),
        thumbs: path.join(c, 'thumbs'),
        feedback: path.join(c, 'feedback'), // ảnh gửi kèm góp ý: feedback/<id>/<tên>.jpg
        trash: path.join(c, '_trash'),
        active: path.join(project, 'assets', '9.Levels', 'creatives', 'active.json'),
        work: path.join(project, '.pcf'),
    };
}

function readJson(f, def) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return def; } }
function writeJson(f, o) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n'); }

/** Project có gameplay chưa (base trống thì không có gì để làm creative)? */
function hasGameplay(project) {
    const d = path.join(project, 'assets', '7.Scripts', 'Gameplay');
    try { return fs.readdirSync(d).some((f) => f.endsWith('.ts')); } catch (e) { return false; }
}

function isCocosProject(project) {
    return !!project && fs.existsSync(path.join(project, 'package.json')) && fs.existsSync(path.join(project, 'assets'));
}

function gameName(project) {
    const ct = readJson(P(project).contract, null);
    if (ct && ct.game) return ct.game;
    const pk = readJson(path.join(project, 'package.json'), {});
    return pk.name || path.basename(project);
}

function listFiles(dir, rel = '') {
    const out = [];
    let ents = [];
    try { ents = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch (e) { return out; }
    for (const d of ents) {
        const r = rel ? rel + '/' + d.name : d.name;
        if (d.isDirectory()) out.push(...listFiles(dir, r)); else out.push(r);
    }
    return out;
}

function runtimeVersion(file) {
    try { const m = /CREATIVE_RUNTIME_VERSION\s*=\s*(\d+)/.exec(fs.readFileSync(file, 'utf8')); return m ? +m[1] : 0; } catch (e) { return 0; }
}

/** Runtime (CreativeLoader…) đã cài vào project chưa, có cũ không, scene đã gắn CreativeLoader chưa. */
function runtimeStatus(project) {
    const files = listFiles(RUNTIME_TPL);
    const missing = files.filter((f) => !fs.existsSync(path.join(project, f)));
    const tplV = runtimeVersion(path.join(RUNTIME_TPL, 'assets/7.Scripts/Creative/Creative.ts'));
    const curV = runtimeVersion(path.join(project, 'assets/7.Scripts/Creative/Creative.ts'));
    let inScene = false;
    try {
        const scenes = listFiles(path.join(project, 'assets')).filter((f) => f.endsWith('.scene'));
        inScene = scenes.some((s) => fs.readFileSync(path.join(project, 'assets', s), 'utf8').includes('b94f2ZIUfhAvJf1cn5bSxh8'));
    } catch (e) { /* bỏ qua */ }
    return { installed: missing.length === 0, missing, version: curV, latest: tplV, outdated: curV > 0 && curV < tplV, inScene };
}

/**
 * Chép runtime vào project: file chưa có thì chép; script runtime (.ts) cũ hơn template thì ghi đè.
 * Không bao giờ ghi đè active.json, CreativeAssets.prefab hay meta đã có (giữ uuid và dữ liệu của project).
 */
function installRuntime(project) {
    const st = runtimeStatus(project);
    const written = [];
    for (const rel of listFiles(RUNTIME_TPL)) {
        const dst = path.join(project, rel);
        const isScript = /^assets\/7\.Scripts\/Creative\/[^/]+\.ts$/.test(rel);
        if (fs.existsSync(dst) && !(isScript && st.outdated)) continue;
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(path.join(RUNTIME_TPL, rel), dst);
        written.push(rel);
    }
    return written;
}

function readContract(project) { return readJson(P(project).contract, null); }
function readBoard(project) { const b = readJson(P(project).board, null); return b && b.items ? b : { version: 1, items: {} }; }
function writeBoard(project, b) {
    const file = P(project).board, tmp = file + '.tmp';
    writeJson(tmp, b);
    try { fs.renameSync(tmp, file); } catch (e) { writeJson(file, b); fs.rmSync(tmp, { force: true }); }
}

function creativeIds(project) {
    try { return fs.readdirSync(P(project).levels).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((id) => ID_RE.test(id)); } catch (e) { return []; }
}

function readCreative(project, id) { return readJson(path.join(P(project).levels, id + '.json'), null); }

/**
 * Creative là một bản build HTML có sẵn (trường "build": đường dẫn file .html tính từ project, vd. các ver đã làm trước đây).
 * Chơi thử / chụp ảnh chạy thẳng file đó, không cần runtime Creative. Trả về đường dẫn tuyệt đối, '' nếu không phải.
 */
function buildFile(project, c) {
    if (!c || typeof c.build !== 'string' || !/\.html?$/i.test(c.build)) return '';
    const f = path.resolve(project, c.build);
    return f.toLowerCase().startsWith(path.resolve(project).toLowerCase() + path.sep) ? f : '';
}

/** Nhánh git đang mở ('' nếu không phải repo git / đang ở commit rời). Đọc file, không gọi git. */
function gitBranch(project) {
    try {
        let g = path.join(project, '.git');
        if (fs.statSync(g).isFile()) g = path.resolve(project, fs.readFileSync(g, 'utf8').replace(/^gitdir:\s*/, '').trim()); // worktree
        const m = /^ref: refs\/heads\/(.+)$/.exec(fs.readFileSync(path.join(g, 'HEAD'), 'utf8').trim());
        return m ? m[1] : '';
    } catch (e) { return ''; }
}

/**
 * Creative chạy theo scene (trường scene, vd "db://assets/6.Scenes/PlayScene.scene"; branch = nhánh git của ver đó).
 * Các ver dùng chung một file scene, mỗi ver một nhánh → chỉ đúng khi project đang ở nhánh của ver.
 * @returns {null | {ok:boolean, uuid:string, error:string}} null: creative không khai scene
 */
function sceneOf(project, c) {
    if (!c || typeof c.scene !== 'string' || !/\.scene$/i.test(c.scene)) return null;
    const f = path.resolve(project, c.scene.replace(/^db:\/\//, ''));
    if (!f.toLowerCase().startsWith(path.resolve(project, 'assets').toLowerCase() + path.sep)) return { ok: false, uuid: '', error: 'Đường dẫn scene không hợp lệ: ' + c.scene };
    const now = gitBranch(project);
    if (c.branch && now && c.branch !== now) return { ok: false, uuid: '', error: 'Ver này chạy theo scene ở nhánh ' + c.branch + ', project đang mở nhánh ' + now + '.' };
    const meta = readJson(f + '.meta', null);
    if (!fs.existsSync(f) || !meta || !meta.uuid) return { ok: false, uuid: '', error: 'Không có scene ' + c.scene };
    return { ok: true, uuid: meta.uuid, error: '' };
}

const sigs = new Map(); // đường dẫn scene → { key: giờ sửa + dung lượng, sig }
/** Mã nội dung file scene của creative chạy theo scene ('' nếu không có / khác nhánh): biết scene đã sửa sau lần build chưa. */
function sceneSig(project, c) {
    const s = sceneOf(project, c);
    if (!s || !s.ok) return '';
    const f = path.resolve(project, c.scene.replace(/^db:\/\//, ''));
    try {
        const st = fs.statSync(f), key = st.mtimeMs + ':' + st.size, old = sigs.get(f);
        if (old && old.key === key) return old.sig;
        const sig = crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
        sigs.set(f, { key, sig });
        return sig;
    } catch (e) { return ''; }
}

/** File build thật sự dùng để chạy: '' khi creative đang chạy theo scene (có scene đúng nhánh thì không dùng bản build). */
function runBuild(project, c) {
    const s = sceneOf(project, c);
    return s && s.ok ? '' : buildFile(project, c);
}

/** Thêm một ver chạy theo scene đang làm. Mỗi nhánh + scene chỉ một creative. */
function addScene(project, o) {
    const branch = gitBranch(project);
    const c = { $schema: 'pcf-creative/1', id: '', name: String(o.name || branch || 'Ver mới').slice(0, 120), tags: [], scene: o.scene, branch, notes: '', created: new Date().toISOString() };
    const s = sceneOf(project, c);
    if (!s || !s.ok) throw new Error((s && s.error) || 'Scene không hợp lệ: ' + o.scene);
    const dup = creativeIds(project).find((id) => { const x = readCreative(project, id); return x && x.scene === c.scene && (x.branch || '') === branch; });
    if (dup) return { id: dup, added: false };
    c.id = nextIds(project, 1)[0];
    writeJson(path.join(P(project).levels, c.id + '.json'), c);
    const b = readBoard(project);
    b.items[c.id] = { status: 'pending', label: (branch || '').replace(/[^A-Za-z0-9_.-]/g, '_') || undefined };
    writeBoard(project, b);
    return { id: c.id, added: true };
}

/** n id mới liên tiếp (tính cả id trong thùng rác và id đã giữ chỗ để không dùng lại). */
function nextIds(project, n, reserved = []) {
    let max = 0; // c0000 luôn dành cho baseline (creative gốc), kể cả khi chưa data hoá
    const scan = (id) => { const m = /^c(\d+)$/.exec(id); if (m) max = Math.max(max, +m[1]); };
    const ct = readContract(project);
    if (ct && ct.baseline) scan(ct.baseline);
    creativeIds(project).forEach(scan);
    Object.keys(readBoard(project).items).forEach(scan);
    reserved.forEach(scan);
    for (const f of listFiles(P(project).trash)) scan(path.basename(f).replace(/\.(json|jpg|png)$/, ''));
    const out = [];
    for (let i = 1; i <= n; i++) out.push('c' + String(max + i).padStart(4, '0'));
    return out;
}

function thumbFile(project, id) {
    for (const ext of ['.jpg', '.png']) { const f = path.join(P(project).thumbs, id + ext); if (fs.existsSync(f)) return f; }
    return '';
}

function version(creative, item) {
    const body = {};
    for (const k of Object.keys(creative || {}).sort()) if (!TOOL_KEYS.includes(k)) body[k] = creative[k];
    const n = ((item && item.human) || []).filter((e) => e.status === 'fixed' || e.status === 'undo').length;
    return crypto.createHash('sha1').update(JSON.stringify(body)).digest('hex').slice(0, 8) + (n ? '-' + n : '');
}

function savedEvents(item) {
    const list = Array.isArray(item.human) ? item.human : [];
    const known = list.some((e) => e.note && (e.note === item.note || e.by + ': ' + e.note === item.note));
    if (!item.note || !item.at || known || item.note.startsWith('Baseline: ')) return list;
    const status = !list.length && NOTED.includes(item.status) ? item.status : 'comment';
    return list.concat({ by: 'Dev', dev: true, at: item.at, status, note: item.note });
}

function addEvent(item, event) { return Object.assign({}, item, { human: savedEvents(item).concat(event) }); }

function history(item) {
    const list = savedEvents(item).slice();
    for (const r of item.revisions || []) {
        if (!r.logged && !r.reverted && r.outcome) list.push({ by: 'AI', at: r.at, status: 'fixed', note: r.summary || '', job: r.job });
    }
    return list.sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

function openNotes(item) {
    const events = history(item);
    const undone = new Set(events.filter((e) => e.status === 'undo').map((e) => e.job));
    let open = [];
    for (const e of events) {
        if (e.status === 'fixed' && !(e.job && undone.has(e.job))) open = open.filter((n) => n.at > (e.seen || e.at));
        else if (e.status === 'approved') open = e.dev ? [] : open.filter((n) => n.dev || nameKey(n.by) !== nameKey(e.by));
        else if (e.status === 'done') open = [];
        if (e.note && NOTED.includes(e.status)) open.push(e);
    }
    return open.concat(openFeedback(item)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
}

/** Góp ý gửi bằng nút "Gửi feedback" (kèm ảnh được) chưa đánh dấu sửa xong, cùng dạng với một dòng lịch sử. Duyệt không đóng loại này. */
function openFeedback(item) {
    return (Array.isArray(item.feedback) ? item.feedback : []).filter((f) => !f.done)
        .map((f) => ({ by: f.by, at: f.at, status: 'comment', note: f.text || '(chỉ gửi ảnh)', feedback: true }));
}

/** Tên người duyệt gõ tay: "An", " an " là một người. */
function nameKey(s) { return String(s || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi'); }

/** Tên người duyệt đã từng gửi: Map khoá → cách viết đầu tiên. */
function peopleOf(board) {
    const out = new Map();
    for (const it of Object.values(board.items)) for (const e of it.human || []) if (!e.dev && !e.job && e.by && e.by !== 'AI' && !out.has(nameKey(e.by))) out.set(nameKey(e.by), e.by);
    return out;
}

/**
 * Lần chọn cuối của từng người, và quyết định của dev (cao nhất, vượt mọi ý kiến).
 * Creative được sửa thì mọi người đã chọn đều cần xem lại (waiting); ai quên thì dev quyết thay.
 * Dev đưa về chờ duyệt thì hỏi lại từ đầu.
 * @returns {{votes:{by,status,note,at}[], waiting:{by,status,note,at}[], decision:null|{by,status,at}, late:object[]}}
 *   late: người loại (hoặc duyệt) trái với quyết định của dev, gửi sau quyết định đó
 */
function opinions(item, ver) {
    const body = (v) => String(v || '').split('-')[0]; // phần sau dấu - chỉ là số lần sửa
    const events = history(item);
    const undone = new Set(events.filter((e) => e.status === 'undo').map((e) => e.job));
    let votes = new Map(), decision = null;
    /** Bản đã đổi: các lựa chọn tới lúc seen thành "của bản trước". */
    const age = (v) => Object.assign({}, v, { old: true });
    for (const e of events) {
        if (e.status === 'fixed') {
            if (e.job && undone.has(e.job)) continue;
            const seen = e.seen || e.at;
            votes = new Map([...votes].map(([k, v]) => [k, v.at > seen ? v : age(v)]));
            if (decision && decision.at <= seen) decision = null;
        } else if (e.dev && e.status === 'pending') { votes = new Map(); decision = null; }
        else if (e.dev && e.status === 'done') decision = { by: e.by, status: 'approved', at: e.at };
        else if (e.status !== 'approved' && e.status !== 'rejected') continue;
        else if (e.dev) decision = { by: e.by, status: e.status, at: e.at };
        else { const k = nameKey(e.by); votes.delete(k); votes.set(k, Object.assign({ by: e.by, status: e.status, note: e.note || '', at: e.at }, e.ver && ver && body(e.ver) !== body(ver) ? { old: true } : {})); }
    }
    const all = [...votes.values()];
    const waiting = all.filter((v) => v.old).map(({ by, status, note, at }) => ({ by, status, note, at }));
    const list = all.filter((v) => !v.old);
    return { votes: list, waiting, decision, late: decision ? list.filter((v) => v.at > decision.at && v.status !== decision.status) : [] };
}

/** Kết quả duyệt: dev đã quyết thì theo dev. Chưa thì còn một người loại là chưa duyệt (mixed; ai cũng loại: rejected). */
function statusOf(item, ver, op) {
    const st = STATUSES.includes(item.status) ? item.status : 'pending';
    if (st === 'pending' || st === 'error' || st === 'done') return st; // Xong: chỉ dev mở lại được
    return verdict(op || opinions(item, ver)) || st;
}
function verdict(op) {
    if (op.decision) return op.decision.status;
    const no = op.votes.some((v) => v.status === 'rejected'), yes = op.votes.some((v) => v.status === 'approved');
    if (no) return yes || op.waiting.length ? 'mixed' : 'rejected';
    if (op.waiting.length) return 'pending'; // đã sửa, chờ mọi người xem lại
    return yes ? 'approved' : '';
}
/** Như statusOf, tự đọc JSON của creative. */
function statusById(project, id, item) { return item && item.status ? statusOf(item, version(readCreative(project, id), item)) : 'pending'; }

function historyView(item, ver) {
    const open = new Set(openNotes(item).map((e) => e.at + e.by + e.note));
    return history(item).map((e) => ({ by: e.by, at: e.at, status: e.status, note: e.note || '', old: !!e.ver && e.ver !== ver, open: NOTED.includes(e.status) && open.has(e.at + e.by + e.note) }));
}

function isFixedAgain(item) {
    const last = history(item).filter((e) => ['approved', 'rejected', 'fixed', 'undo'].includes(e.status)).pop();
    return (item.status || 'pending') === 'pending' && !!last && last.status === 'fixed';
}

const builds = () => require('./builds'); // builds.js cũng cần store: nạp muộn để không vòng

/** Tóm tắt một creative cho board. */
function summary(project, id, board, contract, built) {
    const c = readCreative(project, id) || {};
    const b = board.items[id] || {};
    const file = path.join(P(project).levels, id + '.json');
    let mtime = 0;
    try { mtime = fs.statSync(file).mtimeMs; } catch (e) { /* bỏ qua */ }
    const tf = thumbFile(project, id);
    const ver = version(c, b);
    const op = opinions(b, ver);
    return {
        id,
        ver,
        votes: op.votes,
        waiting: op.waiting,
        decided: !!op.decision,
        late: op.late,
        history: historyView(b, ver),
        todo: openNotes(b).filter((e) => e.status !== 'approved').length,
        again: isFixedAgain(b),
        name: c.name || id,
        tags: Array.isArray(c.tags) ? c.tags : [],
        base: c.base || '',
        notes: c.notes || '',
        prompt: (c.source && c.source.prompt) || '',
        job: (c.source && c.source.job) || b.job || '',
        baseline: !!(contract && contract.baseline === id),
        status: statusOf(b, ver, op),
        hidden: !!b.hidden,
        webHidden: !b.webShown,
        scene: ((s) => (s ? { ok: s.ok, error: s.error } : null))(sceneOf(project, c)),
        score: b.score == null ? null : b.score,
        review: b.review || null,
        error: b.error || '',
        note: b.note || '',
        feedback: Array.isArray(b.feedback) ? b.feedback : [],
        at: b.at || '',
        revisions: (b.revisions || []).filter((x) => !x.reverted).length,
        label: b.label || '',
        round: b.round || '',
        prebuilt: !!c.build && !c.scene, // chỉ có file build sẵn: không build lại được
        build: builds().stateOf((built || {})[id], ver, sceneSig(project, c)),
        created: c.created || (mtime ? new Date(mtime).toISOString() : ''),
        mtime,
        thumb: !!tf,
        thumbMtime: tf ? fs.statSync(tf).mtimeMs : 0,
        counts: {
            params: c.params ? Object.values(c.params).reduce((n, s) => n + Object.keys(s || {}).length, 0) : 0,
            skin: c.skin ? Object.keys(c.skin).length : 0,
            features: c.features ? Object.keys(c.features).length : 0,
        },
    };
}

/**
 * Một trang của board.
 * @param {{status?:string, q?:string, sort?:string, page?:number, size?:number, job?:string, round?:string, build?:string}} o
 *   round: tên đợt, '-' = chưa xếp đợt; build: none | built | changed | need (đã duyệt mà chưa build hoặc đã sửa sau build)
 */
function page(project, o = {}) {
    const board = readBoard(project);
    const contract = readContract(project);
    let built = {}, warning = '';
    try { built = builds().latest(project); } catch (e) { warning = e.message; }
    const all = creativeIds(project).map((id) => summary(project, id, board, contract, built));
    const shown = all.filter((s) => !s.hidden);
    const counts = { all: shown.length, pending: 0, approved: 0, done: 0, rejected: 0, error: 0, hidden: all.length - shown.length, todo: shown.filter((s) => s.todo).length, web: shown.filter((s) => !s.webHidden).length };
    for (const s of shown) counts[s.status] = (counts[s.status] || 0) + 1;
    counts.mixed = shown.filter(needsDecision).length;
    let list = o.status === 'hidden' ? all.filter((s) => s.hidden) : shown;
    if (o.status === 'todo') list = list.filter((s) => s.todo);
    else if (o.status === 'mixed') list = list.filter(needsDecision);
    else if (o.status && o.status !== 'all' && o.status !== 'hidden') list = list.filter((s) => s.status === o.status);
    if (o.job) list = list.filter((s) => s.job === o.job);
    if (o.round) list = list.filter((s) => (o.round === '-' ? !s.round : s.round === o.round));
    if (o.build) list = list.filter((s) => (o.build === 'need' ? needsBuild(s) : s.build.state === o.build));
    if (o.q) {
        const q = String(o.q).toLowerCase();
        list = list.filter((s) => (s.id + ' ' + s.name + ' ' + s.tags.join(' ') + ' ' + s.notes + ' ' + s.prompt).toLowerCase().includes(q));
    }
    const sort = o.sort || 'new';
    const by = {
        new: (a, b) => (b.id > a.id ? 1 : -1),
        old: (a, b) => (a.id > b.id ? 1 : -1),
        score: (a, b) => ((b.score == null ? -1 : b.score) - (a.score == null ? -1 : a.score)) || (b.id > a.id ? 1 : -1),
        name: (a, b) => a.name.localeCompare(b.name),
    }[sort] || ((a, b) => (b.id > a.id ? 1 : -1));
    list.sort(by);
    const size = Math.max(1, Math.min(200, +o.size || 24));
    const pages = Math.max(1, Math.ceil(list.length / size));
    const pg = Math.max(1, Math.min(pages, +o.page || 1));
    const jobs = [...new Set(shown.map((s) => s.job).filter(Boolean))].sort().reverse();
    // ids: mọi bản khớp bộ lọc (không chỉ trang này), để chọn hết một lần
    return { items: list.slice((pg - 1) * size, pg * size), ids: list.map((s) => s.id), total: list.length, counts, page: pg, pages, size, jobs, rounds: roundsOf(shown), need: shown.filter(needsBuild).length, warning, people: [...peopleOf(board).values()].sort((a, b) => a.localeCompare(b)), game: gameName(project), hasContract: !!contract, active: activeId(project) };
}

/** Dev cần xem: người duyệt lệch ý, hoặc có ý kiến trái với lần chốt gửi tới sau. */
function needsDecision(s) { return s.status === 'mixed' || s.late.length > 0; }

/** Bản sẽ được tích sẵn khi build: đã duyệt mà chưa build, hoặc đã sửa sau lần build. */
function needsBuild(s) { return s.status === 'approved' && !s.hidden && !s.prebuilt && s.build.state !== 'built'; }

const byRound = (a, b) => a.localeCompare(b, 'en', { numeric: true });
function roundsOf(list) { return [...new Set(list.map((s) => s.round).filter(Boolean))].sort(byRound); }

/** Tên đợt gợi ý khi build: đợt chung của các bản đang chọn, không thì V<số lớn nhất + 1>. */
function suggestRound(project, ids) {
    const items = readBoard(project).items;
    const cur = [...new Set((ids || []).map((id) => (items[id] || {}).round || ''))];
    if (cur.length === 1 && cur[0]) return cur[0];
    let max = 0;
    const scan = (r) => { const m = /^v(\d+)/i.exec(r || ''); if (m) max = Math.max(max, +m[1]); };
    Object.values(items).forEach((b) => scan(b.round));
    try { builds().read(project).builds.forEach((b) => scan(b.round)); } catch (e) { /* sổ hỏng: báo ở chỗ khác */ }
    return 'V' + (max + 1);
}

/** Xếp đợt cho creative (rỗng = bỏ đợt). onlyEmpty: chỉ đặt cho bản chưa có đợt. Trả về tên đợt đã làm sạch. */
function setRound(project, ids, round, onlyEmpty = false) {
    const b = readBoard(project);
    const v = safeFile(round);
    if (!v && String(round || '').trim()) throw new Error('Tên đợt không hợp lệ: chỉ dùng A-Z a-z 0-9 _ - .');
    let n = 0;
    for (const id of ids || []) {
        if (!ID_RE.test(id) || !readCreative(project, id)) continue;
        const cur = b.items[id] || { status: 'pending' };
        if ((cur.round || '') === v || (onlyEmpty && cur.round)) continue;
        b.items[id] = Object.assign({}, cur);
        if (v) b.items[id].round = v; else delete b.items[id].round;
        n++;
    }
    if (n) writeBoard(project, b);
    return { round: v, n };
}

function feedback(project, by, list, dev = false) {
    const b = readBoard(project);
    const known = new Set(creativeIds(project));
    const at = new Date().toISOString();
    const done = [], stale = [];
    if (!dev) by = peopleOf(b).get(nameKey(by)) || String(by).trim().replace(/\s+/g, ' ');
    for (const { id, status, note: raw, ver: seen } of list) {
        const note = String(raw || '').trim().slice(0, 1000);
        if (!known.has(id) || !(NOTED.includes(status) || (dev && (status === 'pending' || status === 'done'))) || (status === 'comment' && !note)) continue;
        const cur = b.items[id] || {};
        if (!dev && cur.status === 'done' && status !== 'comment') continue; // đã Xong: người duyệt chỉ góp ý được
        const ver = version(readCreative(project, id), cur);
        if (seen && seen !== ver) { stale.push(id); continue; }
        const was = opinions(cur, ver);
        // dev bấm lại đúng trạng thái đang có thì bỏ qua, trừ khi đó là chốt ý kiến người duyệt
        if (dev && !note && status === statusOf(cur, ver, was) && !was.late.length && (was.decision || !(was.votes.length || was.waiting.length)) && !(status === 'approved' && openNotes(cur).some((n) => !n.feedback))) continue;
        const next = addEvent(cur, Object.assign({ by, at, status, note, ver }, dev ? { dev: true } : {}));
        if (note) next.note = dev ? note : by + ': ' + note;
        if (status === 'comment') next.status = cur.status || 'pending';
        else {
            const op = opinions(next, ver);
            // dev đã quyết: ý kiến gửi sau được ghi lại, không lật kết quả
            if (!dev && op.decision) next.status = op.decision.status;
            else Object.assign(next, { status: dev ? status : verdict(op) || status, at, by });
            delete next.error;
        }
        b.items[id] = next;
        const now = opinions(next, ver);
        done.push({ id, status, note, result: statusOf(next, ver, now), waiting: now.waiting.map((v) => v.by), late: !dev && now.late.some((v) => nameKey(v.by) === nameKey(by)) });
    }
    if (done.length) writeBoard(project, b);
    return { at, done, stale };
}

function setStatus(project, ids, status, note) {
    if (!['pending', 'approved', 'done', 'rejected'].includes(status)) throw new Error('Trạng thái không hợp lệ: ' + status);
    return feedback(project, 'Dev', ids.map((id) => ({ id, status, note })), true).done.length;
}

function markFixed(project, ids, o = {}) {
    const b = readBoard(project);
    const known = new Set(creativeIds(project));
    const at = new Date().toISOString();
    const seen = typeof o.seen === 'string' && o.seen && o.seen < at ? o.seen : at;
    let n = 0;
    for (const id of ids || []) {
        const cur = b.items[id] || {};
        if (!known.has(id) || (o.job && (cur.human || []).some((e) => e.status === 'fixed' && e.job === o.job))) continue;
        const event = Object.assign({ by: o.job ? 'AI' : 'Dev', at, status: 'fixed', note: String(o.note || '').trim(), seen }, o.job ? { job: o.job } : { dev: true });
        const next = addEvent(cur, event);
        event.ver = version(readCreative(project, id), next);
        if (openFeedback(cur).length) next.feedback = cur.feedback.map((f) => (f.done || f.at > seen ? f : Object.assign({}, f, { done: at }, o.job ? { job: o.job } : {})));
        if (!o.job) { Object.assign(next, { status: 'pending', at }); delete next.error; }
        b.items[id] = next;
        n++;
    }
    if (n) writeBoard(project, b);
    return n;
}

const FB_IMAGE = /^[0-9T]{15}-[0-9a-f]{8}\.(?:jpg|png|webp)$/;
/** Ảnh gửi kèm góp ý (dataURL) → [{ext, data}]. Chỉ nhận đúng ảnh JPEG / PNG / WebP (kiểm bằng byte đầu file), tối đa 3 ảnh, mỗi ảnh 3 MB. */
function feedbackImages(list) {
    if (list == null) return [];
    if (!Array.isArray(list) || list.length > 3) throw new Error('Tối đa 3 ảnh mỗi góp ý.');
    return list.map((u) => {
        const m = /^data:image\/[a-z]+;base64,([A-Za-z0-9+/=]+)$/.exec(String(u));
        const data = m ? Buffer.from(m[1], 'base64') : Buffer.alloc(0);
        if (data.length > 3 * 1024 * 1024) throw new Error('Ảnh quá nặng (tối đa 3 MB).');
        const ext = data.length < 16 ? '' : data.readUInt32BE(0) === 0x89504e47 ? '.png' : (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) ? '.jpg'
            : (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') ? '.webp' : '';
        if (!ext) throw new Error('File gửi kèm không phải ảnh.');
        return { ext, data };
    });
}
/** File ảnh của một góp ý, '' nếu tên không hợp lệ hoặc không có. */
function feedbackImageFile(project, id, name) {
    if (!ID_RE.test(String(id)) || !FB_IMAGE.test(String(name))) return '';
    const f = path.join(P(project).feedback, id, name);
    return fs.existsSync(f) ? f : '';
}

/** Góp ý của người xem cho một creative, KHÔNG đổi trạng thái duyệt. Góp ý không bao giờ bị xoá: không giới hạn số lượng, không có hàm xoá. */
function addFeedback(project, id, by, text, images) {
    const who = String(by || '').trim().slice(0, 60), t = String(text || '').trim().slice(0, 1000);
    if (!who) throw new Error('Nhập tên của bạn trước khi gửi.');
    const pics = feedbackImages(images);
    if (!t && !pics.length) throw new Error('Chưa viết góp ý.');
    const b = readBoard(project), cur = b.items[id] || { status: 'pending' };
    const f = { by: who, text: t, at: new Date().toISOString() };
    if (pics.length) {
        const dir = path.join(P(project).feedback, id);
        fs.mkdirSync(dir, { recursive: true });
        f.images = pics.map((x) => {
            const name = f.at.replace(/[-:]/g, '').slice(0, 15) + '-' + crypto.randomBytes(4).toString('hex') + x.ext;
            fs.writeFileSync(path.join(dir, name), x.data);
            return name;
        });
    }
    b.items[id] = Object.assign({}, cur, { feedback: (Array.isArray(cur.feedback) ? cur.feedback : []).concat([f]) });
    writeBoard(project, b);
    return f;
}

/** Đánh dấu một góp ý đã sửa xong (done = giờ), hoặc mở lại. Góp ý nhận ra bằng giờ gửi + người gửi. Nội dung giữ nguyên. */
function markFeedback(project, id, at, by, done) {
    const b = readBoard(project), cur = b.items[id];
    const list = cur && Array.isArray(cur.feedback) ? cur.feedback : [];
    const i = list.findIndex((f) => f.at === at && f.by === by);
    if (i < 0) throw new Error('Không tìm thấy góp ý này.');
    const f = Object.assign({}, list[i]);
    delete f.job;
    if (done) f.done = new Date().toISOString(); else delete f.done;
    b.items[id] = Object.assign({}, cur, { feedback: list.map((x, k) => (k === i ? f : x)) });
    writeBoard(project, b);
    return f;
}

/** Ghi kết quả của tool/AI vào board (không đè trạng thái người dùng đã duyệt, trừ khi force). */
function record(project, id, data, force = false) {
    const b = readBoard(project);
    const cur = b.items[id] || {};
    const userSet = ['approved', 'done', 'rejected', 'mixed'].includes(cur.status);
    const next = Object.assign({}, cur, data);
    if (userSet && !force && data.status) next.status = cur.status;
    if (!next.status) next.status = 'pending';
    b.items[id] = next;
    writeBoard(project, b);
}

function activeId(project) { const a = readJson(P(project).active, null); return (a && a.id) || ''; }

/** Áp dụng creative vào scene: chép vào assets/9.Levels/creatives/active.json (scene không đổi). */
function apply(project, id) {
    const c = readCreative(project, id);
    if (!c) throw new Error('Không có creative ' + id);
    if (c.build) throw new Error(id + ' là bản build có sẵn (' + c.build + '), không áp dụng vào scene được. Muốn sửa ver này thì mở nhánh git của nó.');
    if (!fs.existsSync(path.dirname(P(project).active))) throw new Error('Project chưa cài runtime Creative (assets/9.Levels/creatives). Chạy một job để data hoá trước.');
    writeJson(P(project).active, c);
    return P(project).active;
}

/** Dọn creative bị loại sang creatives/_trash/<giờ>/ (khôi phục được: chép ngược lại). */
function trashRejected(project, ids) {
    const b = readBoard(project);
    const list = ids && ids.length ? ids : Object.keys(b.items).filter((id) => statusById(project, id, b.items[id]) === 'rejected');
    if (!list.length) return { moved: 0 };
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    const dir = path.join(P(project).trash, `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`);
    fs.mkdirSync(dir, { recursive: true });
    let moved = 0;
    for (const id of list) {
        const files = [path.join(P(project).levels, id + '.json'), thumbFile(project, id)].filter((f) => f && fs.existsSync(f));
        for (const f of files) fs.renameSync(f, path.join(dir, path.basename(f)));
        if (files.length) moved++;
        if (b.items[id]) b.items[id].trashed = path.relative(project, dir).split(path.sep).join('/');
    }
    writeBoard(project, b);
    return { moved, dir };
}

/** Id đang hiện trên board (bỏ các creative đã xoá khỏi board). */
function visibleIds(project) {
    const b = readBoard(project);
    return creativeIds(project).filter((id) => !(b.items[id] || {}).hidden);
}

/** Xoá khỏi board / hiện lại: chỉ đánh dấu trong board.json, JSON + thumbnail giữ nguyên. */
function setHidden(project, ids, hidden) {
    const b = readBoard(project);
    const at = new Date().toISOString();
    let n = 0;
    for (const id of ids || []) {
        if (!ID_RE.test(id) || !readCreative(project, id)) continue;
        const cur = b.items[id] || { status: 'pending' };
        if (hidden) b.items[id] = Object.assign({}, cur, { hidden: at });
        else { b.items[id] = Object.assign({}, cur); delete b.items[id].hidden; }
        n++;
    }
    writeBoard(project, b);
    return n;
}

/** Creative này có hiện trên Board web không (còn file, chưa xoá khỏi board, dev đã bật "Hiện trên web"). */
function webVisible(project, id, board) {
    if (!ID_RE.test(String(id)) || !readCreative(project, id)) return false;
    const it = (board || readBoard(project)).items[id] || {};
    return !it.hidden && !!it.webShown;
}

/** Bật / tắt "Hiện trên web". ids = null → mọi creative đang trên board. Trả về số creative thật sự đổi. */
function setWebHidden(project, ids, hidden) {
    const b = readBoard(project);
    const at = new Date().toISOString();
    let n = 0;
    for (const id of ids || visibleIds(project)) {
        if (!ID_RE.test(id) || !readCreative(project, id)) continue;
        const cur = b.items[id] || { status: 'pending' };
        if (!cur.webShown === !!hidden) continue;
        b.items[id] = Object.assign({}, cur);
        if (hidden) delete b.items[id].webShown; else b.items[id].webShown = at;
        n++;
    }
    if (n) writeBoard(project, b);
    return n;
}

/**
 * Xoá hẳn: creatives/levels/<id>.json + thumbnail (không vào _trash, không hoàn tác).
 * Board giữ một dòng { deleted } để id không bị cấp lại, kèm góp ý của người xem (góp ý không bao giờ bị xoá). Không xoá creative gốc (baseline của hợp đồng).
 * active.json là bản chép riêng: không đụng tới (scene vẫn chạy creative đang áp dụng).
 */
function deleteCreatives(project, ids) {
    const ct = readContract(project);
    const b = readBoard(project);
    const at = new Date().toISOString();
    const deleted = [], skipped = [];
    for (const id of ids || []) {
        if (!ID_RE.test(id)) { skipped.push({ id, reason: 'id không hợp lệ' }); continue; }
        if (ct && ct.baseline === id) { skipped.push({ id, reason: 'creative gốc của hợp đồng' }); continue; }
        const files = [path.join(P(project).levels, id + '.json'), path.join(P(project).thumbs, id + '.jpg'), path.join(P(project).thumbs, id + '.png')];
        let any = false;
        for (const f of files) { if (fs.existsSync(f)) { fs.unlinkSync(f); any = true; } }
        if (!any) { skipped.push({ id, reason: 'không còn file' }); continue; }
        const fb = (b.items[id] || {}).feedback;
        b.items[id] = Object.assign({ deleted: at }, Array.isArray(fb) && fb.length ? { feedback: fb } : {});
        deleted.push(id);
    }
    writeBoard(project, b);
    return { deleted, skipped, active: deleted.includes(activeId(project)) ? activeId(project) : '' };
}

/**
 * Sửa bằng prompt: sao lưu JSON + thumbnail hiện tại của creative vào thư mục backupDir (trong .pcf/jobs/<job>/revise/)
 * và ghi một mục vào board.items[id].revisions (giữ 10 lần gần nhất) để Hoàn tác được.
 */
function backupRevision(project, id, backupDir, rev) {
    const src = path.join(P(project).levels, id + '.json');
    if (!fs.existsSync(src)) throw new Error('Không có creative ' + id);
    fs.mkdirSync(backupDir, { recursive: true });
    const rel = (f) => path.relative(project, f).split(path.sep).join('/');
    const jb = path.join(backupDir, id + '.json');
    fs.copyFileSync(src, jb);
    const th = thumbFile(project, id);
    let tb = '';
    if (th) { tb = path.join(backupDir, id + path.extname(th)); fs.copyFileSync(th, tb); }
    const b = readBoard(project);
    const cur = b.items[id] || { status: 'pending' };
    const prev = { status: cur.status || 'pending', score: cur.score, review: cur.review, error: cur.error };
    const entry = Object.assign({ at: new Date().toISOString(), backup: rel(jb), thumb: tb ? rel(tb) : '', prev, logged: true }, rev);
    b.items[id] = Object.assign({}, cur, { revisions: [...(cur.revisions || []), entry].slice(-10) });
    writeBoard(project, b);
    return entry;
}

/** Chuỗi an toàn cho tên file: bỏ dấu tiếng Việt, chỉ giữ A-Z a-z 0-9 _ - . (khoảng trắng → _). */
function safeFile(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
        .replace(/[^A-Za-z0-9_.-]+/g, '_').replace(/_+/g, '_').replace(/^[_.-]+|[_.-]+$/g, '').slice(0, 80);
}

/** "Tên khi build" của creative (dùng trong tên file Build hàng loạt). Rỗng = xoá (dùng id). Trả về tên đã làm sạch. */
function setLabel(project, id, label) {
    if (!ID_RE.test(id) || !readCreative(project, id)) throw new Error('Không có creative ' + id);
    const b = readBoard(project);
    const cur = b.items[id] || { status: 'pending' };
    const v = safeFile(label);
    const next = Object.assign({}, cur);
    if (v) next.label = v; else delete next.label;
    b.items[id] = next;
    writeBoard(project, b);
    return v;
}

/** Chép lại JSON + thumbnail đã sao lưu của một lần sửa, trả trạng thái duyệt / điểm như trước lần sửa đó. */
function restoreRevision(project, id, rev, cur) {
    const jb = path.join(project, rev.backup);
    if (!fs.existsSync(jb)) throw new Error('Mất file sao lưu ' + rev.backup + ' (đã xoá .pcf?).');
    fs.copyFileSync(jb, path.join(P(project).levels, id + '.json'));
    if (rev.thumb && fs.existsSync(path.join(project, rev.thumb))) {
        for (const ext of ['.jpg', '.png']) { const f = path.join(P(project).thumbs, id + ext); if (fs.existsSync(f)) fs.unlinkSync(f); }
        fs.mkdirSync(P(project).thumbs, { recursive: true });
        fs.copyFileSync(path.join(project, rev.thumb), path.join(P(project).thumbs, id + path.extname(rev.thumb)));
    }
    const next = Object.assign({}, cur);
    const p = rev.prev || {};
    next.status = p.status || 'pending';
    for (const k of ['score', 'review', 'error']) { if (p[k] === undefined) delete next[k]; else next[k] = p[k]; }
    delete next.revising;
    return next;
}

/** Ghi kết quả của AI (outcome, summary, need_logic…) vào lần sửa gần nhất. */
function annotateRevision(project, id, data) {
    const b = readBoard(project);
    const cur = b.items[id] || {};
    const revs = (cur.revisions || []).slice();
    if (!revs.length) return;
    revs[revs.length - 1] = Object.assign({}, revs[revs.length - 1], data);
    b.items[id] = Object.assign({}, cur, { revisions: revs });
    writeBoard(project, b);
}

/** AI không sửa được gì: trả bản cũ ngay, lần sửa vẫn nằm trong lịch sử (reverted) để người dùng thấy lý do. */
function revertRevision(project, id, data) {
    const b = readBoard(project);
    const cur = b.items[id] || {};
    const revs = (cur.revisions || []).slice();
    const rev = revs[revs.length - 1];
    if (!rev) return;
    const next = restoreRevision(project, id, rev, cur);
    revs[revs.length - 1] = Object.assign({}, rev, data, { reverted: true });
    next.revisions = revs;
    const late = (cur.human || []).filter((e) => e.at > rev.at && ['approved', 'done', 'rejected', 'pending'].includes(e.status)).pop();
    if (late) next.status = late.status;
    b.items[id] = next;
    writeBoard(project, b);
}

/** Hoàn tác lần sửa gần nhất (bỏ qua lần đã tự trả bản cũ): chép lại JSON + thumbnail đã sao lưu, trả trạng thái duyệt / điểm. */
function undoRevision(project, id) {
    const b = readBoard(project);
    const cur = b.items[id] || {};
    const revs = cur.revisions || [];
    let i = revs.length - 1;
    while (i >= 0 && revs[i].reverted) i--;
    if (i < 0) throw new Error(id + ' chưa có lần sửa nào để hoàn tác.');
    const rev = revs[i];
    const next = restoreRevision(project, id, rev, cur);
    next.revisions = revs.filter((x, k) => k !== i);
    // góp ý do lần sửa này đóng thì mở lại
    if (rev.job && Array.isArray(cur.feedback)) next.feedback = cur.feedback.map((f) => { if (f.job !== rev.job) return f; const r = Object.assign({}, f); delete r.done; delete r.job; return r; });
    b.items[id] = addEvent(next, { by: 'Dev', dev: true, at: new Date().toISOString(), status: 'undo', note: '', job: rev.job });
    writeBoard(project, b);
    return rev;
}

function validateOne(project, id, contract) {
    const c = readCreative(project, id);
    if (!c) return { errors: ['không đọc được creatives/levels/' + id + '.json (thiếu file hoặc JSON hỏng)'], warnings: [] };
    const v = validateCreative(c, contract === undefined ? readContract(project) : contract, { fileId: id });
    const s = sceneOf(project, c);
    if (s && !s.ok) { // khác nhánh là chuyện thường (mở đúng nhánh là chạy), mất file scene mới là lỗi
        const now = gitBranch(project);
        (c.branch && now && c.branch !== now ? v.warnings : v.errors).push(s.error);
    }
    return v;
}

/** Thông tin project cho panel. */
function info(project) {
    if (!isCocosProject(project)) return { ok: false, error: 'Không phải project Cocos (cần package.json và assets/): ' + project };
    const ct = readContract(project);
    const board = readBoard(project);
    const ids = creativeIds(project).filter((id) => !(board.items[id] || {}).hidden);
    const counts = { all: ids.length, pending: 0, approved: 0, done: 0, rejected: 0, error: 0 };
    for (const id of ids) { const s = (board.items[id] || {}).status || 'pending'; counts[s] = (counts[s] || 0) + 1; }
    return {
        ok: true, project, game: gameName(project), gameplay: hasGameplay(project),
        contract: ct ? { game: ct.game, genre: ct.genre || '', rules: (ct.coreRules || []).length, params: Object.values(ct.params || {}).reduce((n, s) => n + Object.keys(s || {}).length, 0), skins: Object.keys(ct.skins || {}).length, features: Object.keys(ct.features || {}).length, baseline: ct.baseline || '', check: validateContract(ct) } : null,
        runtime: runtimeStatus(project),
        counts, active: activeId(project),
        levels: listFiles(path.join(project, 'assets', '9.Levels')).filter((f) => /^level_.*\.json$/.test(path.basename(f))).length,
    };
}

module.exports = {
    P, STATUSES, TOOL_KEYS, readJson, writeJson, hasGameplay, isCocosProject, gameName, runtimeStatus, installRuntime,
    readContract, readBoard, writeBoard, creativeIds, readCreative, buildFile, runBuild, sceneOf, sceneSig, gitBranch, addScene, nextIds, thumbFile, summary, page, version, historyView, openNotes, opinions, statusOf, statusById, needsDecision, feedback, setStatus, markFixed, addFeedback, markFeedback, feedbackImageFile, record,
    activeId, apply, trashRejected, visibleIds, setHidden, webVisible, setWebHidden, deleteCreatives, validateOne, info, listFiles, backupRevision, undoRevision, annotateRevision, revertRevision, safeFile, setLabel,
    needsBuild, roundsOf, suggestRound, setRound,
};
