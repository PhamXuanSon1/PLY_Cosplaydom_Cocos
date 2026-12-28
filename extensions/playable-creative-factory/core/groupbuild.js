'use strict';
/*
 * Build theo nhóm asset (Build hàng loạt, chế độ "Tự build theo nhóm"):
 *   - chép project sang thư mục tạm (assets, settings, profiles, library; extension playable-ads-builder nối bằng
 *     junction), để Cocos CLI build được ngay cả khi editor đang mở project gốc (project gốc bị khoá);
 *   - mỗi nhóm: ghi CreativeAssets.prefab chỉ còn asset của nhóm → Cocos CLI build web-mobile với đúng cấu hình
 *     Build panel (task web-mobile gần nhất + tuỳ chọn playable-ads-builder) → các file <Kênh>_<Name>.html|zip.
 * Project gốc không bị đổi gì. Thư mục tạm xoá khi xong.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const crypto = require('crypto');
const { killTree } = require('./util');
const assetsets = require('./assetsets');

let reap = null;
try { reap = require('../tools/reap'); } catch (e) { /* bỏ qua */ }

function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }

function wsDir(project) {
    return path.join(os.tmpdir(), 'pcf-gbuild-' + crypto.createHash('sha1').update(path.resolve(project).toLowerCase()).digest('hex').slice(0, 8));
}

/**
 * Cấu hình build lấy từ Build panel: task web-mobile gần nhất (profiles/v2/packages/builder.json) +
 * tuỳ chọn playable-ads-builder hiện tại (profiles/…/playable-ads-builder.json, đè lên settings/…).
 * @returns {{ok:boolean, error?:string, options?:object, name?:string, channels?:string[], store?:{apple,google}}}
 */
function buildOptions(project) {
    const b = readJson(path.join(project, 'profiles', 'v2', 'packages', 'builder.json'), {});
    const tasks = Object.entries(((b.BuildTaskManager || {}).taskMap) || {})
        .filter(([, t]) => t && t.options && t.options.platform === 'web-mobile')
        .sort((x, y) => (+y[0] || 0) - (+x[0] || 0));
    if (!tasks.length) return { ok: false, error: 'Chưa có task Web Mobile nào trong Build panel: build Web Mobile bằng tay một lần (điền Name, store link, chọn mạng) để tool lấy cấu hình.' };
    const opt = JSON.parse(JSON.stringify(tasks[0][1].options));
    const pabSettings = readJson(path.join(project, 'settings', 'v2', 'packages', 'playable-ads-builder.json'), {});
    const pabProfile = (((readJson(path.join(project, 'profiles', 'v2', 'packages', 'playable-ads-builder.json'), {}).builder || {}).options || {})['web-mobile']) || {};
    const pab = Object.assign({}, pabSettings, pabProfile);
    delete pab.__version__;
    opt.packages = Object.assign({}, opt.packages, { 'playable-ads-builder': pab });
    opt.md5Cache = false;
    opt.sourceMaps = false;
    opt.buildPath = 'project://build';
    opt.outputName = 'web-mobile'; // runCli đợi build/web-mobile, Build panel có thể đang đặt tên khác
    delete opt.logDest; delete opt.taskId; delete opt.taskName;
    const name = String(opt.name || '').trim();
    if (!name) return { ok: false, error: 'Task Web Mobile chưa có Name: điền Name ở Build panel rồi build một lần.' };
    const channels = Object.keys(pab).filter((k) => /^channel_/.test(k) && pab[k] === true).map((k) => k.slice(8));
    if (!channels.length) return { ok: false, error: 'Chưa chọn mạng nào ở phần playable-ads-builder của Build panel.' };
    return { ok: true, options: opt, name, channels, store: { apple: pab.appleUrl || '', google: pab.googleUrl || '' } };
}

/** Xoá thư mục tạm: gỡ junction extension trước (chỉ gỡ liên kết, không đụng thư mục thật của project). */
function removeWs(ws) {
    if (!/pcf-gbuild-/.test(path.basename(ws))) throw new Error('Từ chối xoá thư mục không phải thư mục build tạm: ' + ws);
    const link = path.join(ws, 'extensions', 'playable-ads-builder');
    try {
        if (fs.lstatSync(link).isSymbolicLink()) { try { fs.unlinkSync(link); } catch (e) { fs.rmdirSync(link); } }
    } catch (e) { /* không có */ }
    fs.rmSync(ws, { recursive: true, force: true });
}

/** Chép project sang thư mục tạm. */
function prepareWs(project, ws, log) {
    project = path.resolve(project); // junction cần đích tuyệt đối (đích tương đối bị tính theo thư mục tạm)
    removeWs(ws);
    fs.mkdirSync(path.join(ws, 'extensions'), { recursive: true });
    for (const f of ['package.json', 'tsconfig.json']) if (fs.existsSync(path.join(project, f))) fs.copyFileSync(path.join(project, f), path.join(ws, f));
    for (const d of ['assets', 'settings', 'profiles', 'library']) {
        if (fs.existsSync(path.join(project, d))) fs.cpSync(path.join(project, d), path.join(ws, d), { recursive: true });
    }
    const ext = path.join(project, 'extensions', 'playable-ads-builder');
    if (!fs.existsSync(ext)) throw new Error('Không có extensions/playable-ads-builder trong project.');
    fs.symlinkSync(ext, path.join(ws, 'extensions', 'playable-ads-builder'), process.platform === 'win32' ? 'junction' : 'dir');
    if (log) log('Đã chép project sang thư mục build tạm ' + ws);
}

