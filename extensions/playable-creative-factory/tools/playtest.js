#!/usr/bin/env node
'use strict';
/*
 * playtest.js: chơi thử bản build web của playable trong Edge/Chrome headless (có cảm ứng),
 * chạy kịch bản chạm/kéo, chụp ảnh, ghi console. Không cần thư viện ngoài (Node >= 22: có WebSocket sẵn).
 *
 *   node .pcf/tools/playtest.js --steps steps.json --out .pcf/playtest/run1
 *   node .pcf/tools/playtest.js --steps '[{"wait":1500},{"shot":"start"},{"tap":[0.5,0.6]},{"wait":800},{"shot":"after"}]'
 *
 * Kịch bản là mảng bước (toạ độ chuẩn hoá 0..1 theo khung hình, gốc ở góc trái trên):
 *   {"wait": ms}                                   chờ
 *   {"shot": "tên"}                                chụp <out>/<stt>_<tên>.png
 *   {"tap": [x, y]}                                chạm nhanh
 *   {"hold": {"at": [x, y], "ms": 800}}            giữ
 *   {"drag": {"from": [x, y], "to": [x, y], "ms": 400, "steps": 12, "release": true}}
 *   {"path": {"points": [[x,y],...], "ms": 800}}   kéo qua nhiều điểm
 *   {"record": {"ms": 3000, "fps": 5, "name": "r"}} chụp liên tục (so nhịp với frame video gốc)
 *   {"eval": "biểu thức JS"}                       chạy trong trang, kết quả vào result.json (vd. đọc cc.director)
 *   {"waitFor": "biểu thức JS", "timeout": 10000}  chờ tới khi biểu thức truthy (trả về node / object cũng được)
 *   {"watch": {"key": "biểu thức JS", "until": "biểu thức JS", "timeout": 60000}}
 *                                                  chụp mỗi khi key đổi sang giá trị mới (ảnh mang tên giá trị đó), tới khi until truthy
 *   {"pixel": {"at": [x, y], "name": "nền"}}       đọc màu pixel (hex) trên ảnh hiện tại
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const cp = require('child_process');
let reap = null;
try { reap = require('./reap'); } catch (e) { /* bản tool cũ không có reap.js */ }

function help() {
    console.log(`Dùng: node playtest.js [tuỳ chọn]
  --steps <file.json | JSON>   kịch bản (mặc định: chờ game sẵn sàng rồi chụp 1 ảnh)
  --dir <thư mục>              thư mục bản build web (mặc định build/web-mobile)
  --url <url>                  chạy URL có sẵn thay vì --dir
  --out <thư mục>              nơi lưu ảnh + result.json (mặc định .pcf/playtest/<giờ>)
  --size <WxH>                 khung hình (mặc định 540x1175 = tỉ lệ 1080x2350 dọc)
  --landscape                  đổi khung sang ngang (1175x540)
  --preview-orient             trang preview của Cocos: xoay máy giả lập theo --size / --landscape, không lưu vào cài đặt preview
                               (đừng bấm nút Rotate: Cocos nhớ hướng đó cho mọi lần mở sau)
  --boot <ms>                  thời gian chờ tối đa game khởi động (mặc định 30000)
  --ready <biểu thức JS>       điều kiện "game sẵn sàng" (mặc định: cc.director có scene); playable không phải Cocos:
                               --ready "document.readyState==='complete'"
  --speed <k>                  game chạy nhanh gấp k lần (vd. 3) để đỡ chờ: đồng hồ, setTimeout trong trang và các bước wait / drag…
                               cùng nhanh theo. Kiểm tra logic, bố cục thì dùng; xem nhịp animation / âm thanh thì để 1
  --sheet                      ghép mọi ảnh thành một tấm <out>/sheet.png có tên từng ảnh, để xem một lần
  --stub-sdk                   giả lập SDK network (mraid, dapi, FbPlayableAd, ExitApi, PlayableSDK…) trước khi trang chạy,
                               để chạy playable HTML mẫu; bấm CTA được ghi vào console dạng [PF-CTA]
  --creative <file.json>       (Creative Factory) chạy game với creative này: tiêm window.__PCF_CREATIVE__ trước khi trang chạy;
                               CreativeLoader dùng nó thay cho active.json (chỉ ở bản preview / debug)
  --browser <exe>              Edge/Chrome (mặc định tự tìm)
  --headed                     mở cửa sổ thật để xem (gỡ lỗi)
Kết quả: <out>/result.json (console, lỗi, eval, pixel, danh sách ảnh). Exit 1 nếu trang có lỗi JS.`);
}

