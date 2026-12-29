'use strict';
/*
 * Sổ build: creatives/builds.json (vào git, khác build/ bị gitignore) ghi lại mỗi lần Build hàng loạt, để biết creative nào
 * đã build, ở đợt nào, mạng nào, và đã sửa sau lần build đó chưa. Xoá build/ hay chép file đi nơi khác không mất thông tin này.
 *
 *   { "version": 1, "builds": [ { at, round, out, mode, from, builtAt, manual?, channels: [], items: [ { id, ver, scene?, channels: [] } ] } ] }
 *
 * scene: mã nội dung file scene lúc build (creative chạy theo scene, xem store.sceneSig).
 * Chỉ ghi creative có đủ file của mọi mạng đã chọn: build dừng giữa chừng hoặc lỗi thì creative vẫn là "chưa build".
 * manual: người dùng bấm "Đánh dấu đã build" (bản đã giao trước khi có sổ này), không có file.
 */
const fs = require('fs');
const path = require('path');
const store = require('./store');

function file(project) { return path.join(store.P(project).root, 'builds.json'); }

/** Đọc sổ. File hỏng thì báo lỗi, không coi là rỗng (tránh ghi đè mất lịch sử). */
function read(project) {
    let text;
    try { text = fs.readFileSync(file(project), 'utf8'); } catch (e) { return { version: 1, builds: [] }; }
    let d;
    try { d = JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { throw new Error('creatives/builds.json bị lỗi (' + e.message + '). Sửa hoặc khôi phục file từ git rồi thử lại.'); }
    if (!d || !Array.isArray(d.builds)) throw new Error('creatives/builds.json không đúng định dạng (thiếu "builds").');
    return d;
}

function write(project, d) {
    const f = file(project), tmp = f + '.tmp';
    store.writeJson(tmp, d);
    fs.renameSync(tmp, f);
}

/** Lần build gần nhất của từng creative: { id: { ver, at, round, channels, manual } } (gộp mạng của các lần build cùng ver). */
function latest(project) {
    const out = {};
    for (const b of read(project).builds) {
        for (const it of b.items || []) {
            const cur = out[it.id];
            const chans = it.channels || [];
            out[it.id] = {
                ver: it.ver, scene: it.scene || '', at: b.at, round: b.round || '', manual: !!b.manual,
                channels: cur && cur.ver === it.ver && cur.scene === (it.scene || '') ? [...new Set(cur.channels.concat(chans))] : chans.slice(),
            };
        }
    }
    return out;
}

/** Tình trạng build của một creative: none (chưa build) | built (đã build) | changed (đã sửa sau lần build). */
function stateOf(last, ver, scene) {
    if (!last) return { state: 'none' };
    return { state: last.ver === ver && !(last.scene && scene && last.scene !== scene) ? 'built' : 'changed', at: last.at, round: last.round, channels: last.channels, manual: last.manual };
}

function add(project, entry) {
    const d = read(project);
    d.builds.push(entry);
    write(project, d);
}

/** Đánh dấu đã build (on) hoặc bỏ đánh dấu tay (off, không đụng tới các lần build thật). */
function mark(project, ids, on, round) {
    const board = store.readBoard(project);
    const known = ids.filter((id) => store.readCreative(project, id));
    if (on) {
        const last = latest(project);
        const items = known.map((id) => { const c = store.readCreative(project, id); return { id, ver: store.version(c, board.items[id]), scene: store.sceneSig(project, c), channels: [] }; }).filter((it) => stateOf(last[it.id], it.ver, it.scene).state !== 'built');
        if (items.length) add(project, { at: new Date().toISOString(), round: round || '', manual: true, channels: [], items });
        return items.length;
    }
    const d = read(project);
    let n = 0;
    for (const b of d.builds) {
        if (!b.manual) continue;
        const keep = b.items.filter((it) => !known.includes(it.id));
        n += b.items.length - keep.length;
        b.items = keep;
    }
    d.builds = d.builds.filter((b) => !b.manual || b.items.length);
    if (n) write(project, d);
    return n;
}

module.exports = { file, read, latest, stateOf, add, mark };
