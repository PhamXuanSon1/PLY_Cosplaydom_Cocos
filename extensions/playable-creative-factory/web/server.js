#!/usr/bin/env node
'use strict';
/*
 * Creative Board bản web: server chạy trên máy dev, người cùng mạng LAN mở link để xem, chơi thử và duyệt creative.
 *
 *   - Danh sách / thumbnail đọc chung creatives/ với Creative Board trong editor (core/store).
 *   - Chơi thử: phục vụ build/web-mobile, chèn <script id="pcf-creative"> của creative vào index.html
 *     (cùng cách Build hàng loạt chèn vào bản playable), nên một bản build dùng cho mọi creative.
 *   - Người duyệt chọn Duyệt / Loại (nháp trên trình duyệt của họ) rồi bấm "Gửi cho dev":
 *     trạng thái ghi vào creatives/board.json, lượt gửi lưu ở creatives/reviews/<giờ>_<tên>.json, dev được báo.
 *   - Chỉ máy dev (mở bằng localhost) thấy khu Dev: các lượt gửi, Build hàng loạt các bản đã duyệt (core/batch).
 *
 * Trong editor: extension tự bật server khi mở project có creatives/ (menu Tools → Creative Board (Web)).
 * Ngoài editor:  node extensions/playable-creative-factory/web/server.js [--project <game>] [--port 7710]
 * Không phụ thuộc editor, không cần npm install.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const os = require('os');
const store = require('../core/store');
const batch = require('../core/batch');

const PAGE = path.join(__dirname, 'board.html');
const DEFAULT_PORT = 7710;
const MAX_BODY = 1 << 20;
const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
    '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.cconb': 'application/octet-stream', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
/** PlayableSDK giả cho bản chơi thử: báo về board khi bấm CTA / hết game; hàm khác không làm gì. */
const SDK_STUB = '<script id="pcf-web-sdk">(function(){var post=function(t){try{parent.postMessage({pcf:t},"*")}catch(e){}};' +
    'var base={channel:"Preview",download:function(){post("cta")},game_end:function(){post("end")},game_start:function(){}};' +
    'window.PlayableSDK=typeof Proxy=="function"?new Proxy(base,{get:function(o,k){return k in o?o[k]:(typeof k!="string"||k=="then"||k=="toJSON")?undefined:function(){}}}):base;})();</script>';

