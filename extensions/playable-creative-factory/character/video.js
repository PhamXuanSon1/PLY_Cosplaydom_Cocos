'use strict';
/*
 * Video tham khảo → hình cho AI xem (AI không xem được video).
 *   - file trên máy: core/media.js (ffmpeg);
 *   - link YouTube: mở trang xem bình thường trong cửa sổ ẩn, chờ hết quảng cáo, tua từng giây rồi chụp màn hình.
 *     Không tải file video.
 * Kết quả: <out>/index.md, frames/, sheets/.
 */
const fs = require('fs');
const path = require('path');
const { run } = require('../core/util');
const { extractVideo } = require('../core/media');

const YOUTUBE_RE = /https?:\/\/(?:[\w-]+\.)?(?:youtube\.com|youtu\.be)\/\S+/i;
const MAX_FRAMES = 240;
const READY_TIMEOUT = 150000; // tính cả quảng cáo

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

/** "https://youtu.be/abc (0:30 - 3:10)" → { url, id, from: 30, to: 190 }; null nếu không phải link YouTube. */
function parseYoutube(line) {
    const m = YOUTUBE_RE.exec(line);
    if (!m) return null;
    let u;
    try { u = new URL(m[0]); } catch (e) { return null; }
    const parts = u.pathname.split('/').filter(Boolean);
    const id = /youtu\.be$/i.test(u.hostname) ? parts[0] : u.searchParams.get('v') || (['shorts', 'embed', 'live'].includes(parts[0]) ? parts[1] : '');
    if (!/^[\w-]{6,20}$/.test(id || '')) return null;
    const sec = (s) => s.split(':').reduce((a, x) => a * 60 + Number(x), 0);
    const r = /(\d+(?::\d{2}){1,2})\s*[-–]\s*(\d+(?::\d{2}){1,2})/.exec(line.replace(m[0], ''));
    return { id, url: 'https://www.youtube.com/watch?v=' + id, from: r ? sec(r[1]) : 0, to: r ? sec(r[2]) : 0 };
}

/** Các giây cần chụp. Video dài thì giãn ra để không quá MAX_FRAMES hình. */
function timeline(from, to) {
    const step = Math.max(1, Math.ceil((to - from) / MAX_FRAMES));
    const out = [];
    for (let t = from; t < to; t += step) out.push(t);
    return { step, times: out };
}

/** Bỏ dải đen hai bên (video dọc nằm trong khung ngang). Không xét mép trên dưới vì góc khung YouTube bo tròn. bitmap BGRA. */
function contentBox(bitmap, w, h) {
    const lit = (x) => { for (let y = Math.floor(h * 0.1); y < h * 0.9; y += 6) { const i = (y * w + x) * 4; if (bitmap[i] + bitmap[i + 1] + bitmap[i + 2] > 70) return true; } return false; };
    let a = 0, b = w - 1;
    while (a < b && !lit(a)) a++;
    while (b > a && !lit(b)) b--;
    return { x: a, y: 0, width: b - a + 1, height: h };
}

