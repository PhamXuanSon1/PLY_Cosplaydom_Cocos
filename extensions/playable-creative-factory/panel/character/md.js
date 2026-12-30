'use strict';
/** Markdown của file plan → HTML (tiêu đề, bảng, danh sách, đậm, code). Mọi chữ đều được escape. */
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>');
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.replace(/\\\|/g, '|').trim()));

function toHtml(text) {
    const out = [];
    let list = '';
    let rows = null;
    const close = () => {
        if (list) { out.push(`</${list}>`); list = ''; }
        if (rows) {
            const [head, ...body] = rows;
            out.push('<div class="tbl"><table><tr>' + head.map((c) => `<th>${c}</th>`).join('') + '</tr>' + body.map((r) => '<tr>' + r.map((c) => `<td>${c}</td>`).join('') + '</tr>').join('') + '</table></div>');
            rows = null;
        }
    };
    for (const line of String(text || '').split(/\r?\n/)) {
        let m;
        if (/^\s*\|/.test(line)) {
            if (list) close();
            if (/^\s*\|[\s|:-]+\|?\s*$/.test(line)) continue; // dòng gạch dưới tiêu đề bảng
            (rows = rows || []).push(cells(line));
        } else if ((m = /^(#{1,6})\s+(.*)/.exec(line))) {
            close();
            const n = Math.min(m[1].length + 1, 5);
            out.push(`<h${n}>${inline(m[2])}</h${n}>`);
        } else if ((m = /^\s*(?:([-*])|\d+[.)])\s+(.*)/.exec(line))) {
            const tag = m[1] ? 'ul' : 'ol';
            if (rows || (list && list !== tag)) close();
            if (!list) { out.push(tag === 'ol' ? `<ol start="${parseInt(line, 10) || 1}">` : '<ul>'); list = tag; }
            out.push(`<li>${inline(m[2])}</li>`);
        } else if (/^\s*-{3,}\s*$/.test(line)) {
            close();
            out.push('<hr>');
        } else if (line.trim()) {
            close();
            out.push(`<p>${inline(line)}</p>`);
        } else if (rows) close();
    }
    close();
    return out.join('');
}

module.exports = { toHtml };
