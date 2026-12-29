#!/usr/bin/env node
'use strict';
/*
 * Creative Board bản web: server chạy trên máy dev, người cùng mạng LAN mở link để xem, chơi thử và duyệt creative.
 *
 *   - Danh sách / thumbnail đọc chung creatives/ với Creative Board trong editor (core/store).
 *   - Chơi thử: phục vụ build/web-mobile, chèn <script id="pcf-creative"> của creative vào index.html
 *     (cùng cách Build hàng loạt chèn vào bản playable), nên một bản build dùng cho mọi creative.
 *     Trên máy tính trang nhúng ply-preview (extensions/ply-preview, đường dẫn /ply/): đủ thiết bị, nhật ký, kiểm tra CTA, QR.
 *     Không có ply-preview (hoặc trên điện thoại) thì chạy thẳng /play/?id=.
 *     Creative chạy theo scene / có bản build riêng cũng chơi trong ply-preview (plyPage).
 *   - Người duyệt chọn Duyệt / Loại (nháp trên trình duyệt của họ) rồi bấm "Gửi cho dev":
 *     trạng thái ghi vào creatives/board.json, lượt gửi lưu ở creatives/reviews/<giờ>_<tên>.json, dev được báo.
 *   - Creative chạy theo scene (store.sceneOf): trang chơi lấy thẳng từ preview của Cocos editor đang mở project, không cần build.
 *     Trang và file của preview đi qua server này (PREVIEW_PATHS), chỉ cho người được xem một creative như vậy.
 *   - Mặc định creative KHÔNG hiện trên web; chưa bật "Hiện trên web" (board.json: webShown) thì server coi như không có: không liệt kê, không ảnh, không chơi, không duyệt.
 *   - Link riêng /s/<token>/ (core/share): chỉ chơi đúng một creative, kể cả khi nó đang ẩn trên board.
 *   - Tự chơi (web/autoplay.js): chỉ máy dev, server không đưa file này cho máy khác.
 *   - Chỉ máy dev (mở bằng localhost) thấy khu Dev: link LAN, góp ý cần sửa, các lượt gửi.
 *     Build creative làm ở Creative Board trong editor, không làm trên web.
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
const share = require('../core/share');
const qr = require('../core/qr');

let ply = null; // extension ply-preview nằm cạnh; thiếu thì board vẫn chạy với khung chơi đơn giản
try { ply = require('../../ply-preview/core/handler'); } catch (e) { /* không có */ }

const PAGE = path.join(__dirname, 'board.html');
const SHARE_PAGE = path.join(__dirname, 'share.html');
const AUTOPLAY = path.join(__dirname, 'autoplay.js');
const PLAYKIT = path.join(__dirname, 'playkit.js');
const PLAYTOOLS = path.join(__dirname, 'playtools.js');
/** Đường của ply-preview mở cho trang board: chỉ xem và chơi, không có đổi thư mục, duyệt thư mục hay ghi file duyệt riêng của nó. */
const PLY_OPEN = /^\/ply(\/|\/index\.html|\/(app\.js|style\.css|favicon\.svg|qr\.svg)|\/api\/(state|changes|reports|device-report)|\/play\/c\d{4,}(\/(index\.html)?)?)?$/;
const DEFAULT_PORT = 7710;
/** Đường dẫn gốc của preview Cocos (không trùng đường dẫn nào của board). socket.io không chuyển: chỉ dùng để tự tải lại trang. */
const PREVIEW_PATHS = /^\/(?:(?:scripting|preview-app|engine_external|assets|query-extname|missing-asset|scene)\/|(?:settings\.js|index\.css)$)/;
const SHARE_COOKIE = 'pcf_share';
const MAX_BODY = 1 << 20;
const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
    '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.cconb': 'application/octet-stream', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2',
};
/**
 * Màn hình máy tính thường chỉ có 1 điểm ảnh cho 1 px CSS: khung điện thoại 390 px vẽ ra bị răng cưa, mờ hơn điện thoại thật.
 * Cho game vẽ ở độ nét 2x như điện thoại (Cocos cũng tối đa 2x) rồi trình duyệt thu lại. Khung quá lớn (toàn màn hình) thì giữ như cũ cho khỏi giật.
 */
const HIDPI = '<script id="pcf-hidpi">(function(){try{var real=window.devicePixelRatio||1;if(real>=2||!matchMedia("(hover:hover) and (pointer:fine)").matches)return;' +
    'Object.defineProperty(window,"devicePixelRatio",{configurable:true,get:function(){return innerWidth*innerHeight>1.5e6?real:2}})}catch(e){}})()</script>';