/** Chạy Cocos CLI build trên ws. Thành công khi có index.html mới (exit 36 hoặc 0). */
function runCli(cocos, ws, cfgFile, ctx = {}) {
    return new Promise((resolve) => {
        const index = path.join(ws, 'build', 'web-mobile', 'index.html');
        const t0 = Date.now();
        const logFile = fs.createWriteStream(path.join(ws, 'cocos-build.log'), { flags: 'a' });
        let child;
        try { child = cp.spawn(cocos, ['--project', ws, '--build', 'configPath=' + cfgFile], { cwd: ws, windowsHide: true }); } catch (e) { resolve({ ok: false, error: 'Không chạy được Cocos: ' + e.message }); return; }
        if (ctx.onSpawn) ctx.onSpawn(child);
        const tail = [];
        const on = (d) => {
            logFile.write(d);
            for (const l of String(d).split(/\r?\n/)) {
                if (!l.trim()) continue;
                tail.push(l); if (tail.length > 40) tail.shift();
                if (ctx.onLog && (/\[playable-ads-builder\]/.test(l) || /build Task .* Finished/.test(l) || (/\berror\b/i.test(l) && !/cache|gpu|device-id/i.test(l)))) ctx.onLog('  ' + l.replace(/^\S+ \S+ - \w+: /, '').slice(0, 240));
            }
        };
        child.stdout.on('data', on); child.stderr.on('data', on);
        const timer = setTimeout(() => { try { killTree(child.pid); } catch (e) { /* bỏ qua */ } }, (ctx.timeoutSec || 1500) * 1000);
        child.on('error', (e) => tail.push(e.message));
        let finished = false;
        const finish = (code) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            child.stdout.removeAllListeners('data'); child.stderr.removeAllListeners('data');
            child.stdout.destroy(); child.stderr.destroy();
            logFile.end();
            try { killTree(child.pid); } catch (e) { /* đã thoát */ }
            if (reap) { try { reap.reapCocos(); } catch (e) { /* bỏ qua */ } }
            let fresh = false;
            try { fresh = fs.statSync(index).mtimeMs >= t0 - 2000; } catch (e) { /* không có */ }
            const ok = fresh && (code === 36 || code === 0);
            resolve({ ok, code, ms: Date.now() - t0, error: ok ? '' : 'Cocos build lỗi (exit ' + code + '): ' + tail.slice(-8).join(' | ').slice(-900) });
        };
        child.on('close', finish);
        // CLI đã thoát nhưng tiến trình con còn sót giữ stdout thì 'close' không bao giờ tới: đợi thêm 3 giây lấy nốt log rồi đi tiếp
        child.on('exit', (code) => setTimeout(() => finish(code), 3000));
    });
}

/**
 * Build một nhóm: kho chỉ còn refs → Cocos CLI → file playable trong outDir.
 * @returns {Promise<{ok, error?, ms}>}
 */
async function buildGroup(ws, kho, refs, cfgBase, outDir, ctx) {
    assetsets.writePrunedKho(kho, refs, path.join(ws, assetsets.KHO));
    return buildOut(ws, cfgBase, outDir, ctx);
}

/** Build ws với cấu hình cfgBase → file playable trong outDir. */
async function buildOut(ws, cfgBase, outDir, ctx) {
    fs.rmSync(outDir, { recursive: true, force: true });
    const opt = JSON.parse(JSON.stringify(cfgBase));
    opt.packages['playable-ads-builder'] = Object.assign({}, opt.packages['playable-ads-builder'], { outputPath: outDir });
    const cfgFile = path.join(ws, 'build-config.json'); // tên này để reap.js nhận ra build của tool
    fs.writeFileSync(cfgFile, JSON.stringify(opt, null, 1));
    const produced = () => { try { return fs.readdirSync(outDir).some((f) => /\.(html|zip)$/i.test(f)); } catch (e) { return false; } };
    let r = await runCli(ctx.cocos, ws, cfgFile, ctx);
    // Cocos CLI thỉnh thoảng bị SIGTERM ở bước build-script (biên dịch script) mà vẫn trả exit 36: build lại một lần
    if (!(r.ok && produced()) && !(ctx.shouldStop && ctx.shouldStop())) {
        if (ctx.onLog) ctx.onLog('  Bản build không ra file playable' + (r.ok ? '' : ' (' + r.error.slice(0, 200) + ')') + ': build lại lần 2…');
        const ms = r.ms;
        r = await runCli(ctx.cocos, ws, cfgFile, ctx);
        r.ms += ms;
    }
    if (r.ok && !produced()) r = Object.assign({}, r, { ok: false, error: 'Cocos build xong nhưng playable-ads-builder không ra file nào (xem log Cocos, kiểm Name / mạng ở Build panel).' });
    return r;
}

function cleanup(ws) { try { removeWs(ws); } catch (e) { /* bỏ qua */ } }

module.exports = { wsDir, buildOptions, prepareWs, buildGroup, buildOut, runCli, cleanup };