const argv = process.argv.slice(2);
const opt = { dir: 'build/web-mobile', size: '540x1175', boot: 30000, speed: 1 };
for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === '--help' || a === '-h') { help(); process.exit(0); }
    else if (a === '--steps') opt.steps = next();
    else if (a === '--dir') opt.dir = next();
    else if (a === '--url') opt.url = next();
    else if (a === '--out') opt.out = next();
    else if (a === '--size') opt.size = next();
    else if (a === '--landscape') opt.landscape = true;
    else if (a === '--boot') opt.boot = +next();
    else if (a === '--speed') opt.speed = Math.max(0.1, +next() || 1);
    else if (a === '--sheet') opt.sheet = true;
    else if (a === '--preview-orient') opt.previewOrient = true;
    else if (a === '--ready') opt.ready = next();
    else if (a === '--stub-sdk') opt.stubSdk = true;
    else if (a === '--creative') opt.creative = next();
    else if (a === '--browser') opt.browser = next();
    else if (a === '--headed') opt.headed = true;
    else { console.error('Lỗi: không hiểu tham số ' + a); process.exit(2); }
}
if (typeof WebSocket === 'undefined') { console.error('Lỗi: cần Node >= 22 (WebSocket có sẵn). Node hiện tại ' + process.version); process.exit(2); }

let [W, H] = opt.size.split('x').map(Number);
if (opt.landscape && H > W) [W, H] = [H, W];
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outDir = path.resolve(opt.out || path.join('.pcf', 'playtest', stamp));
fs.mkdirSync(outDir, { recursive: true });

let steps = [];
if (opt.steps) {
    const s = opt.steps.trim();
    steps = JSON.parse(s.startsWith('[') ? s : fs.readFileSync(s, 'utf8'));
} else steps = [{ wait: 1500 }, { shot: 'start' }];

function findBrowser() {
    if (opt.browser) return opt.browser;
    const c = process.platform === 'win32' ? [
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        path.join(os.homedir(), 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    ] : [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    ];
    return c.find((p) => fs.existsSync(p));
}

const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
    '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
    '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.cconb': 'application/octet-stream',
    '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.zip': 'application/zip',
};

function serve(root) {
    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            let p = decodeURIComponent((req.url || '/').split('?')[0]);
            if (p.endsWith('/')) p += 'index.html';
            const file = path.join(root, p);
            if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
            fs.readFile(file, (err, data) => {
                if (err) { res.writeHead(404); res.end('not found'); return; }
                res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
                res.end(data);
            });
        });
        server.listen(0, '127.0.0.1', () => resolve(server));
    });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Chờ theo giờ trong game (--speed). */
const gameSleep = (ms) => sleep(ms / opt.speed);

/** Tăng tốc đồng hồ của trang; phải chạy trước mọi script của trang. */
const speedScript = (k) => `(function(k){
  var p = performance.now.bind(performance), d = Date.now, d0 = d(), st = window.setTimeout, si = window.setInterval, raf = window.requestAnimationFrame;
  performance.now = function(){ return p() * k; };
  Date.now = function(){ return Math.round(d0 + (d() - d0) * k); };
  window.setTimeout = function(f, ms){ return st.apply(window, [f, (ms || 0) / k].concat([].slice.call(arguments, 2))); };
  window.setInterval = function(f, ms){ return si.apply(window, [f, (ms || 0) / k].concat([].slice.call(arguments, 2))); };
  window.requestAnimationFrame = function(f){ return raf.call(window, function(t){ f(t * k); }); };
})(${k});`;

