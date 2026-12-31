#!/usr/bin/env node
// In "công thức" của một scene Cosplaydom đã dựng xong: từng map → món, target, event, hint, FX.
// Dùng để chép cấu hình ver trước làm mẫu (không cần mở editor), hoặc lưu lại thành tài liệu tham khảo.
//
//   node .claude/skills/cosplaydom-ply-setup/scripts/scene-recipe.js assets/6.Scenes/PlayScene_3Man.scene > recipe.md
//   node ... scene-recipe.js <scene> --map 2          chỉ in map 2
//   git show <branch>:assets/6.Scenes/PlayScene_3Man.scene > tmp.scene && node ... scene-recipe.js tmp.scene
//
// Đọc file .scene (JSON) trực tiếp. Tên class script lấy từ uuid .ts.meta trong assets/ (nén uuid như Cocos).
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
const onlyMap = args.includes('--map') ? +args[args.indexOf('--map') + 1] : 0;
if (!file) { console.error('usage: scene-recipe.js <file.scene> [--map N]'); process.exit(1); }
const a = JSON.parse(fs.readFileSync(file, 'utf8'));
let root = path.resolve(path.dirname(file), '..', '..');
if (!fs.existsSync(path.join(root, 'assets', '7.Scripts'))) root = process.cwd(); // scene chép ra ngoài (git show) → chạy từ gốc project

// ---- tên class script: __type__ = uuid nén của .ts.meta
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function compress(u) {
  const h = u.replace(/-/g, ''); let s = h.slice(0, 5);
  for (let i = 5; i < 32; i += 3) { const v = parseInt(h.substr(i, 3), 16); s += B64[v >> 6] + B64[v & 63]; }
  return s;
}
const cls = {};
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, f.name);
    if (f.isDirectory()) walk(p);
    else if (f.name.endsWith('.ts.meta')) { try { cls[compress(JSON.parse(fs.readFileSync(p, 'utf8')).uuid)] = f.name.slice(0, -8); } catch (e) { } }
  }
})(path.join(root, 'assets'));
const T = o => o && (cls[o.__type__] || o.__type__);

// ---- tiện ích
const parent = {};
a.forEach((o, i) => { if (o && o._children) for (const c of o._children) parent[c.__id__] = i; });
const pathOf = i => { const p = []; while (i !== undefined && a[i]) { p.unshift(a[i]._name); i = parent[i]; } return p.slice(-4).join('/'); };
const nodeOf = ref => { if (!ref || ref.__id__ === undefined) return null; const o = a[ref.__id__]; return o.__type__ === 'cc.Node' ? ref.__id__ : (o.node ? o.node.__id__ : null); };
const nm = ref => { const n = nodeOf(ref); return n === null ? '∅' : a[n]._name; };
const comp = (ni, type) => (a[ni]._components || []).map(c => a[c.__id__]).find(o => T(o) === type);
const comps = ni => (a[ni]._components || []).map(c => T(a[c.__id__]));
const v3 = v => v ? `(${[v.x, v.y, v.z].filter(x => x !== undefined).map(x => +(+x).toFixed(1)).join(',')})` : '';
const uuidName = {};
function assetName(u) {
  if (!u) return '∅'; const base = u.split('@')[0];
  if (uuidName[base] === undefined) {
    uuidName[base] = '';
    (function walk(d) {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        if (uuidName[base]) return; const p = path.join(d, f.name);
        if (f.isDirectory()) walk(p);
        else if (f.name.endsWith('.meta') && fs.readFileSync(p, 'utf8').includes(base)) uuidName[base] = f.name.slice(0, -5);
      }
    })(path.join(root, 'assets'));
  }
  return uuidName[base] || base.slice(0, 8);
}
function events(list) {
  return (list || []).map(r => a[r.__id__]).filter(Boolean).map(e => {
    const t = nm(e.target); const c = (e._componentId && cls[e._componentId]) || e.component || '';
    return `${t}.${c ? c + '.' : ''}${e.handler}${e.customEventData ? `("${e.customEventData}")` : ''}`;
  }).join(' ; ');
}
const slots = l => (l || []).map(x => typeof x === 'object' ? (x.__id__ !== undefined ? a[x.__id__] : x) : { slotName: x }).map(o => o.attachmentName ? `${o.slotName}:${o.attachmentName}` : o.slotName);
const P = (k, v) => (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) ? '' : `${k}=${Array.isArray(v) ? '[' + v.join(',') + ']' : v}`;
const line = parts => parts.filter(Boolean).join(' · ');
const ITEM = ['Click', 'DirectDraw', 'Paint?', 'Snap', 'DragAwayToFade', 'Type5', 'Type6'];

