'use strict';
/*
 * Playable Creative Factory (process chính của editor).
 * - Giữ job AI đang chạy (đóng panel vẫn chạy), panel hỏi trạng thái qua "state".
 * - Creative Board: phân trang, thumbnail (data URL), duyệt / loại, áp dụng, chơi thử, chụp lại,
 *   build hàng loạt (một bản build playable → mỗi creative đã duyệt × mỗi mạng, core/batch.js).
 * - Creative Board bản web (web/server.js): tự bật khi mở project có creatives/, người cùng mạng LAN xem, chơi thử,
 *   duyệt rồi "Gửi cho dev"; dev được báo (Console, thông báo Windows, panel Board).
 *   Dev chọn creative nào hiện trên web (boardWeb) và tạo QR / link riêng cho từng creative (boardShare).
 * - Cầu nối cho AI: server HTTP 127.0.0.1 (token) để `node .pcf/tools/pcf.js refresh` bảo editor nhập lại asset,
 *   ghi ở <project>/.pcf/editor.json. Chỉ khi project đích chính là project đang mở trong editor.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
dropCache(); // reload extension: nạp code mới của core/ và web/, không dùng bản đang nằm trong cache
const U = require('./core/util');
const store = require('./core/store');
const popup = require('./core/popup');
const render = require('./core/render');
const sources = require('./core/sources');
const assetsDir = require('./core/assets');
const batch = require('./core/batch');
const share = require('./core/share');
const builds = require('./core/builds');
const webBoard = require('./web/server');
const character = require('./character/job');
const { Job, PHASES, validate, cleanPath, lastJob, MAX_COUNT } = require('./core/runner');

function dropCache() {
    const dir = __dirname + path.sep;
    for (const k of Object.keys(require.cache)) if (k.startsWith(dir) && k !== __filename) delete require.cache[k];
}

let job = null;
let last = null;
let selProject = '';
let task = null; // việc nền của board: chụp lại thumbnail (kind 'shoot') hoặc build hàng loạt (kind 'batch')
let bridgeSrv = null, bridgeInfo = null;
let prefill = null; // board → panel Factory ("Tạo biến thể")
let web = null, webInfo = null; // Creative Board bản web (web/server.js) của project đang mở

/** Bật server Board web cho project đang mở (khi project có creatives/). Người cùng mạng LAN mở link để duyệt. */
async function startWeb() {
    if (web) return webInfo;
    const p = editorProject();
    if (!fs.existsSync(store.P(p).root)) return null;
    const w = webBoard.create(p, { port: webBoard.DEFAULT_PORT, onLog: (l) => console.log(l), onSubmit: notifyReview, onFeedback: notifyFeedback, previewUrl: () => previewUrl(p) });
    web = w;
    try {
        webInfo = await w.listen();
        console.log('[Creative Board web] ' + webInfo.local + (webInfo.lan.length ? ' · link cho người duyệt: ' + webInfo.lan.join(' , ') : ''));
    } catch (e) {
        web = null; webInfo = null;
        console.warn('[Creative Board web] không mở được server: ' + (e && e.message || e));
    }
    return webInfo;
}
function stopWeb() { if (web) { try { web.stop(); } catch (e) { /* bỏ qua */ } } web = null; webInfo = null; }
function openWebLocal() { if (webInfo) { try { require('electron').shell.openExternal(webInfo.local); } catch (e) { /* bỏ qua */ } } }

/** Người duyệt bấm "Gửi cho dev" trên Board web: báo dev (console, thông báo hệ điều hành, panel Board). */
function notifyReview(r) {
    const msg = r.by + ' gửi duyệt: ' + r.approved.length + ' duyệt, ' + r.rejected.length + ' loại, ' + r.comments.length + ' góp ý (đã duyệt tổng ' + r.approvedTotal + ').' + (r.mixed && r.mixed.length ? ' Còn người loại nên chưa build được: ' + r.mixed.join(', ') + ' (sửa, hoặc bạn bấm Duyệt để quyết).' : '');
    console.log('[Creative Board web] ' + msg + ' ' + r.file);
    tellDev(r, 'Creative Board: có lượt duyệt mới', msg);
}

/** Người xem bấm "Gửi feedback" cho một creative. */
function notifyFeedback(f) {
    console.log('[Creative Board web] ' + f.by + ' góp ý ' + f.id + ': ' + f.text);
    try {
        const p = editorProject();
        popup.show(Object.assign({}, f, { images: (f.images || []).map((n) => store.feedbackImageFile(p, f.id, n)).filter(Boolean) }), { file: path.join(store.P(p).work, 'popup.html'), onOpen: openFeedback });
        try { Editor.Message.send('playable-creative-factory', 'web-review', { feedback: f }); } catch (e) { /* panel chưa mở */ }
        return;
    } catch (e) { console.warn('[Creative Board web] không hiện được popup: ' + (e && e.message || e)); }
    tellDev({ feedback: f }, 'Creative Board: feedback cho ' + f.id, f.by + ': ' + (f.text.slice(0, 160) || '(gửi ảnh)') + (f.images ? ' [' + f.images.length + ' ảnh]' : ''));
}

/** Bấm "Xem" trên popup: mở panel Board đúng creative đó. */
async function openFeedback(id) {
    const name = 'playable-creative-factory.board';
    const had = await Editor.Panel.has(name);
    await Editor.Panel.open(name);
    setTimeout(() => { try { Editor.Message.send('playable-creative-factory', 'web-review', { open: id }); } catch (e) { /* panel vừa đóng */ } }, had ? 100 : 2000);
}

