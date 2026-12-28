'use strict';
/*
 * Link riêng (QR) của từng creative: ai có link chỉ chơi được đúng creative đó, kể cả khi nó đang ẩn trên Board web.
 *   .pcf/share.json   { version, links: { <id>: { token, at } | { off } }, auto: { <id>: giờ bật } }
 * auto: dev cho người nhận link dùng nút Tự chơi (mặc định không). Tạo lại link thì vẫn giữ lựa chọn này.
 * Mỗi creative có tối đa một link đang chạy. Token ngẫu nhiên 128 bit, nằm trong .pcf/ (máy dev), không vào git.
 * Không phụ thuộc editor.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const { ID_RE } = require('./validate');

const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;

function fileOf(project) { return path.join(store.P(project).work, 'share.json'); }
function read(project) { const s = store.readJson(fileOf(project), null); return s && s.links && typeof s.links === 'object' ? s : { version: 1, links: {} }; }
function write(project, s) {
    const f = fileOf(project);
    store.writeJson(f, s);
    // .pcf/ có token: tự bỏ khỏi git
    const ig = path.join(path.dirname(f), '.gitignore');
    if (!fs.existsSync(ig)) fs.writeFileSync(ig, '# dữ liệu làm việc của Creative Factory, không vào git\n*\n');
}

/**
 * action: 'open' = lấy link (chưa từng có thì tạo; đã tắt thì vẫn tắt), 'renew' = link mới, link cũ hết chạy, 'off' = tắt link.
 * @returns {string} token đang chạy, '' nếu link đang tắt
 */
function update(project, id, action) {
    if (!ID_RE.test(String(id)) || !store.readCreative(project, id)) throw new Error('Không có creative ' + id);
    const s = read(project);
    const cur = s.links[id];
    const at = new Date().toISOString();
    if (action === 'off') s.links[id] = { off: at };
    else if (action === 'renew' || (action === 'open' && !cur)) s.links[id] = { token: crypto.randomBytes(16).toString('base64url'), at };
    else if (action === 'open') return cur.token || '';
    else throw new Error('Thao tác không hợp lệ: ' + action);
    write(project, s);
    return s.links[id].token || '';
}

/** Token → id creative, '' nếu link sai, đã tắt, đã tạo lại hoặc creative không còn. */
function find(project, token) {
    if (!TOKEN_RE.test(String(token))) return '';
    const links = read(project).links;
    const id = Object.keys(links).find((k) => links[k] && links[k].token === token) || '';
    return id && ID_RE.test(id) && store.readCreative(project, id) ? id : '';
}

/** { <id>: 'on' | 'off' } cho board (creative chưa từng tạo link thì không có). */
function states(project) {
    const out = {};
    for (const [id, l] of Object.entries(read(project).links)) out[id] = l && l.token ? 'on' : 'off';
    return out;
}

function autoAllowed(project, id) { return !!(read(project).auto || {})[id]; }
function setAuto(project, id, on) {
    if (!ID_RE.test(String(id)) || !store.readCreative(project, id)) throw new Error('Không có creative ' + id);
    const s = read(project);
    s.auto = Object.assign({}, s.auto);
    if (on) s.auto[id] = new Date().toISOString(); else delete s.auto[id];
    write(project, s);
}

module.exports = { update, find, states, autoAllowed, setAuto };
