'use strict';
/*
 * Asset nào trong kho CreativeAssets.prefab mỗi creative thật sự cần, ước tính dung lượng, gom nhóm để build.
 *
 * Creative chỉ gọi asset bằng tên (CreativeAssets.find). Một asset "cần" khi tên nó xuất hiện:
 *   - ở bất kỳ chuỗi nào trong JSON creative (level, skin, params, text…);
 *   - dưới dạng chuỗi trong script gameplay (code gọi thẳng tên, vd. 'CreativeShelves');
 *   - trong mục của một JSON catalog trong kho (vd. CreativeShelves.json) mà khoá / id / name của mục đó đã "cần"
 *     (lặp tới khi không thêm được gì: kệ → ảnh kệ, icon món…).
 * JSON trong kho luôn giữ (nhỏ, là catalog). Asset scene tham chiếu trực tiếp không nằm trong kho: luôn vào build.
 * Bỏ sót một tên (code ghép tên động không qua catalog) thì creative đó thiếu ảnh: luôn chơi thử bản build nhóm.
 */
const fs = require('fs');
const path = require('path');
const store = require('./store');

const KHO = 'assets/9.Levels/creatives/CreativeAssets.prefab';
const LISTS = ['prefabs', 'sprites', 'materials', 'meshes', 'textures', 'audios', 'jsons'];

function walkFiles(dir, test, out = []) {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
    for (const e of ents) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walkFiles(p, test, out); else if (test(p)) out.push(p);
    }
    return out;
}

/** uuid → đường dẫn file asset (từ .meta trong assets/). */
function uuidMap(project) {
    const map = {};
    for (const m of walkFiles(path.join(project, 'assets'), (p) => p.endsWith('.meta'))) {
        try { const j = JSON.parse(fs.readFileSync(m, 'utf8')); if (j.uuid) map[j.uuid] = m.slice(0, -5); } catch (e) { /* bỏ qua */ }
    }
    return map;
}

/** Đọc kho: { file, data (mảng prefab), comp (index object component), entries: [{list, ref, uuid, name, file, size, json}] } */
function readKho(project, map) {
    const file = path.join(project, KHO);
    if (!fs.existsSync(file)) return null;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const comp = data.findIndex((o) => o && typeof o === 'object' && LISTS.every((k) => Array.isArray(o[k])));
    if (comp < 0) return null;
    map = map || uuidMap(project);
    const entries = [];
    for (const list of LISTS) {
        for (const it of data[comp][list]) {
            const ref = it && it.__uuid__;
            if (!ref) continue;
            const uuid = String(ref).split('@')[0];
            const f = map[uuid] || '';
            let size = 0;
            try { size = f ? fs.statSync(f).size : 0; } catch (e) { /* bỏ qua */ }
            entries.push({ list, ref, uuid, name: f ? path.basename(f).replace(/\.[^.]+$/, '') : '', file: f, size, json: list === 'jsons' });
        }
    }
    return { file, data, comp, entries };
}

/** Mọi chuỗi trong v. keys = true: lấy cả khoá object (khoá map trong creative, vd. skin.box: {"box_cloud": …}). */
function strings(v, out, keys = true) {
    if (typeof v === 'string') out.add(v);
    else if (Array.isArray(v)) for (const x of v) strings(x, out, keys);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (keys) out.add(k); strings(x, out, keys); }
    return out;
}

/** Tên asset mà script gameplay nhắc tới dưới dạng chuỗi '…' / "…" / `…`. */
function codeNames(project, names) {
    const all = walkFiles(path.join(project, 'assets'), (p) => p.endsWith('.ts')).map((f) => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return ''; } }).join('\n');
    const out = new Set();
    for (const n of names) if (n && (all.includes("'" + n + "'") || all.includes('"' + n + '"') || all.includes('`' + n + '`'))) out.add(n);
    return out;
}

/** Từ tập tên đã cần, lấy thêm tên trong các mục catalog có khoá / id / name nằm trong tập (một lượt). */
function expandCatalog(json, reach) {
    let added = false;
    // chỉ lấy giá trị của mục catalog, không lấy tên trường (beads, groupPositions…): tên trường trùng ở mọi mục,
    // lấy vào thì mục nào cũng "khớp khoá" và kéo theo cả catalog
    const add = (v) => { for (const s of strings(v, new Set(), false)) if (!reach.has(s)) { reach.add(s); added = true; } };
    const visit = (v) => {
        if (Array.isArray(v)) { for (const x of v) visit(x); return; }
        if (!v || typeof v !== 'object') return;
        for (const k of ['id', 'name', 'key']) if (typeof v[k] === 'string' && reach.has(v[k])) { add(v); return; }
        for (const [k, x] of Object.entries(v)) {
            if (reach.has(k) && x && typeof x === 'object') add(x);
            else visit(x);
        }
    };
    visit(json);
    return added;
}

/**
 * Phân tích: asset từng creative cần.
 * @returns {{kho, always:Set<string>, sets:Object<string,Set<string>>, rawTotal:number}}  sets[id] = tập ref (uuid trong prefab)
 */