/** Báo panel Board và hiện thông báo hệ điều hành (bấm để mở board). */
function tellDev(data, title, body) {
    try { Editor.Message.send('playable-creative-factory', 'web-review', data); } catch (e) { /* panel chưa mở */ }
    try {
        const { Notification } = require('electron');
        if (Notification && Notification.isSupported()) {
            const n = new Notification({ title, body: body + ' Bấm để mở board.' });
            n.on('click', openWebLocal);
            n.show();
        }
    } catch (e) { /* không hỗ trợ thông báo */ }
}

// "Sửa bằng prompt" trên Creative Board: hàng đợi {project, id, prompt, scope, model, effort}. Khi không có job AI / việc nền nào
// chạy, mọi mục cùng project được gom vào MỘT job sửa (một phiên AI, đỡ token), id giữ nguyên.
let reviseQueue = [];
let reviseTimer = null;
let reviseLast = null; // kết quả job sửa gần nhất (board hiện)
const DEFAULT_MODEL = 'claude-sonnet-5-5', DEFAULT_EFFORT = 'medium';
const NOTES_PROMPT = 'Sửa theo góp ý của người duyệt.';

function editorProject() {
    try { return Editor.Project.path; } catch (e) { return path.resolve(__dirname, '..', '..'); }
}
function project(p) {
    p = cleanPath(p) || selProject || editorProject();
    return path.resolve(p);
}
function isEditorProject(p) {
    try { return path.resolve(p).toLowerCase() === path.resolve(editorProject()).toLowerCase(); } catch (e) { return false; }
}
function cocosExe() {
    const p = process.execPath;
    if (process.platform === 'darwin') { const m = /^(.*\.app)\//.exec(p); if (m) return path.join(m[1], 'Contents', 'MacOS', 'CocosCreator'); }
    return p;
}

async function previewUrl(p) {
    if (!isEditorProject(p)) return '';
    let port = 7456;
    try { const q = await Editor.Message.request('server', 'query-port'); if (q) port = q; } catch (e) { /* dùng mặc định */ }
    return 'http://127.0.0.1:' + port + '/';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function refreshAssets() {
    await Editor.Message.request('asset-db', 'refresh-asset', 'db://assets');
    await sleep(2500); // chờ biên dịch script sau khi nhập lại
}

function ctxFor(p) {
    const open = isEditorProject(p);
    return {
        editorOpen: open,
        getPreview: () => previewUrl(p),
        refresh: open ? refreshAssets : null,
    };
}

/** Server cho pcf.js (AI) gọi editor: /ping, /refresh. */
function startBridge(p) {
    if (!isEditorProject(p)) return;
    const write = () => {
        try { U.writeJson(path.join(p, '.pcf', 'editor.json'), bridgeInfo); } catch (e) { /* bỏ qua */ }
    };
    if (bridgeSrv) { bridgeInfo.project = p; write(); return; }
    const token = require('crypto').randomBytes(12).toString('hex');
    bridgeSrv = http.createServer(async (req, res) => {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.searchParams.get('token') !== token) { res.writeHead(403); res.end('token'); return; }
        try {
            if (u.pathname === '/ping') { res.writeHead(200); res.end('ok'); return; }
            if (u.pathname === '/refresh') { await refreshAssets(); res.writeHead(200); res.end('db://assets'); return; }
            if (u.pathname === '/attach-loader') { const m = await attachLoaderInEditor(); res.writeHead(200); res.end(m); return; }
            res.writeHead(404); res.end('?');
        } catch (e) { res.writeHead(500); res.end(String(e && e.message || e)); }
    });
    bridgeSrv.listen(0, '127.0.0.1', async () => {
        bridgeInfo = { port: bridgeSrv.address().port, token, project: p, preview: await previewUrl(p), pid: process.pid };
        write();
    });
}

/** Gắn node Creative + CreativeLoader vào scene đang mở bằng Scene API của editor rồi lưu scene. */
async function attachLoaderInEditor() {
    await refreshAssets(); // script CreativeLoader phải được biên dịch trước
    const tree = await Editor.Message.request('scene', 'query-node-tree');
    if (!tree || !tree.uuid) throw new Error('Editor chưa mở scene nào: mở scene build (PlayScene) rồi chạy lại.');
    const find = (n, name) => { if (!n) return null; if (n.name === name) return n; for (const c of n.children || []) { const r = find(c, name); if (r) return r; } return null; };
    const has = async (n) => {
        for (const c of n.children || []) {
            const d = await Editor.Message.request('scene', 'query-node', c.uuid);
            if (d && (d.__comps__ || []).some((x) => x.type === 'CreativeLoader')) return true;
            if (await has(c)) return true;
        }
        return false;
    };
    if (await has(tree)) return 'Scene "' + tree.name + '" đã có CreativeLoader.';
    const uuid = await Editor.Message.request('scene', 'create-node', { parent: tree.uuid, name: 'Creative' });
    await Editor.Message.request('scene', 'create-component', { uuid, component: 'CreativeLoader' });
    const d = await Editor.Message.request('scene', 'query-node', uuid);
    const i = (d.__comps__ || []).findIndex((x) => x.type === 'CreativeLoader');
    if (i < 0) throw new Error('Không thêm được component CreativeLoader (script chưa biên dịch?). Thử lại sau vài giây.');
    await Editor.Message.request('scene', 'set-property', { uuid, path: '__comps__.' + i + '.source', dump: { type: 'cc.JsonAsset', value: { uuid: '8909d642-31b6-41c5-8503-55c9c2af1d01' } } });
    await Editor.Message.request('scene', 'set-property', { uuid, path: '__comps__.' + i + '.assets', dump: { type: 'cc.Prefab', value: { uuid: '5ee129c8-11bc-4cf6-ab4b-a00b02c04ee2' } } });
    // đặt trước World cho dễ nhìn (không bắt buộc: executionOrder -1000)
    const world = find(tree, 'World');
    if (world) { try { await Editor.Message.request('scene', 'set-parent', { parent: tree.uuid, uuids: [uuid], keepWorldTransform: false, index: (tree.children || []).findIndex((c) => c.uuid === world.uuid) }); } catch (e) { /* bản editor không hỗ trợ index */ } }
    await Editor.Message.request('scene', 'save-scene');
    return 'Đã gắn node Creative + CreativeLoader vào scene "' + tree.name + '" và lưu scene (qua editor).';
}

function stopBridge() {
    if (!bridgeSrv) return;
    try { bridgeSrv.close(); } catch (e) { /* bỏ qua */ }
    try { if (bridgeInfo && bridgeInfo.project) fs.unlinkSync(path.join(bridgeInfo.project, '.pcf', 'editor.json')); } catch (e) { /* bỏ qua */ }
    bridgeSrv = null; bridgeInfo = null;
}

async function version(exe) {
    if (!exe) return '';
    const r = await U.run(exe, ['--version'], { timeout: 20000 });
    return (r.out || r.err).trim().split(/\r?\n/)[0].slice(0, 80);
}

function thumbData(p, id) {
    const f = store.thumbFile(p, id);
    if (!f) return '';
    try { return 'data:image/' + (f.endsWith('.png') ? 'png' : 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64'); } catch (e) { return ''; }
}

/** Chạy một Job (Factory hoặc sửa bằng prompt). Gọi khi chắc chắn không có job đang chạy. */
function startJob(opts) {
    const p = project(opts && opts.project);
    const o = Object.assign({}, opts, { project: p, cocosPath: cocosExe() });
    if (!o.resume) {
        const errs = validate(o);
        if (errs.length) return { ok: false, error: errs.join('\n') };
    }
    selProject = p;
    startBridge(p);
    job = new Job(o, ctxFor(p));
    const j = job;
    j.run().then(() => {
        last = j.s;
        const rev = (j.o && j.o.revise) || null;
        if (rev) {
            reviseLast = { job: j.s.job, project: p, ids: rev.map((r) => r.id), status: j.s.status, error: j.s.error, warning: j.s.warning, results: (j.st && j.st.reviseResult) || {}, endedAt: Date.now() };
            // job sửa dừng / lỗi giữa chừng: bỏ cờ "đang sửa" (bản sao lưu vẫn còn, Hoàn tác được)
            if (j.s.status !== 'done') for (const r of rev) { try { const it = store.readBoard(p).items[r.id]; if (it && it.revising) store.record(p, r.id, { revising: undefined }, true); } catch (e) { /* bỏ qua */ } }
        }
        try {
            if (j.s.status === 'done') console.log('[Creative Factory] Xong job ' + j.s.job + ': ' + p);
            else if (j.s.status === 'failed') console.error('[Creative Factory] Lỗi: ' + j.s.error);
        } catch (e) { /* bỏ qua */ }
        kickRevise();
    });
    return { ok: true };
}

/** Địa chỉ MCP của Cocos trong .mcp.json: AI dựng scene qua đó. */
function cocosMcpUrl(p) {
    const s = ((U.readJson(path.join(p, '.mcp.json'), {}).mcpServers) || {})['cocos-ply-cosplaydom'];
    return s && s.url || '';
}

/** Nhân vật mới: q = {action: 'plan'|'revise'|'build'|'fix', form, note, model, effort}. Dùng chung biến job nên chỉ một job AI chạy một lúc. */
function startCharacter(q) {
    const p = editorProject();
    const error = character.validate(q);
    if (error) return { ok: false, error };
    if (job && job.s.status === 'running') return { ok: false, error: 'Đang có một job chạy. Dừng nó trước.' };
    if (task && task.running) return { ok: false, error: 'Creative Board đang chụp hoặc build, đợi xong.' };
    const mcpUrl = cocosMcpUrl(p);
    if (!mcpUrl) return { ok: false, error: 'Không thấy MCP của Cocos trong .mcp.json: AI không điều khiển được scene.' };
    job = new character.CharacterJob({ project: p, action: q.action, form: q.form, note: String(q.note || ''), model: q.model || '', effort: q.effort || '', mcpUrl });
    const j = job;
    j.run().then(() => {
        last = j.s;
        if (j.s.status === 'failed') console.error('[Creative Factory] ' + j.s.name + ': ' + j.s.error);
        else console.log('[Creative Factory] ' + j.s.name + ': ' + j.s.message);
        kickRevise();
    });
    return { ok: true };
}

/** Bắt đầu job sửa cho hàng đợi nếu đang rảnh; không thì thử lại sau. */
function kickRevise() {
    clearTimeout(reviseTimer); reviseTimer = null;
    if (!reviseQueue.length) return;
    const busy = (job && job.s.status === 'running') || (task && task.running);
    if (busy) { reviseTimer = setTimeout(kickRevise, 3000); return; }
    const p = reviseQueue[0].project;
    const items = reviseQueue.filter((r) => r.project === p);
    reviseQueue = reviseQueue.filter((r) => r.project !== p);
    const lj = lastJob(p);
    const lo = (lj && lj.opts) || {};
    const pick = (k, d) => (items.find((r) => r[k]) || {})[k] || lo[k] || d;
    const r = startJob({
        project: p, count: 0, maxRounds: 1,
        revise: items.map((x) => ({ id: x.id, prompt: x.prompt })),
        prompt: 'Sửa bằng prompt: ' + items.map((x) => x.id + ': ' + x.prompt.replace(/\s+/g, ' ').slice(0, 120)).join(' · '),
        scope: items.some((x) => x.scope === 'logic') ? 'logic' : 'data',
        model: pick('model', DEFAULT_MODEL), effort: pick('effort', DEFAULT_EFFORT),
    });
    if (!r.ok) {
        reviseLast = { job: '', project: p, ids: items.map((x) => x.id), status: 'failed', error: r.error, endedAt: Date.now() };
        try { console.error('[Creative Board] Không chạy được job sửa: ' + r.error); } catch (e) { /* bỏ qua */ }
    }
    if (reviseQueue.length) reviseTimer = setTimeout(kickRevise, 3000);
}

function reviseView(p) {
    const running = job && job.s.status === 'running' && job.o && job.o.revise ? job : null;
    const same = (x) => !p || !x || path.resolve(x).toLowerCase() === path.resolve(p).toLowerCase();
    return {
        queue: reviseQueue.filter((r) => same(r.project)).map((r) => ({ id: r.id, prompt: r.prompt })),
        running: running && same(running.o.project) ? { job: running.s.job, ids: running.o.revise.map((r) => r.id), percent: running.s.percent, phase: running.s.phaseLabel, message: running.s.message, log: running.s.logs.slice(-4) } : null,
        last: reviseLast && same(reviseLast.project) ? reviseLast : null,
        busyOther: !!(job && job.s.status === 'running' && !(job.o && job.o.revise)),
    };
}

exports.methods = {
    openPanel() { Editor.Panel.open('playable-creative-factory'); },
    openBoard() { Editor.Panel.open('playable-creative-factory.board'); },
    openCharacter() { Editor.Panel.open('playable-creative-factory.character'); },
    characterStart(q) { return startCharacter(q || {}); },
    /** Job đang chạy (của ver nào cũng được) + hồ sơ của ver đang xem. */
    characterState(branch) {
        const s = job && job.s.kind === 'character' ? job.s : null;
        const other = job && job.s.status === 'running' && !s ? 'Creative Factory đang chạy job ' + job.s.job + '.' : '';
        return { job: s ? Object.assign({}, s, { logs: s.logs.slice(-200) }) : null, other, record: branch ? character.readRecord(editorProject(), branch) : null };
    },

    /** Menu Tools → Creative Board (Web): bật server (nếu chưa), mở trình duyệt, hiện link LAN để gửi người duyệt. */
    async openWebBoard() {
        const i = await startWeb();
        if (!i) {
            try { await Editor.Dialog.warn('Không mở được Creative Board (web).', { detail: fs.existsSync(store.P(editorProject()).root) ? 'Xem Console để biết lỗi (cổng ' + webBoard.DEFAULT_PORT + ' bị chiếm?).' : 'Project chưa có creatives/: chạy Creative Factory để tạo creative trước.' }); } catch (e) { /* bỏ qua */ }
            return { ok: false };
        }
        openWebLocal();
        try {
            await Editor.Dialog.info('Creative Board (web) đang chạy', {
                detail: 'Gửi link này cho người duyệt cùng mạng LAN:\n' + (i.lan.length ? i.lan.join('\n') : '(máy này chưa có mạng LAN)') +
                    '\n\nMáy dev: ' + i.local + '\nLần đầu Windows hỏi tường lửa: chọn Cho phép (mạng Private) để máy khác vào được.',
                buttons: ['OK'],
            });
        } catch (e) { /* bỏ qua */ }
        return Object.assign({ ok: true }, i);
    },
    webBoardInfo() { return webInfo ? Object.assign({ ok: true }, webInfo) : { ok: false }; },

    getProject() { return { project: project(), editor: editorProject() }; },
    setProject(p) { selProject = cleanPath(p) || ''; return { project: project() }; },

    async env() {
        const p = project();
        const claude = U.findClaude();
        const node = U.which('node');
        const [cv, nv] = await Promise.all([version(claude), version(node)]);
        const nodeMajor = +(/v(\d+)/.exec(nv) || [0, 0])[1];
        return {
            editor: editorProject(), cocos: cocosExe(), phases: PHASES, maxCount: MAX_COUNT,
            items: [
                { key: 'claude', label: 'Claude Code CLI', ok: !!claude, detail: claude ? cv + ' · ' + claude : 'chưa cài: https://claude.com/claude-code', required: true },
                { key: 'git', label: 'git', ok: !!U.which('git'), detail: U.which('git') || 'chưa cài', required: true },
                { key: 'node', label: 'Node ≥ 22 (thumbnail, playtest)', ok: nodeMajor >= 22, detail: node ? nv + ' · ' + node : 'chưa cài', required: true },
                { key: 'browser', label: 'Edge / Chrome (thumbnail)', ok: !!U.findBrowser(), detail: U.findBrowser() || 'không thấy', required: true },
                { key: 'ffmpeg', label: 'ffmpeg (video tham khảo)', ok: !!U.findFfmpeg(p), detail: U.findFfmpeg(p) || 'chưa có: winget install Gyan.FFmpeg' },
                { key: 'python', label: 'Python ≥ 3.11 (APK / Unity tham khảo)', ok: !!U.findPython(), detail: U.findPython() || 'chưa cài' },
            ],
        };
    },

    projectInfo(p) {
        p = project(p);
        const i = store.info(p);
        i.editorOpen = isEditorProject(p);
        i.lastJob = i.ok ? lastJob(p) : null;
        i.running = !!(job && job.s.status === 'running');
        return i;
    },

    setPrefill(p) { prefill = p || null; return { ok: true }; },

    state() {
        const s = job ? job.s : last;
        const pf = prefill;
        prefill = null;
        if (!s) return { status: 'idle', prefill: pf };
        return Object.assign({}, s, { logs: s.logs.slice(-300), prefill: pf });
    },

    start(opts) {
        if (job && job.s.status === 'running') return { ok: false, error: 'Đang có một job chạy. Dừng nó trước.' };
        return startJob(opts);
    },
    stop() { if (job && job.s.status === 'running') job.stop(); return { ok: true }; },

    /** Ảnh dán từ clipboard (Ctrl+V vào ô yêu cầu) → <project>/.pcf/inbox/paste_<giờ>.<ext>, trả về đường dẫn để đính kèm. */
    savePaste(q) {
        q = q || {};
        const p = project(q.project);
        if (!store.isCocosProject(p)) return { ok: false, error: 'Chọn project game trước khi dán ảnh.' };
        const ext = /^(png|jpe?g|webp|gif)$/i.test(q.ext || '') ? q.ext.toLowerCase().replace('jpeg', 'jpg') : 'png';
        const buf = Buffer.from(String(q.data || ''), 'base64');
        if (!buf.length) return { ok: false, error: 'Clipboard không có ảnh.' };
        if (buf.length > 30 * 1048576) return { ok: false, error: 'Ảnh dán quá lớn (> 30 MB).' };
        const dir = path.join(p, '.pcf', 'inbox');
        fs.mkdirSync(dir, { recursive: true });
        const d = new Date(), pad = (n) => String(n).padStart(2, '0');
        const file = path.join(dir, `paste_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}_${Math.random().toString(36).slice(2, 6)}.${ext}`);
        fs.writeFileSync(file, buf);
        // .pcf/ không vào git (job đầu tiên cũng thêm dòng này)
        try {
            const ex = path.join(p, '.git', 'info', 'exclude');
            if (fs.existsSync(path.join(p, '.git'))) {
                const cur = fs.existsSync(ex) ? fs.readFileSync(ex, 'utf8') : '';
                if (!cur.split(/\r?\n/).includes('.pcf/')) { fs.mkdirSync(path.dirname(ex), { recursive: true }); fs.appendFileSync(ex, '\n# Creative Factory\n.pcf/\n'); }
            }
        } catch (e) { /* bỏ qua */ }
        return { ok: true, path: file };
    },

    sendRequest(text) {
        if (!(job && job.s.status === 'running')) return { ok: false, error: 'Không có job đang chạy: viết yêu cầu vào ô Prompt rồi bấm Tạo creative.' };
        const r = job.addRequest(text);
        return r ? { ok: true, n: r.n } : { ok: false, error: 'Job chưa sẵn sàng nhận yêu cầu, thử lại sau vài giây.' };
    },

    assess(f) {
        f = f || {};
        const o = {};
        for (const k of ['video', 'apk', 'unity', 'html', 'assets']) { const v = cleanPath(f[k]); if (v && fs.existsSync(v)) o[k] = v; }
        const extra = o.assets ? '\n\n**Asset cấp sẵn:** ' + assetsDir.summary(assetsDir.scan(o.assets)) + ' (AI lấy asset mới cho creative từ đây trước).' : '';
        delete o.assets;
        if (!Object.keys(o).length) return { ok: true, empty: true, markdown: sources.GUIDE + extra };
        try { const a = sources.assess(o, { ffmpeg: U.findFfmpeg(project()) }); return { ok: true, markdown: sources.toMarkdown(a) + extra }; } catch (e) { return { ok: false, error: e.message }; }
    },

    // ------------------------------------------------------------ Creative Board
    boardPage(q) {
        q = q || {};
        const p = project(q.project);
        if (!store.isCocosProject(p)) return { ok: false, error: 'Không phải project Cocos: ' + p };
        const pg = store.page(p, q);
        const links = share.states(p);
        for (const it of pg.items) { it.thumbUrl = it.thumb && !q.noThumb ? thumbData(p, it.id) : ''; it.share = links[it.id] || ''; }
        return Object.assign({ ok: true, now: new Date().toISOString(), project: p, editorOpen: isEditorProject(p), task: task ? taskView() : null, revise: reviseView(p), running: !!(job && job.s.status === 'running'), runningJob: job && job.s.status === 'running' ? job.s.job : '' }, pg);
    },

    boardCreative(q) {
        const p = project(q && q.project);
        const id = q && q.id;
        const now = new Date().toISOString();
        const c = store.readCreative(p, id);
        if (!c) return { ok: false, error: 'Không có creative ' + id };
        const b = store.readBoard(p).items[id] || {};
        const v = store.validateOne(p, id);
        const ct = store.readContract(p);
        return { ok: true, now, id, json: c, board: b, status: store.statusOf(b, store.version(c, b)), opinions: store.opinions(b, store.version(c, b)), history: store.historyView(b, store.version(c, b)), notes: store.openNotes(b), validation: v, thumbUrl: thumbData(p, id), baseline: !!(ct && ct.baseline === id), active: store.activeId(p) === id, file: path.join(store.P(p).levels, id + '.json') };
    },

    boardSet(q) {
        const p = project(q && q.project);
        try { const n = store.setStatus(p, q.ids || [], q.status, q.note); return { ok: true, n }; } catch (e) { return { ok: false, error: e.message }; }
    },

    /** Góp ý: đánh dấu đã sửa xong / mở lại (không có lệnh xoá góp ý). */
    boardFeedbackDone(q) {
        try { return { ok: true, item: store.markFeedback(project(q && q.project), q.id, q.at, q.by, !!q.done) }; } catch (e) { return { ok: false, error: e.message }; }
    },

    boardComment(q) {
        const p = project(q && q.project);
        try {
            const { done } = store.feedback(p, 'Dev', [{ id: q.id, status: 'comment', note: q.note }], true);
            return done.length ? { ok: true } : { ok: false, error: 'Không lưu được góp ý cho ' + q.id };
        } catch (e) { return { ok: false, error: e.message }; }
    },

    boardFixed(q) {
        const p = project(q && q.project);
        try { return { ok: true, n: store.markFixed(p, q.ids || [], { note: String(q.note || '').slice(0, 1000), seen: q.seen }) }; } catch (e) { return { ok: false, error: e.message }; }
    },

    async boardApply(q) {
        const p = project(q && q.project);
        try {
            const f = store.apply(p, q.id);
            if (isEditorProject(p)) { try { await Editor.Message.request('asset-db', 'refresh-asset', 'db://assets/9.Levels/creatives/active.json'); } catch (e) { /* bỏ qua */ } }
            return { ok: true, file: f };
        } catch (e) { return { ok: false, error: e.message }; }
    },

    async boardPlay(q) {
        const p = project(q && q.project);
        const wi = isEditorProject(p) ? await startWeb() : null;
        const r = await render.play(p, q.id, { previewUrl: await previewUrl(p), cocosPath: cocosExe(), webUrl: wi ? wi.local : '', auto: !!q.auto });
        return r && r.ok ? { ok: true } : { ok: false, error: (r && (r.error || (r.results && JSON.stringify(r.results)))) || 'Không mở được' };
    },

    /** "Thêm ver từ scene": tạo creative chạy theo scene đang mở trong editor, gắn với nhánh git hiện tại. */
    async boardAddScene(q) {
        const p = project(q && q.project);
        if (!isEditorProject(p)) return { ok: false, error: 'Chỉ thêm được cho project đang mở trong Cocos Creator.' };
        try {
            const uuid = ((await Editor.Message.request('scene', 'query-node-tree')) || {}).uuid;
            const url = uuid ? await Editor.Message.request('asset-db', 'query-url', uuid) : '';
            if (!url || !/\.scene$/.test(url)) return { ok: false, error: 'Hãy mở và lưu scene của ver trước (vd PlayScene).' };
            return Object.assign({ ok: true }, store.addScene(p, { scene: url, name: q && q.name }));
        } catch (e) { return { ok: false, error: e.message }; }
    },

    boardTrash(q) {
        const p = project(q && q.project);
        try { return Object.assign({ ok: true }, store.trashRejected(p, q && q.ids)); } catch (e) { return { ok: false, error: e.message }; }
    },

    /** Xoá khỏi board (q.hidden = true, file giữ nguyên) hoặc hiện lại (q.hidden = false). */
    boardHide(q) {
        const p = project(q && q.project);
        try { return { ok: true, n: store.setHidden(p, (q && q.ids) || [], q.hidden !== false) }; } catch (e) { return { ok: false, error: e.message }; }
    },

    /** "Hiện trên web": q = {project, ids | all: true, show}. Server web đọc board.json mỗi lần nên có tác dụng ngay. */
    boardWeb(q) {
        q = q || {};
        const p = project(q.project);
        try { return { ok: true, n: store.setWebHidden(p, q.all ? null : q.ids || [], !q.show) }; } catch (e) { return { ok: false, error: e.message }; }
    },

    /** Link riêng + QR của một creative: q = {project, id, action: 'open' | 'renew' | 'off'}. */
    async boardShare(q) {
        q = q || {};
        const p = project(q.project);
        if (!isEditorProject(p)) return { ok: false, error: 'Link riêng chỉ tạo được cho project đang mở trong editor (Board web chạy theo project đó).' };
        if (!(await startWeb())) return { ok: false, error: 'Board web chưa chạy: đợi vài giây rồi thử lại, vẫn lỗi thì xem Console.' };
        try { return Object.assign({ ok: true }, await web.share(q.id, q.action)); } catch (e) { return { ok: false, error: e.message }; }
    },

    /** Xoá hẳn JSON + thumbnail của creative (không hoàn tác). */
    boardDelete(q) {
        if (task && task.running) return { ok: false, error: 'Đang chụp / build hàng loạt, đợi xong rồi xoá.' };
        const p = project(q && q.project);
        try { return Object.assign({ ok: true }, store.deleteCreatives(p, (q && q.ids) || [])); } catch (e) { return { ok: false, error: e.message }; }
    },

    /** Chụp lại thumbnail (nền): which = 'missing' | 'all' | [ids]. */
    boardRender(q) {
        if (task && task.running) return { ok: false, error: task.kind === 'batch' ? 'Đang build hàng loạt, đợi xong.' : 'Đang chụp, đợi xong.' };
        if (job && job.s.status === 'running') return { ok: false, error: 'Job AI đang chạy, đợi xong rồi chụp lại.' };
        const p = project(q && q.project);
        let ids = Array.isArray(q.which) ? q.which : store.visibleIds(p);
        if (q.which === 'missing') ids = ids.filter((id) => !store.thumbFile(p, id));
        if (!ids.length) return { ok: true, n: 0 };
        task = { kind: 'shoot', running: true, total: ids.length, done: 0, ok: 0, logs: [], error: '', startedAt: Date.now() };
        const t = task;
        (async () => {
            try {
                const r = await render.thumbs(p, ids, {
                    previewUrl: await previewUrl(p), cocosPath: cocosExe(), webUrl: ((isEditorProject(p) && await startWeb()) || {}).local || '',
                    onLog: (l) => { t.logs.push(l); if (/^\s*(OK|LỖI)\s/.test(l)) t.done++; },
                });
                if (r.error) t.error = r.error;
                for (const [id, x] of Object.entries(r.results || {})) {
                    if (x.ok) t.ok++;
                    const b = store.readBoard(p).items[id] || {};
                    if (!x.ok) store.record(p, id, { status: 'error', error: 'Chụp: ' + (x.errors || []).slice(0, 2).join('; ') });
                    else if (b.status === 'error' && /^Chụp/.test(b.error || '')) store.record(p, id, { status: 'pending', error: '' }, true);
                    else if (!x.applied) store.record(p, id, { error: 'Creative không được áp dụng khi chạy (thiếu CreativeLoader?)' });
                }
            } catch (e) { t.error = String(e && e.message || e); }
            t.running = false;
            t.endedAt = Date.now();
        })();
        return { ok: true, n: ids.length };
    },

    boardTask() { return task ? taskView() : null; },

    /** "Tên khi build" (tên file Build hàng loạt). q = {project, id, label} */
    boardLabel(q) {
        const p = project(q && q.project);
        try { return { ok: true, label: store.setLabel(p, q.id, q.label) }; } catch (e) { return { ok: false, error: e.message }; }
    },

    /** Xếp đợt (V1, V2…; rỗng = bỏ đợt). q = {project, ids, round} */
    boardRound(q) {
        const p = project(q && q.project);
        try { return Object.assign({ ok: true }, store.setRound(p, q.ids || [], q.round)); } catch (e) { return { ok: false, error: e.message }; }
    },

    /** Đánh dấu / bỏ đánh dấu đã build cho bản đã giao từ trước. q = {project, ids, on, round} */
    boardMarkBuilt(q) {
        const p = project(q && q.project);
        try {
            const round = store.safeFile(q.round);
            const n = builds.mark(p, q.ids || [], !!q.on, round);
            if (q.on && round) store.setRound(p, q.ids || [], round, true);
            return { ok: true, n };
        } catch (e) { return { ok: false, error: e.message }; }
    },

    // ------------------------------------------------------------ Sửa bằng prompt
    /** q = {project, id, prompt, scope?, model?, effort?}: thêm vào hàng đợi (id đã có trong hàng đợi thì thay prompt). */
    boardRevise(q) {
        q = q || {};
        const p = project(q.project);
        const board = store.readBoard(p);
        const ask = String(q.prompt || '').trim();
        const wanted = Array.isArray(q.ids) ? q.ids.map(String) : [String(q.id || '')];
        const missing = wanted.find((id) => !store.readCreative(p, id));
        if (missing !== undefined) return { ok: false, error: 'Không có creative ' + missing };
        const ids = ask ? wanted : wanted.filter((id) => store.openNotes(board.items[id] || {}).length);
        if (!ids.length) return { ok: false, error: 'Chưa nhập yêu cầu sửa và không có góp ý nào chưa xử lý.' };
        if (!store.readContract(p)) return { ok: false, error: 'Project chưa data hoá (thiếu creatives/contract.json).' };
        const running = job && job.s.status === 'running' && job.o && job.o.revise && job.o.revise.some((r) => ids.includes(r.id));
        let replaced = false;
        for (const id of ids) {
            const item = { project: p, id, prompt: ask || NOTES_PROMPT, scope: q.scope === 'logic' ? 'logic' : 'data', model: String(q.model || ''), effort: String(q.effort || '') };
            const i = reviseQueue.findIndex((r) => r.project === p && r.id === id);
            if (i >= 0) { reviseQueue[i] = item; replaced = true; } else reviseQueue.push(item);
        }
        const busy = (job && job.s.status === 'running') || (task && task.running);
        kickRevise();
        return { ok: true, n: ids.length, queued: !!busy, again: !!running, replaced, revise: reviseView(p) };
    },

    boardReviseState(q) { return reviseView(project(q && q.project)); },

    boardReviseCancel(q) {
        const p = project(q && q.project);
        const n = reviseQueue.length;
        reviseQueue = reviseQueue.filter((r) => !(r.project === p && r.id === (q && q.id)));
        return { ok: true, removed: n - reviseQueue.length, revise: reviseView(p) };
    },

    /** Hoàn tác lần sửa gần nhất của một creative (chép lại JSON + thumbnail đã sao lưu). */
    async boardReviseUndo(q) {
        const p = project(q && q.project);
        const id = q && q.id;
        if (job && job.s.status === 'running' && job.o && job.o.revise && job.o.revise.some((r) => r.id === id)) return { ok: false, error: id + ' đang được sửa: dừng job trước.' };
        try {
            const rev = store.undoRevision(p, id);
            if (store.activeId(p) === id) {
                try { store.apply(p, id); if (isEditorProject(p)) await Editor.Message.request('asset-db', 'refresh-asset', 'db://assets/9.Levels/creatives/active.json'); } catch (e) { /* bỏ qua */ }
            }
            return { ok: true, rev };
        } catch (e) { return { ok: false, error: e.message }; }
    },

    // ------------------------------------------------------------ Build hàng loạt
    /** Kiểm bản build gốc + creative sẽ xuất. q: {project, from?, ids?, show?, round?, out?} */
    boardBatchCheck(q) {
        q = q || {};
        const p = project(q.project);
        try { return Object.assign({ editorOpen: isEditorProject(p) }, batch.check(p, { from: cleanPath(q.from), ids: q.ids, show: q.show, round: q.round, out: cleanPath(q.out), pattern: q.pattern, mode: q.mode, cocosPath: cocosExe() })); } catch (e) { return { ok: false, errors: [{ code: 'x', msg: e.message }], warnings: [] }; }
    },

    /** Chạy nền: q = {project, from, ids?, channels?, out?}. Tiến độ qua board-task (kind 'batch'). */
    boardBatchRun(q) {
        q = q || {};
        if (task && task.running) return { ok: false, error: task.kind === 'batch' ? 'Đang build hàng loạt, đợi xong.' : 'Đang chụp thumbnail, đợi xong.' };
        const p = project(q.project);
        const o = { from: cleanPath(q.from), ids: q.ids, round: q.round, channels: q.channels, out: cleanPath(q.out), pattern: q.pattern, mode: q.mode, cocosPath: cocosExe() };
        const ck = batch.check(p, o);
        if (!ck.ok) return { ok: false, error: ck.errors.map((e) => e.msg).join(' · ') };
        if (job && job.s.status === 'running' && ck.mode !== 'single') return { ok: false, error: 'Job AI đang chạy (có thể đang sửa file): đợi xong rồi build.' };
        const nCh = q.channels && q.channels.length ? ck.channels.filter((c) => q.channels.includes(c)).length : ck.channels.length;
        task = { kind: 'batch', mode: ck.mode, phase: '', running: true, total: ck.ids.length * nCh, done: 0, ok: 0, logs: [], error: '', out: ck.out, startedAt: Date.now() };
        const t = task;
        (async () => {
            try {
                const r = await batch.run(p, Object.assign({}, o, {
                    onLog: (l) => { t.logs.push(l); try { console.log('[Creative Board] ' + l); } catch (e) { /* bỏ qua */ } },
                    onProgress: (d) => { t.done = d; },
                    onPhase: (x) => { t.phase = x; },
                    onSpawn: (c) => { t.child = c; },
                    shouldStop: () => t.stop,
                }));
                t.ok = r.written;
                if (r.open) t.out = r.open;
                if (!r.ok) t.error = r.failed.length + ' file lỗi: ' + r.failed.slice(0, 3).map((x) => x.channel + ' ' + x.id + ' (' + x.error + ')').join(', ');
            } catch (e) { t.error = String(e && e.message || e); }
            t.running = false;
            t.endedAt = Date.now();
        })();
        return { ok: true, total: t.total, out: ck.out };
    },

    boardBatchStop() {
        if (task && task.running && task.kind === 'batch') {
            task.stop = true;
            if (task.child && task.child.pid) { try { U.killTree(task.child.pid); } catch (e) { /* bỏ qua */ } }
        }
        return { ok: true };
    },

    /** Chép runtime Creative mới (CreativeLoader v2…) vào project rồi cho editor nhập lại. */
    async boardUpdateRuntime(q) {
        const p = project(q && q.project);
        try {
            const w = store.installRuntime(p);
            if (w.length && isEditorProject(p)) { try { await refreshAssets(); } catch (e) { /* bỏ qua */ } }
            return { ok: true, written: w, runtime: store.runtimeStatus(p) };
        } catch (e) { return { ok: false, error: e.message }; }
    },

    openBuildPanel() {
        try { Editor.Message.send('builder', 'open', 'default'); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
    },

    openPath(p) {
        p = cleanPath(p);
        if (!p || !fs.existsSync(p)) return { ok: false };
        try { require('electron').shell.openPath(p); return { ok: true }; } catch (e) { return { ok: false, error: e.message }; }
    },
};

function taskView() { return { kind: task.kind, mode: task.mode || '', phase: task.phase || '', running: task.running, total: task.total, done: task.done, ok: task.ok, error: task.error, out: task.out || '', log: task.logs.slice(-6), startedAt: task.startedAt }; }

exports.load = function () {
    selProject = '';
    setTimeout(() => { startWeb().catch(() => { /* bỏ qua */ }); }, 2000); // Board web luôn sẵn khi mở project có creative
};
exports.unload = function () {
    if (job && job.s.status === 'running') job.stop();
    clearTimeout(reviseTimer); reviseQueue = [];
    stopBridge();
    stopWeb();
    try { popup.close(); } catch (e) { /* bỏ qua */ }
    dropCache(); delete require.cache[__filename];
};