async function captureYoutube(ffmpeg, src, outDir, { report, stopped, onSpawn }) {
    const { BrowserWindow } = require('electron');
    const win = new BrowserWindow({
        show: false, width: 1280, height: 900,
        webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', partition: 'pcf-youtube' },
    });
    const web = win.webContents;
    web.setAudioMuted(true);
    web.setWindowOpenHandler(() => ({ action: 'deny' }));
    const js = (code) => web.executeJavaScript(code);
    const guard = () => { if (stopped()) throw new Error('__stopped__'); };
    const status = () => js(`(() => { const v = document.querySelector('video'); return { ad: !!document.querySelector('.ad-showing'), d: v && v.duration || 0, r: v ? v.readyState : 0, title: document.title }; })()`);
    const ready = async () => {
        const end = Date.now() + READY_TIMEOUT;
        for (;;) {
            guard();
            const s = await status();
            if (!s.ad && s.d > 0 && s.r >= 2) return s;
            if (Date.now() > end) throw new Error('Không mở được video YouTube ' + src.url + ' (video riêng tư, chặn theo tuổi, hoặc mạng chậm). Dùng file .mp4 thay cho link.');
            if (s.ad) report('Chờ hết quảng cáo YouTube', 5);
            await sleep(500);
        }
    };
    try {
        report('Mở video YouTube', 2);
        await win.loadURL(src.url).catch(() => { /* trang tự chuyển hướng: ready() sẽ kiểm */ });
        const info = await ready();
        const to = Math.min(src.to || info.d, info.d);
        const from = Math.min(src.from, Math.max(0, to - 1));
        const { step, times } = timeline(from, to);
        const framesDir = path.join(outDir, 'frames'), sheetsDir = path.join(outDir, 'sheets');
        fs.mkdirSync(framesDir, { recursive: true });
        fs.mkdirSync(sheetsDir, { recursive: true });
        // ẩn thanh điều khiển để không che bàn đồ ở cạnh dưới
        await web.insertCSS('.ytp-chrome-top,.ytp-chrome-bottom,.ytp-gradient-top,.ytp-gradient-bottom,.ytp-ce-element,.ytp-bezel-text-wrapper,.ytp-bezel,.annotation,.ytp-cards-teaser{display:none!important}');
        let box = null;
        for (let i = 0; i < times.length; i++) {
            await ready();
            const r = await js(`(async () => { const v = document.querySelector('video'); v.pause(); v.currentTime = ${times[i]};
                for (let k = 0; k < 60 && (v.seeking || v.readyState < 2); k++) await new Promise((r) => setTimeout(r, 100));
                await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                const b = v.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()`);
            await sleep(120);
            let img = await web.capturePage(r);
            const size = img.getSize();
            const b = contentBox(img.toBitmap(), size.width, size.height);
            // cảnh tối có thể làm khung hẹp giả: chỉ nới ra, không thu vào
            if (b.width > size.width * 0.2 && (!box || b.width > box.width)) box = b;
            if (box) img = img.crop(box);
            fs.writeFileSync(path.join(framesDir, 'f_' + String(i + 1).padStart(4, '0') + '.jpg'), img.toJPEG(85));
            report('Chụp video ' + clock(times[i]) + ' / ' + clock(to), 5 + 85 * (i + 1) / times.length);
        }
        if (ffmpeg) {
            report('Ghép hình', 92);
            await run(ffmpeg, ['-hide_banner', '-y', '-framerate', '1', '-i', path.join(framesDir, 'f_%04d.jpg'), '-vf', 'scale=300:-2,tile=5x2', '-q:v', '3', path.join(sheetsDir, 'sheet_%03d.jpg')], { timeout: 120000, onSpawn });
        }
        const sheets = fs.readdirSync(sheetsDir).length;
        fs.writeFileSync(path.join(outDir, 'index.md'), [
            '# Video YouTube đã chụp hình', '',
            `- Nguồn: ${src.url} · ${info.title}`,
            `- Đoạn: ${clock(from)} đến ${clock(to)}, ${times.length} hình, ${step} giây một hình`,
            sheets ? `- \`sheets/\`: ${sheets} tấm, mỗi tấm 10 hình (5 cột x 2 hàng, trái sang phải, trên xuống dưới). Tấm k bắt đầu ở giây ${from} + ${10 * step} x (k - 1)` : '- Không ghép được sheets (thiếu ffmpeg): đọc trực tiếp frames/',
            `- \`frames/\`: f_NNNN.jpg ứng với giây ${from} + ${step} x (NNNN - 1)`,
        ].join('\n'));
    } finally {
        win.destroy();
    }
}

/** Tách một dòng ở ô Video. Đã tách trước đó thì dùng lại. */
async function prepareVideo(line, dir, opts) {
    if (fs.existsSync(path.join(dir, 'index.md'))) return;
    fs.rmSync(dir, { recursive: true, force: true }); // lần trước dừng giữa chừng
    fs.mkdirSync(dir, { recursive: true });
    const yt = parseYoutube(line);
    if (yt) return captureYoutube(opts.ffmpeg, yt, dir, opts);
    if (!fs.existsSync(line)) throw new Error('Không thấy file video: ' + line);
    if (!opts.ffmpeg) throw new Error('Cần ffmpeg để tách video: winget install Gyan.FFmpeg');
    return extractVideo(opts.ffmpeg, line, dir, opts.report, opts.onSpawn);
}

module.exports = { prepareVideo, parseYoutube, timeline, contentBox };