// Giả lập API của các network quảng cáo để playable HTML mẫu tự chạy (không cần mạng thật)
const SDK_STUB = `(function(){
  var cta = function(n){ return function(){ try { console.log('[PF-CTA] ' + n + ' ' + [].slice.call(arguments).join(' ')); } catch(e){} }; };
  var ev = {}, on = function(t, f){ (ev[t] = ev[t] || []).push(f); if (t === 'ready' || t === 'viewableChange') setTimeout(function(){ try { f(true); } catch(e){} }, 0); };
  window.mraid = window.mraid || { getState: function(){ return 'default'; }, isViewable: function(){ return true; }, addEventListener: on, removeEventListener: function(){},
    open: cta('mraid.open'), close: function(){}, getVersion: function(){ return '3.0'; }, getPlacementType: function(){ return 'interstitial'; },
    getMaxSize: function(){ return { width: innerWidth, height: innerHeight }; }, getScreenSize: function(){ return { width: innerWidth, height: innerHeight }; },
    getCurrentPosition: function(){ return { x: 0, y: 0, width: innerWidth, height: innerHeight }; }, useCustomClose: function(){}, getAudioVolume: function(){ return 1; } };
  window.dapi = window.dapi || { isReady: function(){ return true; }, addEventListener: on, removeEventListener: function(){}, openStoreUrl: cta('dapi.openStoreUrl'),
    getScreenSize: function(){ return { width: innerWidth, height: innerHeight }; }, isViewable: function(){ return true; }, getAudioVolume: function(){ return 1; } };
  window.FbPlayableAd = window.FbPlayableAd || { onCTAClick: cta('FbPlayableAd.onCTAClick') };
  window.ExitApi = window.ExitApi || { exit: cta('ExitApi.exit') };
  window.install = window.install || cta('install');
  window.openAppStore = window.openAppStore || cta('openAppStore');
  window.gameReady = window.gameReady || function(){}; window.gameEnd = window.gameEnd || cta('gameEnd'); window.gameStart = window.gameStart || function(){};
  if (!window.PlayableSDK) window.PlayableSDK = { channel: 'Preview', download: cta('PlayableSDK.download'), game_end: cta('PlayableSDK.game_end'), game_start: function(){} };
})();`;

class CDP {
    constructor(ws) {
        this.ws = ws; this.id = 0; this.pending = new Map(); this.handlers = [];
        ws.addEventListener('message', (e) => {
            const msg = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString());
            if (msg.id && this.pending.has(msg.id)) {
                const { resolve, reject } = this.pending.get(msg.id);
                this.pending.delete(msg.id);
                if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
            } else if (msg.method) for (const h of this.handlers) h(msg);
        });
    }
    send(method, params = {}, sessionId) {
        const id = ++this.id;
        this.ws.send(JSON.stringify({ id, method, params, sessionId }));
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); reject(new Error('CDP timeout: ' + method)); } }, 60000);
            timer.unref();
            this.pending.set(id, {
                resolve: (v) => { clearTimeout(timer); resolve(v); },
                reject: (e) => { clearTimeout(timer); reject(e); },
            });
        });
    }
    on(fn) { this.handlers.push(fn); }
}