function item(ni, idx) {
  const n = a[ni], d = comp(ni, 'DrawItemController'), g = comp(ni, 'DrawItemGraphic') || {}, mv = comp(ni, 'DrawItemMovement') || {};
  const out = [];
  out.push(`${idx}. **${n._name}**${n._active ? '' : ' (tắt sẵn)'} — ${ITEM[d.itemType] || d.itemType} · \`${pathOf(ni)}\` pos${v3(n._lpos)} scale ${(+n._lscale.x).toFixed(2)}`);
  const cols = (n._components || []).map(c => a[c.__id__]).filter(o => o.__type__ === 'cc.BoxCollider2D').map(o => `${Math.round(o._size.width)}×${Math.round(o._size.height)}@${v3(o._offset)}`);
  out.push('   - ' + line([P('makeupID', d.makeupID), P('extra', d.extraMakeupIDs), P('unlock', (d.requireItemsToUnlock || []).map(nm)), P('collider', cols),
    d.hitAtTipPoint ? 'hitAtTip' : '', d.tipPoint ? P('tip', nm(d.tipPoint)) : '', d.snapTarget ? P('snap', nm(d.snapTarget)) : '', d.hintDragTarget ? P('hintTo', nm(d.hintDragTarget)) : '',
    d.fadeOnRelease ? 'fadeOnRelease' : '', d.dragOffset && (d.dragOffset.x || d.dragOffset.y) ? P('dragOffset', v3(d.dragOffset)) : '',
    d.progressWhenStill ? 'progressWhenStill' : '', d.enableAutoComplete ? P('autoComplete', d.autoCompleteThreshold) : '',
    d.playFxOnComplete ? P('completeFx', d.completeFxToPlay) : '', d.drawFaceEffect ? P('faceFx', nm(d.drawFaceEffect)) : '',
    d.dragFollowSpeed !== undefined && d.dragFollowSpeed !== 10 ? P('followSpeed', d.dragFollowSpeed) : '',
    d.drawSound !== undefined ? P('drawSound', d.drawSound) : '', d.completeSound !== undefined ? P('completeSound', d.completeSound) : '']));
  out.push('   - ' + line([g.DragRotation && g.DragRotation.z ? P('DragRotation', g.DragRotation.z) : '', g.enableScaleOnDrag ? P('scaleOnDrag', g.dragScaleMultiplier) : '',
    g.closedSpriteObj ? P('closed', nm(g.closedSpriteObj)) : '', g.openSpriteObj ? P('open', nm(g.openSpriteObj)) : '',
    P('children', (n._children || []).map(c => a[c.__id__]._name + (a[c.__id__]._active ? '' : '°')))]));
  for (const k of ['OnGrabEvent', 'OnDropEvent', 'OnCompleteEvent', 'OnCancelEvent', 'OnStartDrawEvent'])
    if (d[k] && d[k].length) out.push(`   - ${k}: ${events(d[k])}`);
  // ảnh
  const imgs = [];
  (function walk(i, depth) {
    const sp = comp(i, 'cc.Sprite') || (a[i]._components || []).map(c => a[c.__id__]).find(o => o.__type__ === 'cc.Sprite');
    if (sp && sp._spriteFrame) imgs.push(`${a[i]._name}=${assetName(sp._spriteFrame.__uuid__)}`);
    if (depth < 2) for (const c of a[i]._children || []) walk(c.__id__, depth + 1);
  })(ni, 0);
  if (imgs.length) out.push('   - ảnh: ' + imgs.join(', '));
  return out.join('\n');
}

function target(ni) {
  const n = a[ni], t = comp(ni, 'MakeupTarget');
  if (!t) return `- ${n._name}: (không có MakeupTarget)`;
  const cols = (n._components || []).map(c => a[c.__id__]).filter(o => o.__type__ === 'cc.BoxCollider2D' || o.__type__ === 'cc.CircleCollider2D')
    .map(o => o._size ? `${Math.round(o._size.width)}×${Math.round(o._size.height)}` : `r${Math.round(o._radius)}`);
  const out = [`- **${n._name}** \`${pathOf(ni)}\` pos${v3(n._lpos)} · ` + line([P('makeupID', t.makeupID || t.requiredMakeupID), P('collider', cols),
    t.continuousMode ? `continuous ${t.continuousRequiredSeconds}s` : P('drawTimes', t.requiredDrawTimes),
    P('slot', t.slotName && `${t.slotName}:${t.attachmentName || ''}`), P('on', slots(t.multipleTurnOnSlots)), P('off', slots(t.multipleTurnOffSlots)),
    t.spineReveal ? 'SpineReveal' : '', t.fadeIn === false ? 'noFade' : '', t.objectToTurnOn ? P('objOn', nm(t.objectToTurnOn)) : '', t.objectToTurnOff ? P('objOff', nm(t.objectToTurnOff)) : '',
    t.turnOffOnlyWhenDone ? 'offWhenDone' : ''])];
  for (const k of ['OnAppliedEvent', 'OnStartEvent', 'OnProgressEvent']) if (t[k] && t[k].length) out.push(`  - ${k}: ${events(t[k])}`);
  return out.join('\n');
}

