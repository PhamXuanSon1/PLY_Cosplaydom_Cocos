#!/usr/bin/env node
'use strict';
/*
 * Thử nhanh một món, một màn hoặc cả ver trên preview mà không phải viết kịch bản:
 * máy tự chơi (web/autoplay.js) theo thứ tự gợi ý, chụp lúc đang làm và lúc xong từng món, ghép thành <out>/sheet.png.
 *
 *   node autotest.js --url http://localhost:7456 --out <thư mục> --map 2                   chơi trọn màn 2
 *   node autotest.js --url http://localhost:7456 --out <thư mục> --map 2 --item Eyeliner   chỉ món Eyeliner (món trước coi như đã xong)
 *   node autotest.js ... --map 2 --item EyeBrush,Eyeliner                                  từ EyeBrush tới Eyeliner
 *   node autotest.js --url http://localhost:7456 --out <thư mục>                           từ đầu tới lúc ra store
 * Tuỳ chọn: --speed <k> (mặc định 3), --landscape, --size WxH
 * Exit 0 khi chơi được hết phần cần thử và trang không có lỗi JS.
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const opt = { speed: '3' };
const pass = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--url', '--out', '--map', '--item', '--speed'].includes(a)) opt[a.slice(2)] = argv[++i];
    else if (a === '--landscape') pass.push(a);
    else if (a === '--size') pass.push(a, argv[++i]);
    else { console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].split('/*')[1]); process.exit(a === '--help' || a === '-h' ? 0 : 2); }
}
if (!opt.url || !opt.out) { console.error('Lỗi: cần --url và --out (xem --help)'); process.exit(2); }
if (opt.item && !opt.map) { console.error('Lỗi: --item cần kèm --map'); process.exit(2); }

/** Chạy trong trang. names: các món cần thử (rỗng = tới hết màn mapNo, hoặc hết ver khi mapNo = 0). */
function setup(names, mapNo) {
    const comp = (n) => cc.director.getScene().getComponentInChildren(n);
    const dm = comp('DrawItemManager'), di = comp('DrawInputManager'), hm = comp('HandHintManager');
    const isDraw = (it) => it.itemType === 1 || it.itemType === 2;
    const match = (it, id) => (it.matchesMakeupID ? it.matchesMakeupID(id) : it.makeupID === id);
    const targets = (it, m) => dm.mapConfigs[m].targetsInMap.filter((t) => t && match(it, t.requiredMakeupID));
    const orderOf = (m) => { const h = hm && hm.getMapConfig(m); return [...new Set([...((h && h.orderedHintItems) || []), ...dm.mapConfigs[m].itemsInMap].filter(Boolean))]; };
    const start = dm.currentMapIndex;
    let watch = [];
    if (names.length) {
        const order = orderOf(start), at = names.map((n) => order.findIndex((it) => it.node.name === n));
        const miss = names.filter((n, i) => at[i] < 0);
        if (miss.length) throw new Error('Màn ' + (start + 1) + ' không có món ' + miss.join(', ') + '. Các món: ' + order.map((it) => it.node.name).join(', '));
        const from = Math.min(...at);
        di.isGoToStoreOnClickEnabled = false; // màn chạm đâu cũng ra store: tắt đi thì mới thử được từng món
        watch = order.slice(from, Math.max(...at) + 1);
        for (const it of order.slice(0, from)) {
            if (isDraw(it)) for (const t of targets(it, start)) if (!t.isApplied) t.completeInstantly(false);
            if (!it.isCompleted) it.completeInstantly(false);
        }
    }
    const done = new Map(), t0 = performance.now();
    const T = window.__autotest = { key: 'bat_dau', finished: false, done };
    let held = null, since = 0;
    const tick = () => {
        if (T.finished) return;
        const m = dm.currentMapIndex, now = performance.now(), cur = di.currentDrawItemController;
        if (cur !== held) { held = cur; since = now; }
        if (held && now - since > 700) T.key = held.node.name + '_dang_lam';
        for (let i = start; i <= Math.min(m, dm.mapConfigs.length - 1); i++) for (const it of orderOf(i)) {
            const id = (i + 1) + ':' + it.node.name;
            if (done.has(id) || (names.length && !watch.includes(it))) continue;
            const ts = isDraw(it) ? targets(it, i) : [];
            if (i < m || (ts.length ? ts.every((t) => t.isApplied) && cur !== it : it.isCompleted)) { done.set(id, Math.round((now - t0) / 100) / 10); if (i === m) T.key = it.node.name + '_xong'; }
        }
        const st = window.__plyAutoPlay.state();
        const enough = names.length ? done.size >= watch.length : mapNo && m >= mapNo;
        if (enough || st.over) {
            T.finished = true; T.ok = enough || (!names.length && !/^Kẹt|lỗi|không có kiểu/.test(st.note)); T.note = enough ? 'Đã làm xong phần cần thử.' : st.note;
            window.__plyAutoPlay.set(false);
            setTimeout(() => { T.key = 'ket_thuc'; T.end = true; }, 900); // chờ hiệu ứng cuối
        }
    };
    window.__pcfNoBar = true;
    window.__plyAutoPlay.set(true);
    setInterval(tick, 40);
    return 'ok';
}

