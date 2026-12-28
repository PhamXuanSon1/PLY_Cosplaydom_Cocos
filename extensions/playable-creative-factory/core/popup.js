'use strict';
/*
 * Popup báo feedback mới: cửa sổ nhỏ ở góc phải dưới màn hình của dev, nằm trên mọi cửa sổ, không cướp bàn phím.
 * Ở lại tới khi bấm Xem hoặc đóng; nhiều góp ý thì xếp chồng, mới nhất ở trên. Đóng popup không đụng tới góp ý.
 * Chỉ chạy trong tiến trình chính của Cocos Creator (Electron).
 */
const fs = require('fs');
const path = require('path');

const W = 380, GAP = 14, MAX = 4;
const ACT = 'https://pcf-popup.invalid/'; // nút là link tới địa chỉ giả, bắt ở will-navigate nên trang không cần quyền gì
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let win = null, items = [], cfg = null;

function dataUrl(f) {
    try { return 'data:image/' + ({ '.png': 'png', '.webp': 'webp' }[path.extname(f)] || 'jpeg') + ';base64,' + fs.readFileSync(f).toString('base64'); } catch (e) { return ''; }
}

function html() {
    const rows = items.slice(0, MAX).map((x, i) => '<section><div class="top"><b>💬 ' + esc(x.by) + '</b><a class="x" href="' + ACT + 'close/' + i + '" title="Đóng">✕</a></div>' +
        '<div class="mute">' + esc(x.id) + ' · ' + esc(x.name) + '</div>' + (x.text ? '<p>' + esc(x.text) + '</p>' : '') +
        (x.pics.length ? '<div class="pics">' + x.pics.map((u) => '<img src="' + u + '">').join('') + '</div>' : '') +
        '<a class="go" href="' + ACT + 'open/' + i + '">Xem trong Creative Board</a></section>').join('');
    const more = items.length > MAX ? '<div class="more">và ' + (items.length - MAX) + ' góp ý nữa</div>' : '';
    return '<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>' +
        '*{box-sizing:border-box}html,body{margin:0;background:transparent;overflow:hidden;font:13px/1.45 "Segoe UI",system-ui,sans-serif;color:#e8eaf0;user-select:none}' +
        '#box{display:flex;flex-direction:column;gap:8px;padding:2px}section{background:#1c1f26;border:1px solid #3a4152;border-left:4px solid #5b8cff;border-radius:12px;padding:11px 13px}' +
        '.top{display:flex;justify-content:space-between;align-items:center;font-size:14px}.x{color:#9aa3b5;text-decoration:none;padding:2px 7px;border-radius:6px}.x:hover{background:#313744;color:#fff}' +
        '.mute{color:#9aa3b5;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}p{margin:7px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}' +
        '.pics{display:flex;gap:6px;margin-top:8px}.pics img{height:120px;max-width:110px;object-fit:cover;border-radius:7px;border:1px solid #313744}' +
        '.go{display:block;margin-top:9px;text-align:center;text-decoration:none;color:#fff;font-weight:600;background:#5b8cff;border-radius:8px;padding:7px}.go:hover{background:#6d99ff}.more{text-align:center;color:#c6ccda;background:#1c1f26;border-radius:8px;padding:4px}' +
        '</style></head><body><div id="box">' + rows + more + '</div></body></html>';
}

/** Đặt cửa sổ vừa khít nội dung, sát góc phải dưới (trên thanh taskbar) của màn hình đang có con trỏ. */
async function place(show) {
    const { screen } = require('electron');
    const w = win;
    if (!w || w.isDestroyed()) return;
    // executeJavaScript không bị CSP chặn, và trang này không có script nào khác
    let h = 0;
    try { h = await w.webContents.executeJavaScript('Promise.all([...document.images].map(i=>i.decode().catch(()=>0))).then(()=>Math.ceil(document.getElementById("box").getBoundingClientRect().height))'); } catch (e) { return; }
    if (w.isDestroyed()) return;
    const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
    h = Math.min(h || 160, a.height - GAP * 2);
    w.setBounds({ x: a.x + a.width - W - GAP, y: a.y + a.height - h - GAP, width: W, height: h });
    if (show) w.showInactive();
}

function act(url) {
    const m = /^https:\/\/pcf-popup\.invalid\/(open|close)\/(\d+)$/.exec(url);
    const x = m && items[+m[2]];
    if (!x) return;
    items.splice(+m[2], 1);
    if (m[1] === 'open' && cfg && cfg.onOpen) { try { cfg.onOpen(x.id); } catch (e) { /* bỏ qua */ } }
    refresh();
}

function refresh() {
    if (!items.length) { close(); return; }
    const { BrowserWindow } = require('electron');
    if (!win || win.isDestroyed()) {
        win = new BrowserWindow({
            width: W, height: 160, show: false, frame: false, transparent: true, resizable: false, movable: true, minimizable: false, maximizable: false, fullscreenable: false,
            skipTaskbar: true, alwaysOnTop: true, focusable: false, hasShadow: false, title: 'Creative Board feedback',
            webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
        });
        win.setMenu(null);
        win.on('closed', () => { win = null; });
        win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); setImmediate(act, url); });
        win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    }
    const w = win;
    // ảnh nhúng thẳng nên trang có thể nặng: ghi ra file tạm thay vì địa chỉ data:
    fs.mkdirSync(path.dirname(cfg.file), { recursive: true });
    fs.writeFileSync(cfg.file, html());
    w.loadFile(cfg.file).then(() => { if (w === win) place(true); }).catch(() => { /* đang tải bản mới hơn */ });
}

/**
 * Hiện một góp ý. o: { id, name, by, text, images: [đường dẫn file ảnh] }, c: { file: chỗ ghi trang tạm, onOpen(id) }
 * Ném lỗi khi không tạo được cửa sổ (nơi gọi dùng thông báo Windows thay).
 */
function show(o, c) {
    cfg = c;
    items.unshift({ id: o.id, name: o.name || o.id, by: o.by, text: String(o.text || '').slice(0, 600), pics: (o.images || []).map(dataUrl).filter(Boolean) });
    refresh();
}
function close() { items = []; const w = win; win = null; if (w && !w.isDestroyed()) w.destroy(); }

module.exports = { show, close };