// ---- managers
const byType = ty => a.find(o => o && T(o) === ty);
const gm = byType('GameManager'), dm = byType('DrawItemManager'), hm = byType('HandHintManager');
const print = s => console.log(s);
print(`# Công thức scene \`${path.basename(file)}\`\n`);
if (gm) print(line([P('hasMapIntro', gm.hasMapIntro), P('testStartMap', gm.testStartMap), P('storeFromMap', gm.storeFromMap), P('introObjects', (gm.listObjectInIntro || []).map(nm)),
  P('slideNodes', (gm.slideNodes || []).map(nm)), P('fadeNodes', (gm.fadeNodes || []).map(nm))]));
if (dm) print(line([P('makeupIDs', dm.availableMakeupIDs), P('heartMode', dm.heartRewardMode), P('totalItemsRequired', a.filter(o => o && 'totalItemsRequired' in o).map(o => `${nm(o.node)}=${o.totalItemsRequired}`))]));
if (dm) print('Nhóm tim: ' + (dm.heartRewardGroups || []).map(r => a[r.__id__]).map(g => `${g.groupName || ''}[${[...(g.requiredItems || []), ...(g.requiredTargets || [])].map(nm).join(',')}]`).join(' '));
const snd = byType('Ply_SoundManager');
if (snd && snd.fxAudio) { const fx = a[snd.fxAudio.__id__]; const c = k => fx[k] && a[fx[k].__id__] && a[fx[k].__id__].clip ? assetName(a[fx[k].__id__].clip.__uuid__) : '∅'; print(`Tiếng vui/giận: happy=${c('happy')} wrong=${c('wrong')}`); }

const maps = gm ? (gm.maps || []).map(r => a[r.__id__]) : [];
maps.forEach((m, i) => {
  if (onlyMap && onlyMap !== i + 1) return;
  print(`\n## Map ${i + 1}: ${m.mapName || m.name || ''}`);
  print(line([P('objects', (m.objects || []).map(nm)), m.openStore ? 'openStore' : '']));
  for (const r of m.poses || []) { const p = a[r.__id__]; print(`- pose ${nm(p.node)} pos${v3(p.position)} scale ${typeof p.scale === 'object' ? v3(p.scale) : p.scale}${p.poseDuration ? ' ' + p.poseDuration + 's' : ''}`); }
  for (const k of ['OnMapStart', 'onMapStart', 'OnMapStartEvent']) if (m[k] && m[k].length) print(`- On Map Start: ${events(m[k])}`);
  const mc = dm && dm.mapConfigs[i] ? a[dm.mapConfigs[i].__id__] : null;
  const hint = hm && hm.mapHints && hm.mapHints[i] ? a[hm.mapHints[i].__id__] : null;
  if (hint) print(`- Hint: ` + line([P('delay', hint.customDelayBeforeHint), P('order', (hint.orderedHintItems || []).map(nm))]));
  if (!mc) return;
  print(`- completeDelay ${mc.completeDelay} · OnMapCompleted: ${events(mc.OnMapCompleted)}`);
  print(`\n### Món (${mc.itemsInMap.length})`);
  mc.itemsInMap.forEach((r, j) => { const ni = nodeOf(r); if (ni !== null) print(item(ni, j + 1)); });
  print(`\n### Target (${mc.targetsInMap.length})`);
  mc.targetsInMap.forEach(r => { const ni = nodeOf(r); if (ni !== null) print(target(ni)); });
});

// ---- FX / script phụ đáng chú ý (FoamLayer, SpineMaskReveal, ParticleSystem2D)
print('\n## FX');
a.forEach((o, i) => {
  if (!o || o.__type__ !== 'cc.Node') return;
  const c = comps(i).filter(t => ['FoamLayer', 'FoamStamp', 'SpineMaskReveal', 'FollowNode', 'cc.ParticleSystem2D'].includes(t));
  if (!c.length) return;
  const ps = (o._components || []).map(x => a[x.__id__]).find(x => x.__type__ === 'cc.ParticleSystem2D');
  const pinfo = ps ? ' · ' + line([P('tex', ps._spriteFrame && assetName(ps._spriteFrame.__uuid__)), P('total', ps._totalParticles), P('rate', ps.emissionRate), P('life', `${ps.life}±${ps.lifeVar}`),
    P('angle', `${ps.angle}±${ps.angleVar}`), P('speed', `${ps.speed}±${ps.speedVar}`), P('gravity', v3(ps.gravity)), P('size', `${ps.startSize}±${ps.startSizeVar}→${ps.endSize}`),
    P('spin', `${ps.startSpin}±${ps.startSpinVar}→${ps.endSpin}±${ps.endSpinVar}`), P('posVar', v3(ps.posVar)), P('posType', ps._positionType)]) : '';
  const fl = comp(i, 'FoamLayer'); const fi = fl ? ` · rinse=${nm(fl.rinseTarget)} r=${fl.zoneRadius} rate=${fl.rate}` : '';
  const ff = comp(i, 'FollowNode'); const fo = ff ? ` · follow=${nm(ff.target || ff.targetNode)}` : '';
  print(`- \`${pathOf(i)}\`${o._active ? '' : ' (tắt)'} [${c.join(',')}]${fi}${fo}${pinfo}`);
});