const base = new URL(opt.url);
if (opt.map) base.searchParams.set('map', opt.map);
const names = (opt.item || '').split(',').map((s) => s.trim()).filter(Boolean);
const mapNo = +opt.map || 0;
const out = path.resolve(opt.out);
fs.rmSync(path.join(out, 'result.json'), { force: true });
if (fs.existsSync(out)) for (const f of fs.readdirSync(out)) if (/^(\d{3}_.*|sheet)\.png$/.test(f)) fs.rmSync(path.join(out, f)); // ảnh của lần thử trước
fs.mkdirSync(out, { recursive: true });
const comp = (n) => `cc.director.getScene().getComponentInChildren('${n}')`;
const steps = [
    { waitFor: `${comp('DrawItemManager')} && ${comp('DrawInputManager')} && ${mapNo ? `${comp('DrawItemManager')}.currentMapIndex===${mapNo - 1} && !${comp('DrawItemManager')}.isSwitchingMap && ` : ''}!(${comp('IntroLogo')}||{}).IsPlaying`, timeout: 20000 },
    // trang preview của Cocos có máy giả lập riêng: phải bấm nút Rotate thì game mới sang ngang
    ...(pass.includes('--landscape') ? [{ eval: "(function(){var b=[].slice.call(document.querySelectorAll('button,div,span')).find(function(e){return !e.children.length&&e.textContent.trim()==='Rotate'});if(b)b.click();return !!b})()" }, { wait: 1500 }] : []),
    { eval: fs.readFileSync(path.join(__dirname, '..', 'web', 'autoplay.js'), 'utf8') },
    { waitFor: 'window.__plyAutoPlay && window.__plyAutoPlay.state().ready', timeout: 10000 },
    { eval: `(${setup})(${JSON.stringify(names)}, ${mapNo})` },
    { watch: { key: 'window.__autotest && window.__autotest.key', until: '!window.__autotest || window.__autotest.end', timeout: 150000 } },
    { eval: '(function(){var a=window.__autotest;return a?{ok:!!a.ok,note:a.note||"Hết giờ",done:Array.from(a.done)}:null})()' },
];
const stepsFile = path.join(out, 'steps.json');
fs.writeFileSync(stepsFile, JSON.stringify(steps));
cp.spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'playtest.js'), '--url', base.href, '--steps', stepsFile, '--out', out, '--speed', opt.speed, '--boot', '40000', '--sheet', ...pass], { stdio: 'ignore', windowsHide: true });

let r = null;
try { r = JSON.parse(fs.readFileSync(path.join(out, 'result.json'), 'utf8')); } catch (e) { console.error('Lỗi: playtest không chạy được'); process.exit(1); }
const last = r.evals[r.evals.length - 1] || {}, res = last.value, prep = r.evals.find((e) => e.error);
console.log((res && res.ok ? 'ĐẠT' : 'CHƯA ĐẠT') + ': ' + (prep ? prep.error.split('\n')[0] : res ? res.note : 'không vào được màn'));
if (res) console.log('Món đã xong: ' + (res.done.map(([n, t]) => `${n} (${t}s)`).join(', ') || 'chưa món nào'));
console.log('Lỗi JS: ' + (r.errors.length ? '\n  ' + r.errors.slice(0, 8).map((e) => e.split('\n')[0]).join('\n  ') : 'không'));
if (r.sheet) console.log('Ảnh ghép: ' + path.join(out, 'sheet.png'));
process.exit(res && res.ok && !r.errors.length ? 0 : 1);