function isLoopback(req) {
    const a = (req.socket && req.socket.remoteAddress) || '';
    return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

function lanIps() {
    const out = [];
    for (const list of Object.values(os.networkInterfaces())) {
        for (const n of list || []) if (n && n.family === 'IPv4' && !n.internal) out.push(n.address);
    }
    return out;
}

function slug(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'nguoi-duyet'; }
function stamp(d = new Date()) { const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; }

/**
 * Tạo server Board web.
 * @param {string} project thư mục project game
 * @param {{port?:number, host?:string, onSubmit?:(r:object)=>void, onLog?:(l:string)=>void}} opts
 */
function create(project, opts = {}) {
    project = path.resolve(project);
    const P = store.P(project);
    const webDir = path.join(project, 'build', 'web-mobile');
    const reviewsDir = path.join(P.root, 'reviews');
    const log = opts.onLog || (() => {});
    let job = null; // build hàng loạt đang chạy

    // ---- bản chơi thử: build/web-mobile có cũ hơn assets/ không (cache 15 s) ----
    let buildCache = { t: 0, v: null };
    function buildInfo() {
        if (Date.now() - buildCache.t < 15000 && buildCache.v) return buildCache.v;
        const idx = path.join(webDir, 'index.html');
        let v;
        try {
            const builtAt = fs.statSync(idx).mtimeMs;
            const skip = /[\\/]9\.Levels[\\/]creatives[\\/]active\.json(\.meta)?$/i;
            let newest = 0, file = '';
            for (const r of store.listFiles(path.join(project, 'assets'))) {
                const f = path.join(project, 'assets', r);
                if (skip.test(f)) continue;
                try { const m = fs.statSync(f).mtimeMs; if (m > newest) { newest = m; file = r; } } catch (e) { /* bỏ qua */ }
            }
            v = { ok: true, builtAt, stale: newest > builtAt + 5000, staleFile: newest > builtAt + 5000 ? 'assets/' + file : '', staleAt: newest };
        } catch (e) {
            v = { ok: false, error: 'Chưa có bản build web-mobile (build/web-mobile/index.html). Dev build Web Mobile một lần ở Build panel.' };
        }
        buildCache = { t: Date.now(), v };
        return v;
    }

    function allItems() {
        const first = store.page(project, { size: 200, page: 1, sort: 'old' });
        let items = first.items;
        for (let pg = 2; pg <= first.pages; pg++) items = items.concat(store.page(project, { size: 200, page: pg, sort: 'old' }).items);
        return { meta: first, items };
    }

    // ---- HTTP helpers ----
    function send(res, code, body, type = 'text/plain; charset=utf-8', extra = {}) {
        res.writeHead(code, Object.assign({ 'Content-Type': type, 'Cache-Control': 'no-cache' }, extra));
        res.end(body);
    }
    function json(res, o, code = 200) { send(res, code, JSON.stringify(o), 'application/json; charset=utf-8'); }
    function readBody(req) {
        return new Promise((resolve, reject) => {
            let n = 0; const chunks = [];
            req.on('data', (d) => { n += d.length; if (n > MAX_BODY) { reject(new Error('Dữ liệu quá lớn')); req.destroy(); } else chunks.push(d); });
            req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('JSON không hợp lệ')); } });
            req.on('error', reject);
        });
    }
    function sendFile(req, res, file, transform) {
        let st;
        try { st = fs.statSync(file); } catch (e) { send(res, 404, 'Không có file'); return; }
        if (!st.isFile()) { send(res, 404, 'Không có file'); return; }
        const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
        const lm = new Date(Math.floor(st.mtimeMs / 1000) * 1000).toUTCString();
        if (!transform) {
            const ims = req.headers['if-modified-since'];
            if (ims && ims === lm) { res.writeHead(304, { 'Last-Modified': lm, 'Cache-Control': 'no-cache' }); res.end(); return; }
            res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Last-Modified': lm, 'Cache-Control': 'no-cache' });
            fs.createReadStream(file).pipe(res);
            return;
        }
        send(res, 200, transform(fs.readFileSync(file, 'utf8')), type);
    }
    /** Đường dẫn con nằm trong dir (chặn ../). */
    function inside(dir, rel) {
        const f = path.resolve(dir, '.' + path.sep + decodeURIComponent(rel).replace(/\\/g, '/'));
        return f.toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep) ? f : '';
    }

    // ---- lượt gửi duyệt ----
    function submit(body) {
        const reviewer = String(body.reviewer || '').trim().slice(0, 60);
        if (!reviewer) throw new Error('Nhập tên người duyệt trước khi gửi.');
        const list = Array.isArray(body.decisions) ? body.decisions : [];
        const known = new Set(store.creativeIds(project));
        const at = new Date().toISOString();
        const b = store.readBoard(project);
        const done = [];
        for (const d of list) {
            const id = String(d && d.id || '');
            const status = d && d.status;
            if (!known.has(id) || (status !== 'approved' && status !== 'rejected')) continue;
            const note = String(d.note || '').trim().slice(0, 1000);
            const cur = b.items[id] || {};
            const next = Object.assign({}, cur, { status, at, by: reviewer });
            if (note) next.note = reviewer + ': ' + note;
            delete next.error;
            next.human = (Array.isArray(cur.human) ? cur.human : []).concat([{ by: reviewer, status, note, at }]).slice(-10);
            b.items[id] = next;
            done.push({ id, status, note });
        }
        if (!done.length) throw new Error('Chưa chọn Duyệt / Loại creative nào.');
        store.writeBoard(project, b);
        const rec = {
            at, by: reviewer, game: store.gameName(project),
            approved: done.filter((d) => d.status === 'approved').map((d) => d.id),
            rejected: done.filter((d) => d.status === 'rejected').map((d) => d.id),
            notes: done.filter((d) => d.note).map((d) => ({ id: d.id, status: d.status, note: d.note })),
            approvedTotal: batch.approvedIds(project).length,
        };
        fs.mkdirSync(reviewsDir, { recursive: true });
        const file = path.join(reviewsDir, stamp(new Date(at)) + '_' + slug(reviewer) + '.json');
        fs.writeFileSync(file, JSON.stringify(rec, null, 2) + '\n');
        rec.file = path.relative(project, file).split(path.sep).join('/');
        log(`[Board web] ${reviewer} gửi duyệt: ${rec.approved.length} duyệt, ${rec.rejected.length} loại → ${rec.file}`);
        try { if (opts.onSubmit) opts.onSubmit(rec); } catch (e) { /* bỏ qua */ }
        return rec;
    }

    function reviews(limit = 30) {
        let names = [];
        try { names = fs.readdirSync(reviewsDir).filter((n) => n.endsWith('.json')).sort().reverse().slice(0, limit); } catch (e) { return []; }
        return names.map((n) => Object.assign({ file: n }, store.readJson(path.join(reviewsDir, n), {})));
    }

    // ---- build hàng loạt (chỉ máy dev) ----
    function batchView() {
        if (!job) return { running: false };
        return { running: job.running, done: job.done, total: job.total, error: job.error, out: job.out ? path.relative(project, job.out).split(path.sep).join('/') : '', written: job.written, log: job.logs.slice(-12), endedAt: job.endedAt || 0 };
    }
    function startBatch() {
        if (job && job.running) throw new Error('Build hàng loạt đang chạy.');
        const ck = batch.check(project, {});
        if (!ck.ok) throw new Error(ck.errors.map((e) => e.msg).join('\n'));
        job = { running: true, done: 0, total: ck.total, error: '', out: ck.out, written: 0, logs: [] };
        const j = job;
        (async () => {
            try {
                const r = await batch.run(project, { onLog: (l) => { j.logs.push(l); log('[Board web] ' + l); }, onProgress: (d, t) => { j.done = d; j.total = t; } });
                j.written = r.written; j.out = r.out;
                if (!r.ok) j.error = r.failed.length + ' file lỗi (xem log).';
            } catch (e) { j.error = String(e && e.message || e); }
            j.running = false; j.endedAt = Date.now();
        })();
        return batchView();
    }

    async function handle(req, res) {
        const u = new URL(req.url, 'http://x');
        const p = u.pathname;
        const dev = isLoopback(req);

        if (p === '/' || p === '/index.html') { sendFile(req, res, PAGE, (s) => s); return; }

        if (p === '/api/info') {
            const b = buildInfo();
            json(res, { game: store.gameName(project), dev, build: b, lan: lanIps().map((ip) => 'http://' + ip + ':' + port()), batchRunning: !!(job && job.running) });
            return;
        }
        if (p === '/api/list') {
            const { meta, items } = allItems();
            const bi = store.readBoard(project).items;
            json(res, {
                game: meta.game, counts: meta.counts, active: meta.active,
                items: items.map((s) => ({
                    id: s.id, name: s.name, own: !!store.buildFile(project, store.readCreative(project, s.id)), tags: s.tags, notes: s.notes, baseline: s.baseline, status: s.status, score: s.score,
                    review: s.review, error: s.error, note: s.note, at: s.at, job: s.job, thumb: s.thumb ? '/thumbs/' + s.id + '?v=' + Math.round(s.thumbMtime) : '',
                    by: (bi[s.id] || {}).by || '',
                })),
            });
            return;
        }
        if (p.startsWith('/thumbs/')) {
            const id = p.slice(8);
            const f = /^c\d{4,}$/.test(id) ? store.thumbFile(project, id) : '';
            if (!f) { send(res, 404, 'Không có thumbnail'); return; }
            sendFile(req, res, f);
            return;
        }
        if (p === '/play' || p === '/play/' || p === '/play/index.html') {
            if (p === '/play') { res.writeHead(302, { Location: '/play/' + u.search }); res.end(); return; }
            const id = u.searchParams.get('id') || '';
            const c = /^c\d{4,}$/.test(id) ? store.readCreative(project, id) : null;
            if (!c) { send(res, 404, 'Không có creative ' + id); return; }
            const own = store.buildFile(project, c);
            if (own) { sendFile(req, res, own); return; } // ver có bản build riêng: chạy đúng file đó
            if (!buildInfo().ok) { send(res, 503, buildInfo().error); return; }
            sendFile(req, res, path.join(webDir, 'index.html'), (html) => batch.injectHtml(html, SDK_STUB + batch.scriptTag(c)));
            return;
        }
        if (p.startsWith('/play/')) {
            const f = inside(webDir, p.slice(6));
            if (!f) { send(res, 403, 'Đường dẫn không hợp lệ'); return; }
            sendFile(req, res, f);
            return;
        }
        if (p === '/api/submit' && req.method === 'POST') {
            try { json(res, Object.assign({ ok: true }, submit(await readBody(req)))); } catch (e) { json(res, { ok: false, error: e.message }, 400); }
            return;
        }
        if (p === '/api/reviews') {
            if (!dev) { json(res, { ok: false, error: 'Chỉ máy dev' }, 403); return; }
            json(res, { ok: true, items: reviews() });
            return;
        }
        if (p === '/api/batch/check') {
            if (!dev) { json(res, { ok: false, error: 'Chỉ máy dev' }, 403); return; }
            const ck = batch.check(project, {});
            json(res, { ok: ck.ok, from: ck.from ? path.relative(project, ck.from).split(path.sep).join('/') : '', builtAt: ck.builtAt, channels: ck.channels, ids: ck.ids, skipped: ck.skipped, errors: ck.errors.map((e) => e.msg), warnings: ck.warnings, out: path.relative(project, ck.out).split(path.sep).join('/'), total: ck.total });
            return;
        }
        if (p === '/api/batch') {
            if (!dev) { json(res, { ok: false, error: 'Chỉ máy dev' }, 403); return; }
            if (req.method === 'POST') { try { json(res, Object.assign({ ok: true }, startBatch())); } catch (e) { json(res, { ok: false, error: e.message }, 400); } return; }
            json(res, Object.assign({ ok: true }, batchView()));
            return;
        }
        send(res, 404, 'Không có trang này');
    }

    const server = http.createServer((req, res) => {
        handle(req, res).catch((e) => { try { send(res, 500, String(e && e.stack || e)); } catch (x) { /* đã gửi */ } });
    });
    let boundPort = 0;
    function port() { return boundPort; }

    /** Nghe cổng (bận thì thử cổng kế tiếp, tối đa 10 lần). */
    function listen() {
        const want = +opts.port || DEFAULT_PORT;
        return new Promise((resolve, reject) => {
            let tries = 0;
            const tryPort = (pt) => {
                server.once('error', (e) => {
                    if (e.code === 'EADDRINUSE' && tries++ < 10) tryPort(pt + 1);
                    else reject(e);
                });
                server.listen(pt, opts.host || '0.0.0.0', () => {
                    boundPort = server.address().port;
                    server.removeAllListeners('error');
                    server.on('error', (e) => log('[Board web] lỗi server: ' + e.message));
                    const info = { port: boundPort, local: 'http://localhost:' + boundPort + '/', lan: lanIps().map((ip) => 'http://' + ip + ':' + boundPort + '/'), project, pid: process.pid };
                    try { store.writeJson(path.join(project, '.pcf', 'web.json'), info); } catch (e) { /* bỏ qua */ }
                    resolve(info);
                });
            };
            tryPort(want);
        });
    }

    function stop() {
        try { server.close(); } catch (e) { /* bỏ qua */ }
        try { fs.unlinkSync(path.join(project, '.pcf', 'web.json')); } catch (e) { /* bỏ qua */ }
    }

    return { listen, stop, port, server, project };
}

module.exports = { create, lanIps, DEFAULT_PORT };

if (require.main === module) {
    const argv = process.argv.slice(2);
    const get = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
    const project = path.resolve(get('--project', path.join(__dirname, '..', '..', '..')));
    if (!store.isCocosProject(project)) { console.error('Không phải project Cocos: ' + project + ' (dùng --project <thư mục game>)'); process.exit(1); }
    const w = create(project, { port: +get('--port', DEFAULT_PORT), onLog: (l) => console.log(l) });
    w.listen().then((info) => {
        console.log('Creative Board (web) của ' + store.gameName(project));
        console.log('  Máy này:      ' + info.local);
        for (const l of info.lan) console.log('  Trong mạng LAN: ' + l);
        console.log('Gửi link LAN cho người duyệt. Ctrl+C để tắt.');
    }).catch((e) => { console.error('Không mở được server: ' + e.message); process.exit(1); });
    process.on('SIGINT', () => { w.stop(); process.exit(0); });
}