/** Trang preview của Cocos giữ cứng cỡ khung lúc mở: xoay ngang / dọc hay đổi thiết bị thì hình bị kéo bẹt. Báo cỡ mới cho engine, kể cả lúc đang ở màn tải (bản build tự làm việc này). */
const REFIT = '<script id="pcf-refit">(function(){var w=0,h=0;function fit(){var C=window.cc;if(!C||!C.screen||!C.Size||!C.game||!C.game.canvas||!C.director||!C.director.root)return;' +
    'if(innerWidth===w&&innerHeight===h)return;var turn=w&&(w>h)!==(innerWidth>innerHeight);w=innerWidth;h=innerHeight;' +
    // xoay lúc chưa vào game: màn tải của preview không vẽ lại nên bị đen, nạp lại trang cho sạch
    'if(turn&&!C.director.getScene()){location.reload();return}var d=Math.min(window.devicePixelRatio||1,2);C.screen.windowSize=new C.Size(w*d,h*d)}' +
    'addEventListener("resize",function(){fit();setTimeout(fit,300)});setInterval(fit,150)})()</script>';
/** Tạm dừng + chụp màn game cho trang bao ngoài (web/playkit.js). */
const kitTag = () => '<script id="pcf-kit">' + fs.readFileSync(PLAYKIT, 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>';
/** PlayableSDK giả cho bản chơi thử: báo về board khi bấm CTA / hết game; hàm khác không làm gì. */
const SDK_STUB = '<script id="pcf-web-sdk">(function(){var post=function(t){try{parent.postMessage({pcf:t},"*")}catch(e){}};' +
    'var base={channel:"Preview",download:function(){post("cta")},game_end:function(){post("end")},game_start:function(){}};' +
    'window.PlayableSDK=typeof Proxy=="function"?new Proxy(base,{get:function(o,k){return k in o?o[k]:(typeof k!="string"||k=="then"||k=="toJSON")?undefined:function(){}}}):base;})();</script>';

function isLoopback(req) {
    const a = (req.socket && req.socket.remoteAddress) || '';
    return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}

/**
 * Tự chơi chỉ dành cho máy dev: kết nối từ chính máy này VÀ mở bằng localhost.
 * Xét cả Host vì đi qua proxy / tunnel thì máy người khác cũng hiện ra như kết nối từ 127.0.0.1.
 */
function isDevBrowser(req) {
    return isLoopback(req) && !req.headers['x-forwarded-for'] && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '');
}

function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'); }

/** Trang báo ngắn cho người mở link riêng (link sai / đã tắt / bản chơi chưa sẵn sàng). */
function notePage(title, text) {
    return '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(title) + '</title>' +
        '<style>html,body{margin:0;height:100%;background:#14161b;color:#e8eaf0;font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}body{display:flex;align-items:center;justify-content:center;text-align:center}' +
        'div{padding:24px;max-width:340px}h1{font-size:20px;margin:0 0 8px}p{margin:0;color:#9aa3b5}</style></head><body><div><h1>' + esc(title) + '</h1><p>' + esc(text) + '</p></div></body></html>';
}

function lanIps() {
    const out = [];
    for (const list of Object.values(os.networkInterfaces())) {
        for (const n of list || []) if (n && n.family === 'IPv4' && !n.internal) out.push(n.address);
    }
    return out;
}