function analyze(project, ids) {
    const map = uuidMap(project);
    const kho = readKho(project, map);
    if (!kho) return null;
    const byName = new Map();
    for (const e of kho.entries) if (e.name) { if (!byName.has(e.name)) byName.set(e.name, []); byName.get(e.name).push(e); }
    const names = [...byName.keys()];
    const fromCode = codeNames(project, names);
    const catalogs = kho.entries.filter((e) => e.json && e.file).map((e) => { try { return JSON.parse(fs.readFileSync(e.file, 'utf8')); } catch (err) { return null; } }).filter(Boolean);
    const always = new Set(kho.entries.filter((e) => e.json).map((e) => e.ref));
    for (const n of fromCode) for (const e of byName.get(n) || []) always.add(e.ref);
    const sets = {};
    for (const id of ids) {
        const c = store.readCreative(project, id);
        const reach = strings(c || {}, new Set());
        for (const n of fromCode) reach.add(n);
        for (let i = 0; i < 20; i++) { let more = false; for (const j of catalogs) more = expandCatalog(j, reach) || more; if (!more) break; }
        const s = new Set(always);
        for (const n of reach) for (const e of byName.get(n) || []) s.add(e.ref);
        sets[id] = s;
    }
    return { kho, always, sets, rawTotal: kho.entries.reduce((n, e) => n + e.size, 0) };
}

/**
 * Mô hình dung lượng từ một bản build có sẵn: phần kho chiếm bao nhiêu trong build/web-mobile (file native theo uuid),
 * rồi co dung lượng file mỗi mạng theo tỉ lệ. Không có bản build: ước tính thô (ảnh nén ~45% + base64).
 * @param {{channel, size}[]} files  file playable của bản build gốc
 */
function sizeModel(project, kho, files) {
    const wm = path.join(project, 'build', 'web-mobile');
    const all = walkFiles(wm, () => true);
    const wmTotal = all.reduce((n, f) => { try { return n + fs.statSync(f).size; } catch (e) { return n; } }, 0);
    const nativeOf = {};
    for (const f of all) {
        if (!/[\\/]native[\\/]/.test(f)) continue;
        const u = path.basename(f).replace(/\.[^.]+$/, '').split('@')[0];
        try { nativeOf[u] = (nativeOf[u] || 0) + fs.statSync(f).size; } catch (e) { /* bỏ qua */ }
    }
    const refBytes = {};
    let khoInBuild = 0;
    for (const e of kho.entries) {
        if (refBytes[e.ref] != null) continue;
        const b = nativeOf[e.uuid] != null ? nativeOf[e.uuid] : 0;
        refBytes[e.ref] = b; khoInBuild += b;
    }
    const exact = !!(wmTotal && khoInBuild && files && files.length);
    if (!exact) for (const e of kho.entries) refBytes[e.ref] = e.size; // thô: kích thước file gốc
    /** Ước tính dung lượng file của mỗi mạng khi kho chỉ còn tập refs. */
    const estimate = (refs) => {
        let keep = 0;
        for (const r of refs) keep += refBytes[r] || 0;
        const out = {};
        if (exact) {
            const drop = khoInBuild - keep;
            for (const f of files) out[f.channel] = Math.round(f.size * Math.max(0.05, 1 - drop / wmTotal));
        } else {
            const base = 1.6e6; // engine + code + scene, thô
            const est = Math.round((base + keep * 0.45) * 1.34);
            for (const f of files || []) out[f.channel] = est;
            if (!files || !files.length) out['*'] = est;
        }
        return out;
    };
    return { exact, estimate, refBytes, khoInBuild, wmTotal };
}

/** Tập các ref → bytes theo mô hình (để so nhóm). */
function bytesOf(refs, model) { let n = 0; for (const r of refs) n += model.refBytes[r] || 0; return n; }

/**
 * Gom creative thành nhóm build: mỗi nhóm một bản build với kho = hợp các asset của nhóm.
 * Tham lam: creative cần nhiều asset trước; cho vào nhóm thêm ít byte nhất mà ước tính vẫn dưới ngưỡng; không có thì nhóm mới.
 * @param {(refs:Set)=>boolean} fits  nhóm (hợp asset) còn dưới giới hạn mọi mạng không
 */
function plan(ids, sets, model, fits) {
    const order = [...ids].sort((a, b) => bytesOf(sets[b], model) - bytesOf(sets[a], model));
    const groups = [];
    for (const id of order) {
        let best = null, bestAdd = Infinity;
        for (const g of groups) {
            const u = new Set([...g.refs, ...sets[id]]);
            if (!fits(u)) continue;
            const add = bytesOf(u, model) - bytesOf(g.refs, model);
            if (add < bestAdd) { best = g; bestAdd = add; }
        }
        if (best) { best.ids.push(id); best.refs = new Set([...best.refs, ...sets[id]]); } else groups.push({ ids: [id], refs: new Set(sets[id]) });
    }
    // giữ thứ tự id ổn định trong nhóm, nhóm theo id đầu
    for (const g of groups) g.ids.sort();
    groups.sort((a, b) => a.ids[0].localeCompare(b.ids[0]));
    return groups;
}

/** Ghi bản kho chỉ còn các ref trong tập (giữ nguyên mọi thứ khác của prefab). */
function writePrunedKho(kho, refs, dst) {
    const data = JSON.parse(JSON.stringify(kho.data));
    const c = data[kho.comp];
    for (const list of LISTS) c[list] = c[list].filter((it) => it && it.__uuid__ && refs.has(it.__uuid__));
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, JSON.stringify(data, null, 2));
}

module.exports = { analyze, sizeModel, plan, writePrunedKho, readKho, bytesOf, KHO, LISTS };
