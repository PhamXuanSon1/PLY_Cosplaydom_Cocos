/*
 * Danh sách chọn creative trong hộp Build của Creative Board (panel/board.js).
 * Chỉ dựng HTML và tính lựa chọn; dữ liệu rows lấy từ batch.check(). Không phụ thuộc Node hay editor.
 */
module.exports = (function () {
    'use strict';
    var esc = function (t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var ST = { pending: 'Chờ duyệt', approved: 'Đã duyệt', done: 'Xong', rejected: 'Bị loại', mixed: 'Ý kiến khác nhau', error: 'Lỗi' };

    function when(iso) { if (!iso) return ''; var d = new Date(iso), z = function (n) { return (n < 10 ? '0' : '') + n; }; return z(d.getDate()) + '/' + z(d.getMonth() + 1); }

    /** Nhãn tình trạng build: { text, tone: 'ok' | 'warn' | '', title } */
    function buildLabel(b) {
        if (!b || b.state === 'none') return { text: 'Chưa build', tone: '', title: 'Chưa có trong lần build hàng loạt nào' };
        var where = (b.round ? ' ' + b.round : '') + ' ' + when(b.at);
        var nets = (b.channels || []).length;
        var info = b.manual ? 'Được đánh dấu tay là đã build' : 'Build lần cuối: ' + new Date(b.at).toLocaleString() + (b.round ? ', đợt ' + b.round : '') + ', ' + nets + ' mạng: ' + (b.channels || []).join(', ');
        if (b.state === 'changed') return { text: 'Sửa sau build', tone: 'warn', title: 'Creative đã đổi sau lần build. ' + info };
        return { text: 'Đã build' + where + (b.manual ? '' : ' · ' + nets + ' mạng'), tone: 'ok', title: info };
    }

    function idsOf(rows, test) { return rows.filter(test).map(function (r) { return r.id; }); }

    /** Các nút chọn nhanh: [{ key, label, ids }] */
    function quick(rows) {
        var out = [{ key: 'need', label: 'Chưa build', ids: idsOf(rows, function (r) { return r.need; }) }];
        var rounds = [];
        rows.forEach(function (r) { if (r.round && rounds.indexOf(r.round) < 0) rounds.push(r.round); });
        rounds.sort(function (a, b) { return a.localeCompare(b, 'en', { numeric: true }); }).forEach(function (v) {
            out.push({ key: 'r:' + v, label: 'Đợt ' + v, ids: idsOf(rows, function (r) { return r.round === v; }) });
        });
        var none = idsOf(rows, function (r) { return !r.round; });
        if (rounds.length && none.length) out.push({ key: 'r:', label: 'Chưa xếp đợt', ids: none });
        out.push({ key: 'all', label: 'Tất cả', ids: idsOf(rows, function () { return true; }) }, { key: 'off', label: 'Bỏ tích hết', ids: [] });
        return out;
    }

    function same(a, b) { return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }

    /**
     * HTML danh sách. o: { rows, picked: [id], names: {id: tên file}, namesChannel, labels: bool (cho sửa "Tên khi build") }
     * Ô tích: input[data-pick=<id>]; nút chọn nhanh: button[data-quick=<key>]; nút đánh dấu: button[data-mark=on|off].
     */
    function html(o) {
        var rows = o.rows || [], picked = o.picked || [], names = o.names || {};
        if (!rows.length) return '<div class="pk-empty">Chưa có creative nào được duyệt.</div>';
        var bar = quick(rows).map(function (q) {
            return '<button type="button" data-quick="' + esc(q.key) + '"' + (q.ids.length && same(q.ids, picked) ? ' class="on"' : '') + (q.key !== 'off' && !q.ids.length ? ' disabled' : '') + '>' + esc(q.label) + (q.key === 'off' ? '' : ' <b>' + q.ids.length + '</b>') + '</button>';
        }).join('');
        var body = rows.map(function (r) {
            var b = buildLabel(r.build), on = picked.indexOf(r.id) >= 0;
            return '<tr' + (on ? ' class="on"' : '') + '><td><input type="checkbox" data-pick="' + esc(r.id) + '" aria-label="Build ' + esc(r.id) + '"' + (on ? ' checked' : '') + '></td>' +
                '<td class="pk-id">' + esc(r.id) + '</td>' +
                '<td class="pk-nm" title="' + esc(r.name) + '">' + esc(r.name) + (r.status !== 'approved' ? ' <span class="pk-st warn">' + ST[r.status] + '</span>' : '') +
                ((r.late || []).length ? ' <span class="pk-st warn" title="' + esc(r.late.map(function (v) { return v.by + (v.note ? ': ' + v.note : ''); }).join('\n')) + '">' + esc(r.late.map(function (v) { return v.by; }).join(', ')) + ' chọn khác sau khi dev quyết</span>' : '') + '</td>' +
                '<td>' + (r.round ? esc(r.round) : '<span class="pk-dim">–</span>') + '</td>' +
                '<td><span class="pk-st ' + b.tone + '" title="' + esc(b.title) + '">' + esc(b.text) + '</span></td>' +
                (o.labels ? '<td><input data-label="' + esc(r.id) + '" value="' + esc(r.label) + '" placeholder="' + esc(r.id) + '" aria-label="Tên khi build của ' + esc(r.id) + '"></td>' : '') +
                '<td class="pk-fn">' + esc(names[r.id] || '') + '</td></tr>';
        }).join('');
        var ticked = rows.filter(function (r) { return picked.indexOf(r.id) >= 0; });
        var marked = ticked.length && ticked.every(function (r) { return r.build.manual; });
        return '<div class="pk-bar">' + bar + '</div>' +
            '<div class="pk-wrap"><table class="pk"><thead><tr><th></th><th>Id</th><th>Creative</th><th>Đợt</th><th>Tình trạng</th>' + (o.labels ? '<th>Tên khi build</th>' : '') + '<th>Tên file' + (o.namesChannel ? ' (' + esc(o.namesChannel) + ')' : '') + '</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
            '<div class="pk-foot"><span>Đang tích <b>' + ticked.length + '</b> / ' + rows.length + ' <span class="pk-dim">· giữ Shift để tích cả dãy</span></span>' +
            '<button type="button" data-mark="' + (marked ? 'off' : 'on') + '"' + (ticked.length ? '' : ' disabled') + ' title="Dùng cho bản đã giao từ trước, không cần build lại. Không tạo file.">' + (marked ? 'Bỏ đánh dấu đã build' : 'Đánh dấu đã build') + '</button></div>';
    }

    /** Tích / bỏ tích một bản; giữ Shift thì cả dãy từ bản bấm lần trước (last) tới bản này. Trả danh sách id mới. */
    function toggle(rows, picked, id, on, last) {
        var order = rows.map(function (r) { return r.id; }), a = order.indexOf(last), b = order.indexOf(id);
        var range = last && a >= 0 ? order.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
        return order.filter(function (x) { return range.indexOf(x) >= 0 ? on : picked.indexOf(x) >= 0; });
    }

    /** Câu nói rõ thư mục đợt đã có gì (existing từ batch.check). */
    function existingText(x) {
        if (!x) return '';
        var t = [];
        if (x.replace.length) t.push('thay file của ' + x.replace.length + ' creative đang tích');
        if (x.keep.length) t.push('giữ nguyên ' + x.keep.length + ' creative khác');
        return t.length ? 'Thư mục này đã có kết quả: ' + t.join(', ') + '.' : '';
    }

    var CSS = '.pk-bar{display:flex;flex-wrap:wrap;gap:5px}.pk-bar button{height:26px;padding:0 9px;font-size:12px}.pk-bar button b{font-weight:700;margin-left:4px}.pk-bar button.on{outline:2px solid #5b8cff;outline-offset:-1px}' +
        '.pk-wrap{max-height:300px;overflow:auto;border:1px solid var(--line);border-radius:8px}.pk{width:100%;border-collapse:collapse;font-size:12px}' +
        '.pk th{position:sticky;top:0;z-index:1;background:var(--panel2);text-align:left;font-weight:600;color:var(--mute,var(--muted));padding:5px 7px;white-space:nowrap}' +
        '.pk td{padding:4px 7px;border-top:1px solid var(--line);vertical-align:middle}.pk tr.on td{background:rgba(79,140,255,.09)}' +
        '.pk input[type=checkbox]{width:16px;height:16px;margin:0;cursor:pointer}.pk input[data-label]{width:120px;height:24px;padding:0 6px}' +
        '.pk-id{font-family:ui-monospace,Consolas,monospace;white-space:nowrap}.pk-nm{max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '.pk-fn{font-family:ui-monospace,Consolas,monospace;font-size:11px;word-break:break-all}.pk-dim{opacity:.6}' +
        '.pk-st{display:inline-block;white-space:nowrap}.pk-st.ok{color:#5fd99a}.pk-st.warn{color:#f0b53c}' +
        '.pk-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px}.pk-foot button{height:26px;padding:0 9px;font-size:12px}.pk-empty{padding:10px 0}' +
        '@media (max-width:640px){.pk th:nth-child(3),.pk td:nth-child(3),.pk th:last-child,.pk td:last-child{display:none}}';

    return { html: html, quick: quick, toggle: toggle, buildLabel: buildLabel, existingText: existingText, CSS: CSS };
})();