/** Host là máy này (chặn trang lạ trỏ tên miền của nó về 127.0.0.1 để gọi API của dev). */
function hostOk(req) {
    const h = String(req.headers.host || '').replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase(), me = os.hostname().toLowerCase();
    return ['localhost', '127.0.0.1', '::1', me, me + '.local'].includes(h) || lanIps().includes(h);
}
/** Lệnh ghi chỉ nhận từ chính trang board: JSON và Origin (nếu có) trùng Host. */
function writeOk(req) {
    if (!/application\/json/i.test(String(req.headers['content-type'] || ''))) return false;
    if (!req.headers.origin) return true;
    try { return new URL(req.headers.origin).host === req.headers.host; } catch (e) { return false; }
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

    // ---- chơi thử bằng ply-preview: mỗi creative là một bản "chưa đóng gói" chạy trên build/web-mobile ----
    const preview = ply && ply.createPlyPreview({
        prefix: '/ply', mode: 'standalone', lan: true, lockRoot: true, watch: false, root: P.root, rootLabel: 'Creative Board',
        scan: async () => {
            const t0 = Date.now();
            const list = allItems().items.filter((s) => !s.webHidden).map((s) => {
                let mtime = 0;
                try { mtime = fs.statSync(path.join(P.levels, s.id + '.json')).mtimeMs; } catch (e) { /* vừa bị xoá */ }
                return {
                    id: s.id, rel: '', file: s.id + ' · ' + s.name, kind: 'dir', unpacked: true, share: '/?play=' + s.id, channel: 'AppLovin', version: s.name,
                    dir: '', size: 0, limit: 0, maxFiles: 0, limitNote: '', needsStore: false, fileCount: 0, mtime,
                };
            });
            return { items: list, groups: list.map((it) => ({ key: it.id, name: it.file, dir: '', mtime: it.mtime, over: 0, items: [it] })), warnings: [], scanMs: Date.now() - t0 };
        },
        pageFor: (it, q) => plyPage(it.id, q),
    });

    // ---- HTTP helpers ----
    function send(res, code, body, type = 'text/plain; charset=utf-8', extra = {}) {
        res.writeHead(code, Object.assign({ 'Content-Type': type, 'Cache-Control': 'no-cache' }, extra));
        res.end(body);
    }
    function json(res, o, code = 200) { send(res, code, JSON.stringify(o), 'application/json; charset=utf-8'); }
    function readBody(req, max = MAX_BODY) {
        return new Promise((resolve, reject) => {
            let n = 0; const chunks = [];
            req.on('data', (d) => { n += d.length; if (n > max) { reject(new Error('Dữ liệu quá lớn')); req.destroy(); } else chunks.push(d); });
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
        let r;
        try { r = decodeURIComponent(rel).replace(/\\/g, '/'); } catch (e) { return ''; } // %xx hỏng
        const f = path.resolve(dir, '.' + path.sep + r);
        return f.toLowerCase().startsWith(path.resolve(dir).toLowerCase() + path.sep) ? f : '';
    }

    // ---- creative chạy theo scene: chuyển tiếp từ preview của Cocos editor ----
    async function previewBase() {
        let u = '';
        try { u = opts.previewUrl ? await opts.previewUrl() : (store.readJson(path.join(project, '.pcf', 'editor.json'), {}) || {}).preview; } catch (e) { /* editor chưa sẵn sàng */ }
        return /^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/.test(u || '') ? u.replace(/\/?$/, '/') : '';
    }
    function fromPreview(base, rel, method) {
        return new Promise((resolve, reject) => {
            const r = http.request(base + rel.replace(/^\//, ''), { method: method || 'GET', timeout: 30000 }, resolve);
            r.on('timeout', () => r.destroy(new Error('preview không trả lời')));
            r.on('error', reject);
            r.end();
        });
    }
    const NO_PREVIEW = 'Creative này chạy theo scene: cần mở project trong Cocos Creator trên máy dev.';
    /** Trang preview của Cocos, đã đổi sang đúng scene của ver và bỏ thanh công cụ. null: editor chưa mở. device: cách Cocos lấy cỡ khung. */
    async function sceneHtml(sc, device) {
        const base = await previewBase();
        let html = '';
        try {
            if (!base) throw new Error('chưa mở editor');
            const r = await fromPreview(base, '');
            const parts = [];
            for await (const d of r) parts.push(d);
            html = Buffer.concat(parts).toString('utf8');
            if (r.statusCode !== 200 || !/id="GameCanvas"/.test(html)) throw new Error('trang preview lạ');
        } catch (e) { return null; }
        html = html
            .replace(/(id="view-select"[^>]*\svalue=")[^"]*"/, '$1' + device + '"') // phủ kín khung, không dùng khung máy giả lập
            .replace(/(id="btn-(?:show-fps|rotate)"\s+class=")[^"]*"/g, '$1"')
            .replace(/<script[^>]*vconsole[^>]*>\s*<\/script>/gi, '') // công cụ gỡ lỗi của preview, người xem không cần
            .replace(/(id="opts-debug-mode"\s+value=")[^"]*"/, '$1NONE"')
            .replace(/settings\.js\?scene=[\w-]+/, 'settings.js?scene=' + sc.uuid); // đúng scene của ver, kể cả khi editor đang mở scene khác
        const css = '<style>.toolbar{display:none!important}html,body,.content,.contentWrap,#GameDiv{margin:0!important;padding:0!important;border:0!important;width:100%!important;height:100%!important;background:#000}</style>';
        return html.replace(/<\/head>/i, () => css + '</head>');
    }
    async function sendScenePage(req, res, sc, tail) {
        const html = await sceneHtml(sc, 'WebpageFullScreen');
        if (html === null) { send(res, 503, notePage('Chưa chơi được', NO_PREVIEW), MIME['.html'], { 'Cache-Control': 'no-store' }); return; }
        send(res, 200, batch.injectHtml(html, '<base href="/">' + HIDPI + REFIT + kitTag() + SDK_STUB) + tail, MIME['.html'], { 'Cache-Control': 'no-store' });
    }
    /** Người này có đang được xem một creative chạy theo scene không: máy dev, creative đang hiện trên web, hoặc có link riêng. */
    function maySeeScene(req) {
        if (isDevBrowser(req)) return true;
        const live = (id) => { const s = store.sceneOf(project, store.readCreative(project, id)); return !!s && s.ok; };
        const m = new RegExp('(?:^|;\\s*)' + SHARE_COOKIE + '=([A-Za-z0-9_-]{22})').exec(req.headers.cookie || '');
        const shared = m ? share.find(project, m[1]) : '';
        if (shared && live(shared)) return true;
        const b = store.readBoard(project);
        return store.creativeIds(project).some((id) => store.webVisible(project, id, b) && live(id));
    }
    async function sendPreviewFile(req, res, u) {
        if ((req.method !== 'GET' && req.method !== 'HEAD') || !maySeeScene(req)) { send(res, 404, 'Không có'); return; }
        const base = await previewBase();
        if (!base) { send(res, 503, NO_PREVIEW); return; }
        try {
            const r = await fromPreview(base, u.pathname + u.search, req.method);
            const h = { 'Cache-Control': r.headers['cache-control'] || 'no-cache' };
            for (const k of ['content-type', 'content-length', 'content-encoding', 'etag', 'last-modified']) if (r.headers[k]) h[k] = r.headers[k];
            res.writeHead(r.statusCode, h);
            r.on('error', () => res.destroy());
            r.pipe(res);
        } catch (e) { if (!res.headersSent) send(res, 502, NO_PREVIEW); else res.destroy(); }
    }

    // ---- chơi thử ----
    /** Thanh Tự chơi chèn thẳng vào trang (cửa sổ chơi thử mở từ panel Board của editor): chỉ máy dev. start: vào là tự chơi luôn. */
    function autoTag(start) {
        return '<script>' + (start ? 'window.__pcfAutoStart=true;' : '') + '(function w(){if(!document.body||document.readyState!=="complete"){setTimeout(w,100);return}\n' + fs.readFileSync(AUTOPLAY, 'utf8').replace(/<\/script/gi, '<\\/script') + '\n})();</script>';
    }
    /**
     * Tham số trang chơi của creative chạy theo scene, '' nếu đã đủ. map=1: luôn chơi từ đầu, bỏ qua "Test Start Map" đang để trong scene.
     * intro: creative.intro (true / false) cho phép một scene có hai bản HasIntro / NoIntro (GameManager đọc ?intro=).
     * store: creative.storeFromMap (số map, đếm từ 1) = từ map đó chạm đâu cũng ra store (GameManager đọc ?store=).
     */
    function sceneQuery(c, sc, u) {
        if (!sc || !sc.ok) return '';
        const q = new URLSearchParams(u.search);
        if (!q.has('map')) q.set('map', '1');
        if (typeof c.intro === 'boolean' && !q.has('intro')) q.set('intro', c.intro ? '1' : '0');
        if (Number.isInteger(c.storeFromMap) && !q.has('store')) q.set('store', String(c.storeFromMap));
        return q.toString() === new URLSearchParams(u.search).toString() ? '' : '?' + q;
    }

    /** Trang chơi của một creative: scene đang làm, bản build riêng, không thì build/web-mobile chèn JSON creative. */
    function sendPlay(req, res, c, bar) {
        const sc = store.sceneOf(project, c);
        const tail = bar && isDevBrowser(req) ? autoTag(bar === 'auto') : '';
        if (sc && sc.ok) return sendScenePage(req, res, sc, tail);
        const own = store.runBuild(project, c);
        if (own) { sendFile(req, res, own, (html) => batch.injectHtml(html, HIDPI + kitTag()) + tail); return; } // ver có bản build riêng: chạy đúng file đó
        if (sc) { send(res, 503, notePage('Chưa chơi được', sc.error), MIME['.html']); return; }
        if (!buildInfo().ok) { send(res, 503, buildInfo().error); return; }
        sendFile(req, res, path.join(webDir, 'index.html'), (html) => batch.injectHtml(html, HIDPI + kitTag() + SDK_STUB + batch.scriptTag(c)) + tail);
    }
    /**
     * Trang chơi đưa cho ply-preview (nó tự chèn phần giả lập máy, độ nét, nhật ký): cùng ba loại nguồn với sendPlay.
     * fakeSdk: trang chưa đóng gói, không có PlayableSDK thật.
     */
    async function plyPage(id, q) {
        const c = store.readCreative(project, id);
        if (!c) return null;
        const note = (text) => ({ html: notePage('Chưa chơi được', text), fakeSdk: true });
        const sc = store.sceneOf(project, c), own = store.runBuild(project, c);
        if (sc && sc.ok) {
            const html = await sceneHtml(sc, q.get('touch') === '1' ? 'FullScreen' : 'WebpageFullScreen');
            return html === null ? note(NO_PREVIEW) : { html, head: '<base href="/">' + REFIT + kitTag(), fakeSdk: true };
        }
        if (own) { try { return { html: fs.readFileSync(own, 'utf8'), head: kitTag() }; } catch (e) { return note('Không còn file build: ' + c.build); } }
        if (sc) return note(sc.error);
        if (!buildInfo().ok) return note(buildInfo().error);
        return { html: fs.readFileSync(path.join(webDir, 'index.html'), 'utf8'), head: '<base href="/play/">' + kitTag() + batch.scriptTag(c), fakeSdk: true };
    }
    /** File của build/web-mobile (script, ảnh…). Trang .html chỉ đi qua sendPlay, không đưa bản gốc. */
    function sendWebFile(req, res, rel) {
        const f = inside(webDir, rel);
        if (!f) { send(res, 403, 'Đường dẫn không hợp lệ'); return; }
        const name = path.relative(webDir, f);
        if (/\.html?$/i.test(name) || name.includes(':')) { send(res, 404, 'Không có file'); return; }
        // Bản build Debug bật sẵn bảng FPS của Cocos: tắt khi chơi thử
        const isApp = /^application(\.[0-9a-z]+)?\.js$/i.test(name);
        sendFile(req, res, f, isApp ? (js) => js.replace(/(\.showFPS\s*=\s*)(?:true|!0)/g, '$1false') : undefined);
    }

    // ---- link riêng (QR) ----
    /**
     * Lấy / tạo lại / tắt link riêng của một creative (panel Board và /api/share dùng chung).
     * @param {'open'|'renew'|'off'} action
     * @param {string} [host] host người xem đang dùng: địa chỉ này đứng đầu danh sách
     */
    async function shareView(id, action, host) {
        if (action === 'auto-on' || action === 'auto-off') { share.setAuto(project, id, action === 'auto-on'); action = 'open'; }
        const token = share.update(project, id, action);
        const c = store.readCreative(project, id);
        const out = { id, name: c.name || id, on: !!token, auto: share.autoAllowed(project, id), lan: true, links: [] };
        if (!token) return out;
        let bases = lanIps().map((ip) => ip + ':' + port());
        if (!bases.length) { out.lan = false; bases = ['localhost:' + port()]; }
        if (host && bases.includes(host)) bases = [host].concat(bases.filter((b) => b !== host));
        for (const b of bases) { const url = 'http://' + b + '/s/' + token; out.links.push({ host: b, url, qr: await qr.svg(url) }); }
        return out;
    }

    /** /s/<token>[/play/…]: chỉ đưa ra file của đúng creative mà token trỏ tới. */
    async function handleShare(req, res, p) {
        // không để lộ link qua Referer khi người chơi bấm sang store
        res.setHeader('Referrer-Policy', 'no-referrer');
        res.setHeader('X-Robots-Tag', 'noindex');
        const page = (code, html) => send(res, code, html, MIME['.html'], { 'Cache-Control': 'no-store' });
        const gone = () => page(404, notePage('Link này không còn dùng được', 'Link sai, đã bị tắt hoặc đã được thay bằng link mới. Hãy xin lại link từ người gửi.'));
        const m = /^\/s\/([A-Za-z0-9_-]+)(\/.*)?$/.exec(p);
        const id = m && (req.method === 'GET' || req.method === 'HEAD') ? share.find(project, m[1]) : '';
        if (!id) { gone(); return; }
        const c = store.readCreative(project, id);
        const sc = store.sceneOf(project, c);
        const live = !!(sc && sc.ok);
        const own = store.runBuild(project, c);
        const root = '/s/' + m[1] + '/play/';
        const rest = m[2] || '/';
        if (rest === '/') {
            if (live ? !(await previewBase()) : own ? !fs.existsSync(own) : sc ? true : !buildInfo().ok) { page(503, notePage('Bản chơi chưa sẵn sàng', 'Hãy báo người gửi link build lại rồi mở lại link này.')); return; }
            page(200, fs.readFileSync(SHARE_PAGE, 'utf8').replace(/{{(NAME|SRC|AUTO)}}/g, (x, k) => (k === 'NAME' ? esc(c.name || id) : k === 'AUTO' ? (share.autoAllowed(project, id) ? '1' : '') : root + (live ? '?map=1' : ''))));
            return;
        }
        if (rest === '/autoplay.js' && share.autoAllowed(project, id)) { sendFile(req, res, AUTOPLAY); return; } // dev đã bật Tự chơi cho link này
        if (rest === '/play') { res.writeHead(302, { Location: root }); res.end(); return; }
        if (rest === '/play/' || rest === '/play/index.html') {
            const u = new URL(req.url, 'http://x'), go = live ? sceneQuery(c, store.sceneOf(project, c), u) : '';
            if (go) { res.writeHead(302, { Location: root + go }); res.end(); return; }
            // file của preview nằm ở đường dẫn gốc, không mang mã trong link: nhớ mã bằng cookie của phiên này
            if (live) res.setHeader('Set-Cookie', SHARE_COOKIE + '=' + m[1] + '; Path=/; HttpOnly; SameSite=Lax');
            await sendPlay(req, res, c);
            return;
        }
        if (rest.startsWith('/play/') && !own && !sc) { sendWebFile(req, res, rest.slice(6)); return; }
        gone();
    }

    // ---- lượt gửi duyệt ----
    function submit(body) {
        const reviewer = String(body.reviewer || '').trim().slice(0, 60);
        if (!reviewer) throw new Error('Nhập tên người duyệt trước khi gửi.');
        const board = store.readBoard(project);
        const list = (Array.isArray(body.decisions) ? body.decisions : []).filter(Boolean).map((d) => ({ id: String(d.id || ''), status: d.status, note: d.note, ver: String(d.ver || '') }))
            .filter((d) => store.webVisible(project, d.id, board));
        const { at, done, stale } = store.feedback(project, reviewer, list);
        if (!done.length) throw new Error(stale.length ? stale.join(', ') + ' vừa được sửa. Chơi lại bản mới rồi gửi.' : 'Chưa chọn Duyệt / Loại hoặc ghi góp ý cho creative nào.');
        const rec = {
            at, by: reviewer, game: store.gameName(project),
            approved: done.filter((d) => d.status === 'approved').map((d) => d.id),
            rejected: done.filter((d) => d.status === 'rejected').map((d) => d.id),
            comments: done.filter((d) => d.status === 'comment').map((d) => d.id),
            notes: done.filter((d) => d.note).map((d) => ({ id: d.id, status: d.status, note: d.note })),
            mixed: done.filter((d) => d.result === 'mixed').map((d) => d.id),
            waiting: done.filter((d) => d.waiting.length && d.result === 'pending').map((d) => ({ id: d.id, by: d.waiting })),
            late: done.filter((d) => d.late).map((d) => d.id),
            approvedTotal: batch.approvedIds(project).length,
        };
        fs.mkdirSync(reviewsDir, { recursive: true });
        const base = path.join(reviewsDir, stamp(new Date(at)) + '_' + slug(reviewer));
        let file = base + '.json';
        for (let i = 2; fs.existsSync(file); i++) file = base + '_' + i + '.json';
        fs.writeFileSync(file, JSON.stringify(rec, null, 2) + '\n');
        rec.stale = stale;
        rec.file = path.relative(project, file).split(path.sep).join('/');
        log(`[Board web] ${reviewer} gửi duyệt: ${rec.approved.length} duyệt, ${rec.rejected.length} loại, ${rec.comments.length} góp ý${rec.mixed.length ? ', ' + rec.mixed.length + ' bản ý kiến khác nhau' : ''} → ${rec.file}`);
        try { if (opts.onSubmit) opts.onSubmit(rec); } catch (e) { /* bỏ qua */ }
        return rec;
    }

    function reviews(limit = 30) {
        let names = [];
        try { names = fs.readdirSync(reviewsDir).filter((n) => n.endsWith('.json')).sort().reverse().slice(0, limit); } catch (e) { return []; }
        return names.map((n) => Object.assign({ file: n }, store.readJson(path.join(reviewsDir, n), {})));
    }

    /** Nhận góp ý từ Board web hoặc trang link riêng: gửi ngay cho dev, không đổi trạng thái duyệt. pick(body) trả về id creative được phép, '' là không. */
    async function takeFeedback(req, res, pick) {
        try {
            const b = await readBody(req, 14 * 1024 * 1024), id = pick(b); // tối đa 3 ảnh
            if (!id) { json(res, { ok: false, error: 'Creative này không còn nhận góp ý.' }, 404); return; }
            const f = store.addFeedback(project, id, b.reviewer, b.text, b.images);
            const c = store.readCreative(project, id) || {};
            log('[Board web] ' + f.by + ' góp ý ' + id);
            try { if (opts.onFeedback) opts.onFeedback(Object.assign({ id, name: c.name || id }, f)); } catch (e) { /* bỏ qua */ }
            json(res, { ok: true, item: f });
        } catch (e) { json(res, { ok: false, error: e.message }, 400); }
    }

    async function handle(req, res) {
        const u = new URL(req.url, 'http://x');
        const p = u.pathname;
        const dev = isDevBrowser(req);
        if (req.method === 'POST' && !writeOk(req)) { json(res, { ok: false, error: 'Chỉ nhận lệnh từ trang Creative Board' }, 403); return; }

        if (p === '/ply' || p.startsWith('/ply/')) {
            if (!preview) { send(res, 404, 'Thiếu extension ply-preview'); return; }
            if (!PLY_OPEN.test(p)) { send(res, 404, 'Không có trang này'); return; }
            if (p === '/ply/api/state') await preview.rescan(); // danh sách theo đúng công tắc "Hiện trên web" lúc này
            const pm = /^\/ply\/play\/(c\d{4,})\/(?:index\.html)?$/.exec(p);
            if (pm) {
                const c = store.webVisible(project, pm[1]) ? store.readCreative(project, pm[1]) : null;
                if (!c) { send(res, 404, 'Không có creative ' + pm[1]); return; }
                if (!preview.state.items.has(pm[1])) await preview.rescan(); // vừa bật "Hiện trên web"
                const go = sceneQuery(c, store.sceneOf(project, c), u);
                if (go) { res.writeHead(302, { Location: p + go }); res.end(); return; }
            }
            await preview.handle(req, res);
            return;
        }

        if (p === '/' || p === '/index.html') { sendFile(req, res, PAGE, (s) => s); return; }

        if (p === '/playtools.js') { sendFile(req, res, PLAYTOOLS); return; }
        const im = /^\/fbimg\/(c\d{4,})\/([\w.-]+)$/.exec(p); // ảnh gửi kèm góp ý: người mở được Board web mới xem được
        if (im) {
            const f = store.webVisible(project, im[1]) || isDevBrowser(req) ? store.feedbackImageFile(project, im[1], im[2]) : '';
            if (!f) { send(res, 404, 'Không có ảnh'); return; }
            res.setHeader('X-Content-Type-Options', 'nosniff');
            sendFile(req, res, f);
            return;
        }
        if (p === '/autoplay.js') {
            if (!isDevBrowser(req)) { send(res, 403, 'Tự chơi chỉ dùng được trên máy dev'); return; }
            sendFile(req, res, AUTOPLAY);
            return;
        }
        if (p === '/api/info') {
            const b = buildInfo();
            json(res, { game: store.gameName(project), dev, auto: dev, ply: !!preview && hostOk(req), build: b, lan: lanIps().map((ip) => 'http://' + ip + ':' + port()) });
            return;
        }
        if (p === '/api/list') {
            const now = new Date().toISOString();
            const all = allItems();
            const items = all.items.filter((s) => !s.webHidden);
            const counts = { all: items.length, pending: 0, approved: 0, done: 0, rejected: 0, error: 0, hidden: 0 };
            for (const s of items) if (s.status !== 'mixed') counts[s.status]++;
            counts.mixed = items.filter(store.needsDecision).length;
            const bi = store.readBoard(project).items;
            json(res, {
                now, game: all.meta.game, counts, active: items.some((s) => s.id === all.meta.active) ? all.meta.active : '', rounds: store.roundsOf(items), people: all.meta.people,
                items: items.map((s) => ({
                    id: s.id, name: s.name, own: !!s.scene || !!store.runBuild(project, store.readCreative(project, s.id)), scene: !!(s.scene && s.scene.ok), tags: s.tags, notes: s.notes, baseline: s.baseline, status: s.status, feedback: s.feedback, score: s.score,
                    review: s.review, error: s.error, note: s.note, at: s.at, job: s.job, thumb: s.thumb ? '/thumbs/' + s.id + '?v=' + Math.round(s.thumbMtime) : '',
                    by: (bi[s.id] || {}).by || '', ver: s.ver, history: s.history, todo: s.todo, again: s.again, round: s.round, votes: s.votes, waiting: s.waiting, decided: s.decided, late: s.late,
                })),
            });
            return;
        }
        if (p.startsWith('/thumbs/')) {
            const id = p.slice(8);
            const f = store.webVisible(project, id) ? store.thumbFile(project, id) : '';
            if (!f) { send(res, 404, 'Không có thumbnail'); return; }
            sendFile(req, res, f);
            return;
        }
        if (p === '/play' || p === '/play/' || p === '/play/index.html') {
            if (p === '/play') { res.writeHead(302, { Location: '/play/' + u.search }); res.end(); return; }
            const id = u.searchParams.get('id') || '';
            // máy dev chơi thử được cả creative chưa bật "Hiện trên web"
            if (!store.webVisible(project, id) && !(isDevBrowser(req) && /^c\d{4,}$/.test(id) && store.readCreative(project, id))) { send(res, 404, 'Không có creative ' + id); return; }
            const c = store.readCreative(project, id), sc = store.sceneOf(project, c);
            const go = sceneQuery(c, sc, u);
            if (go) { res.writeHead(302, { Location: '/play/' + go }); res.end(); return; }
            await sendPlay(req, res, c, u.searchParams.get('auto') === '1' ? 'auto' : u.searchParams.get('bar') === '1' ? 'bar' : '');
            return;
        }
        if (p.startsWith('/play/')) { sendWebFile(req, res, p.slice(6)); return; }
        const fm = req.method === 'POST' && /^\/s\/([A-Za-z0-9_-]+)\/feedback$/.exec(p); // {reviewer, text}: chỉ góp ý được cho creative của link này
        if (fm) { await takeFeedback(req, res, () => share.find(project, fm[1])); return; }
        if (p === '/s' || p.startsWith('/s/')) { await handleShare(req, res, p); return; }
        if (PREVIEW_PATHS.test(p)) { await sendPreviewFile(req, res, u); return; }
        if (p === '/socket.io/socket.io.js') { send(res, 200, 'window.io=function(){return{on:function(){},emit:function(){}}};', MIME['.js']); return; } // preview cần có, board không dùng tự tải lại
        if (p === '/api/share' && req.method === 'POST') { // {id, action}: link riêng của creative người xem đang thấy trên board
            try {
                const b = await readBody(req);
                const id = String(b.id || '');
                if (!store.webVisible(project, id)) { json(res, { ok: false, error: 'Không có creative ' + id }, 404); return; }
                if (/^auto-/.test(b.action) && !isDevBrowser(req)) { json(res, { ok: false, error: 'Chỉ máy dev bật / tắt được Tự chơi cho link' }, 403); return; }
                json(res, Object.assign({ ok: true }, await shareView(id, b.action, req.headers.host)));
            } catch (e) { json(res, { ok: false, error: e.message }, 400); }
            return;
        }
        if (p === '/api/submit' && req.method === 'POST') {
            try {
                const r = Object.assign({ ok: true }, submit(await readBody(req)));
                delete r.approvedTotal; // tính cả creative đang ẩn trên web: chỉ báo cho dev
                json(res, r);
            } catch (e) { json(res, { ok: false, error: e.message }, 400); }
            return;
        }
        if (p === '/api/feedback' && req.method === 'POST') { // {id, reviewer, text}
            await takeFeedback(req, res, (b) => { const id = String(b.id || ''); return store.webVisible(project, id) ? id : ''; });
            return;
        }
        if (p === '/api/feedback/done' && req.method === 'POST') { // {id, at, by, done}: chỉ máy dev đánh dấu đã sửa xong / mở lại
            if (!dev) { json(res, { ok: false, error: 'Chỉ máy dev' }, 403); return; }
            try {
                const b = await readBody(req);
                json(res, { ok: true, item: store.markFeedback(project, String(b.id || ''), b.at, b.by, !!b.done) });
            } catch (e) { json(res, { ok: false, error: e.message }, 400); }
            return;
        }
        if (p === '/api/fixed' && req.method === 'POST') {
            if (!dev) { json(res, { ok: false, error: 'Chỉ máy dev' }, 403); return; }
            try {
                const { ids, note, seen } = await readBody(req);
                const n = store.markFixed(project, Array.isArray(ids) ? ids.map(String) : [], { note: String(note || '').slice(0, 1000), seen });
                json(res, n ? { ok: true, n } : { ok: false, error: 'Không có creative nào để duyệt lại.' }, n ? 200 : 400);
            } catch (e) { json(res, { ok: false, error: e.message }, 400); }
            return;
        }
        if (p === '/api/reviews') {
            if (!dev) { json(res, { ok: false, error: 'Chỉ máy dev' }, 403); return; }
            json(res, { ok: true, items: reviews() });
            return;
        }
        send(res, 404, 'Không có trang này');
    }

    const server = http.createServer((req, res) => {
        handle(req, res).catch((e) => { try { send(res, 500, isLoopback(req) ? String(e && e.stack || e) : 'Lỗi server'); } catch (x) { /* đã gửi */ } });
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

    return { listen, stop, port, server, project, share: shareView };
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