async function main() {
    const browser = findBrowser();
    if (!browser) { console.error('Lỗi: không tìm thấy Edge/Chrome. Dùng --browser <exe>.'); process.exit(2); }

    let server = null, url = opt.url;
    if (!url) {
        const root = path.resolve(opt.dir);
        if (!fs.existsSync(path.join(root, 'index.html'))) { console.error('Lỗi: không có ' + path.join(root, 'index.html') + '. Build trước: node .pcf/tools/cocos-build.js'); process.exit(2); }
        server = await serve(root);
        url = 'http://127.0.0.1:' + server.address().port + '/index.html';
    }

    // dọn trình duyệt mà các lần chạy trước bỏ lại (node bị timeout / kill cứng thì không kịp dọn)
    if (reap) { try { const n = reap.reapOrphans(); if (n) console.log('Đã dọn ' + n + ' trình duyệt headless bị bỏ lại từ lần chạy trước'); } catch (e) { /* bỏ qua */ } }
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-playtest-'));
    if (reap) reap.markOwner(profile, { play: !!opt.play });
    const bargs = [
        opt.headed ? '' : '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
        '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--mute-audio',
        '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
        '--window-size=' + W + ',' + H, 'about:blank',
    ].filter(Boolean);
    const proc = cp.spawn(browser, bargs, { stdio: 'ignore', windowsHide: true });

    const result = { url, size: [W, H], console: [], errors: [], evals: [], pixels: [], shots: [], ready: false };
    const cleanup = () => {
        try { proc.kill(); } catch (e) { /* bỏ qua */ }
        if (process.platform === 'win32') { try { cp.spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { windowsHide: true }); } catch (e) { /* bỏ qua */ } }
        if (reap) { try { reap.closeProfile(profile); } catch (e) { /* bỏ qua */ } }
        if (server) { server.close(); if (server.closeAllConnections) server.closeAllConnections(); }
        setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* bỏ qua */ } }, 500);
    };
    let cleaned = false;
    const cleanupOnce = () => { if (cleaned) return; cleaned = true; cleanup(); };
    process.on('exit', cleanupOnce);
    for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) { try { process.on(sig, () => process.exit(130)); } catch (e) { /* tín hiệu không có trên nền này */ } }

    try {
        // Đợi file DevToolsActivePort
        const portFile = path.join(profile, 'DevToolsActivePort');
        let lines = null;
        for (let i = 0; i < 150 && !lines; i++) {
            await sleep(100);
            try { const t = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/); if (t.length >= 2) lines = t; } catch (e) { /* chưa có */ }
        }
        if (!lines) throw new Error('trình duyệt không mở cổng debug');
        const ws = new WebSocket('ws://127.0.0.1:' + lines[0] + lines[1]);
        await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', () => rej(new Error('không kết nối được CDP'))); });
        const cdp = new CDP(ws);
        const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
        const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
        const S = (m, p) => cdp.send(m, p, sessionId);

        cdp.on((msg) => {
            if (msg.sessionId !== sessionId) return;
            if (msg.method === 'Runtime.consoleAPICalled') {
                const text = msg.params.args.map((a) => a.value !== undefined ? String(a.value) : (a.description || a.type)).join(' ');
                result.console.push({ type: msg.params.type, text: text.slice(0, 2000) });
                if (msg.params.type === 'error') result.errors.push(text.slice(0, 2000));
            } else if (msg.method === 'Runtime.exceptionThrown') {
                const d = msg.params.exceptionDetails;
                result.errors.push(((d.exception && d.exception.description) || d.text || 'exception').slice(0, 2000));
            } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error' && !/favicon\.ico/.test(msg.params.entry.url || '')) {
                result.errors.push(('[log] ' + msg.params.entry.text + ' ' + (msg.params.entry.url || '')).slice(0, 2000));
            }
        });
        await S('Runtime.enable'); await S('Page.enable'); await S('Log.enable');
        await S('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: true });
        await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        if (opt.speed !== 1) await S('Page.addScriptToEvaluateOnNewDocument', { source: speedScript(opt.speed) });
        // Trang preview đọc hướng máy từ class của #btn-rotate lúc khởi động: đặt class trước khi script của trang chạy
        if (opt.previewOrient) await S('Page.addScriptToEvaluateOnNewDocument', { source: `(function(){
            var o = new MutationObserver(function(){ var b = document.getElementById('btn-rotate'); if (b) { b.className = ${W > H} ? 'checked' : ''; o.disconnect(); } });
            o.observe(document, { childList: true, subtree: true });
        })();` });
        if (opt.stubSdk) await S('Page.addScriptToEvaluateOnNewDocument', { source: SDK_STUB });
        if (opt.creative) {
            const data = JSON.parse(fs.readFileSync(opt.creative, 'utf8'));
            await S('Page.addScriptToEvaluateOnNewDocument', { source: 'window.__PCF_CREATIVE__=' + JSON.stringify(data) + ';' });
            result.creative = data.id || opt.creative;
        }
        await S('Page.navigate', { url });

        const evaluate = async (expr) => {
            const r = await S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
            if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
            return r.result.value;
        };

        // Không lấy giá trị về: node / scene của Cocos có vòng tham chiếu, returnByValue sẽ báo lỗi và waitFor chờ oan tới hết giờ
        const truthy = async (expr) => {
            const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true });
            if (r.exceptionDetails) return false;
            const v = r.result;
            return v.type === 'object' ? v.subtype !== 'null' : v.type === 'function' || v.type === 'symbol' || !!v.value;
        };

        // Chờ game sẵn sàng: có scene và đã chạy > 30 frame
        const READY = opt.ready ? '(function(){try{return !!(' + opt.ready + ')}catch(e){return false}})()' : "(function(){try{var c=globalThis.cc;return !!(c&&c.director&&c.director.getScene()&&c.director.getTotalFrames()>30)}catch(e){return false}})()";
        const t0 = Date.now();
        while (Date.now() - t0 < opt.boot) {
            try { if (await evaluate(READY)) { result.ready = true; break; } } catch (e) { /* trang chưa tải */ }
            await sleep(250);
        }
        result.bootMs = Date.now() - t0;
        if (!result.ready) result.errors.push('Game chưa sẵn sàng sau ' + opt.boot + ' ms (' + (opt.ready ? '--ready chưa đúng' : 'không thấy cc.director có scene; playable không phải Cocos thì dùng --ready') + '). Vẫn chạy tiếp kịch bản.');

        const px = (p) => ({ x: Math.round(p[0] * W), y: Math.round(p[1] * H) });
        const touch = (type, p) => S('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] : [] });
        let shotN = 0;
        let lastPng = null;
        const shot = async (name) => {
            const { data } = await S('Page.captureScreenshot', { format: 'png' });
            const file = path.join(outDir, String(++shotN).padStart(3, '0') + '_' + String(name || 'shot').replace(/[^\w.-]+/g, '_') + '.png');
            lastPng = Buffer.from(data, 'base64');
            fs.writeFileSync(file, lastPng);
            result.shots.push({ file: path.relative(process.cwd(), file), t: Date.now() - t0 });
        };

        for (const st of steps) {
            if (st.wait != null) await gameSleep(st.wait);
            else if (st.shot != null) await shot(st.shot);
            else if (st.tap) { const p = px(st.tap); await touch('touchStart', p); await gameSleep(60); await touch('touchEnd'); }
            else if (st.hold) { const p = px(st.hold.at); await touch('touchStart', p); await gameSleep(st.hold.ms || 800); await touch('touchEnd'); }
            else if (st.drag || st.path) {
                const pts = st.drag ? [st.drag.from, st.drag.to] : st.path.points;
                const ms = (st.drag || st.path).ms || 400;
                const n = (st.drag && st.drag.steps) || 12;
                await touch('touchStart', px(pts[0]));
                const segs = pts.length - 1;
                for (let s = 0; s < segs; s++) {
                    for (let k = 1; k <= n; k++) {
                        const t = k / n;
                        await touch('touchMove', px([pts[s][0] + (pts[s + 1][0] - pts[s][0]) * t, pts[s][1] + (pts[s + 1][1] - pts[s][1]) * t]));
                        await gameSleep(ms / (n * segs));
                    }
                }
                if (!st.drag || st.drag.release !== false) await touch('touchEnd');
            } else if (st.record) {
                const fps = (st.record.fps || 5) * opt.speed, dur = (st.record.ms || 2000) / opt.speed;
                const end = Date.now() + dur;
                let k = 0;
                while (Date.now() < end) { const t = Date.now(); await shot((st.record.name || 'rec') + '_' + String(k++).padStart(3, '0')); await sleep(Math.max(0, 1000 / fps - (Date.now() - t))); }
            } else if (st.eval) {
                try { result.evals.push({ expr: st.eval, value: await evaluate(st.eval) }); } catch (e) { result.evals.push({ expr: st.eval, error: e.message }); }
            } else if (st.waitFor) {
                const until = Date.now() + (st.timeout || 10000);
                let ok = false;
                while (Date.now() < until) { try { if (await truthy(st.waitFor)) { ok = true; break; } } catch (e) { /* thử lại */ } await sleep(100); }
                result.evals.push({ waitFor: st.waitFor, ok });
                if (!ok) console.log('CHÚ Ý: waitFor hết giờ mà chưa đạt: ' + st.waitFor.slice(0, 200));
            } else if (st.watch) {
                const until = Date.now() + (st.watch.timeout || 60000);
                let last = null, ok = false;
                while (Date.now() < until) {
                    ok = await truthy(st.watch.until);
                    let key = '';
                    try { key = await evaluate(st.watch.key); } catch (e) { /* trang đang bận */ }
                    if (key && key !== last) { last = key; await shot(key); }
                    if (ok) break;
                    await sleep(60);
                }
                result.evals.push({ watch: st.watch.until, ok });
                if (!ok) console.log('CHÚ Ý: watch hết giờ mà chưa đạt: ' + st.watch.until.slice(0, 200));
            } else if (st.pixel) {
                if (!lastPng) await shot('pixel');
                const p = px(st.pixel.at);
                const { data } = await S('Page.captureScreenshot', { format: 'png', clip: { x: p.x, y: p.y, width: 1, height: 1, scale: 1 } });
                const rgb = decodeOnePixel(Buffer.from(data, 'base64'));
                result.pixels.push({ name: st.pixel.name || '', at: st.pixel.at, hex: rgb });
            } else {
                result.errors.push('Bước không hiểu: ' + JSON.stringify(st));
            }
        }
        if (opt.sheet && result.shots.length) {
            // chỉ lấy phần game, bỏ viền và thanh công cụ của trang preview
            const box = await evaluate("(function(){var c=document.querySelector('canvas');if(!c)return null;var r=c.getBoundingClientRect();return r.width>50&&r.height>50?[r.left,r.top,r.width,r.height]:null})()").catch(() => null);
            result.sheet = await makeSheet(cdp, result.shots, box || [0, 0, W, H]);
        }
        ws.close();
    } catch (e) {
        result.errors.push('playtest: ' + e.message);
    } finally {
        cleanupOnce();
    }

    fs.writeFileSync(path.join(outDir, 'result.json'), JSON.stringify(result, null, 1));
    console.log('Ảnh và result.json: ' + outDir);
    console.log('Sẵn sàng: ' + result.ready + ' (' + result.bootMs + ' ms) · ảnh: ' + result.shots.length + ' · console: ' + result.console.length + ' · lỗi: ' + result.errors.length);
    if (result.sheet) console.log('Ảnh ghép: ' + result.sheet);
    for (const e of result.errors.slice(0, 20)) console.log('  LỖI ' + e.split('\n')[0]);
    for (const p of result.pixels) console.log('  pixel ' + (p.name || '') + ' ' + JSON.stringify(p.at) + ' = ' + p.hex);
    for (const v of result.evals) console.log('  eval ' + JSON.stringify(v).slice(0, 300));
    process.exitCode = result.errors.length ? 1 : 0;
}

/** Ghép ảnh đã chụp thành một tấm (tối đa 24 ảnh cuối), vẽ bằng chính trình duyệt đang mở. */
async function makeSheet(cdp, shots, [bx, by, bw, bh]) {
    const list = shots.slice(-24);
    const wide = bw > bh, tw = wide ? 400 : 240, k = tw / bw, th = Math.round(bh * k), cols = Math.min(list.length, wide ? 4 : 6);
    const rows = Math.ceil(list.length / cols), w = cols * (tw + 6) + 6, h = rows * (th + 26) + 6;
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }, sessionId);
    const items = list.map((s) => ({ name: path.basename(s.file, '.png'), src: 'data:image/png;base64,' + fs.readFileSync(s.file).toString('base64') }));
    const draw = `(async (items) => {
        document.body.style.cssText = 'margin:0;padding:6px 0 0 6px;background:#222;display:flex;flex-wrap:wrap;align-content:flex-start;font:13px sans-serif;color:#fff';
        for (const it of items) {
            const d = document.createElement('div'); d.style.cssText = 'width:${tw}px;margin:0 6px 6px 0';
            const n = document.createElement('div'); n.textContent = it.name; n.style.cssText = 'height:20px;line-height:20px;overflow:hidden;white-space:nowrap';
            const i = new Image(); i.src = it.src; i.style.cssText = 'position:absolute;left:${-bx * k}px;top:${-by * k}px;width:${W * k}px;height:${H * k}px';
            const g = document.createElement('div'); g.style.cssText = 'position:relative;overflow:hidden;width:${tw}px;height:${th}px'; g.append(i);
            d.append(n, g); document.body.append(d); await i.decode();
        }
    })(${JSON.stringify(items)})`;
    await cdp.send('Runtime.evaluate', { expression: draw, awaitPromise: true }, sessionId);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
    const file = path.join(outDir, 'sheet.png');
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    return path.relative(process.cwd(), file);
}

/** Giải mã PNG 1x1 (RGB/RGBA 8 bit) → #rrggbb. */
function decodeOnePixel(buf) {
    const zlib = require('zlib');
    let pos = 8, idat = [], colorType = 6;
    while (pos < buf.length) {
        const len = buf.readUInt32BE(pos); const type = buf.toString('ascii', pos + 4, pos + 8);
        const data = buf.subarray(pos + 8, pos + 8 + len);
        if (type === 'IHDR') colorType = data[9];
        if (type === 'IDAT') idat.push(data);
        pos += 12 + len;
    }
    const raw = zlib.inflateSync(Buffer.concat(idat));
    const [r, g, b] = [raw[1], raw[2], raw[3]]; // byte 0 là filter; 1x1 nên filter không ảnh hưởng (None/Sub/Up đều giữ nguyên)
    void colorType;
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

main();
