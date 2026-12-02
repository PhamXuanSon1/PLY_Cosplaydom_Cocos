// Dán vào mcp__Claude_Browser__javascript_tool sau khi preview (http://localhost:7457/) load xong
// (cc.director.getScene() khác null). Viewport phải >= 768 rộng (mobile emulation không nhận chuột).
// Nếu document.hidden === true (pane ẩn) game chạy chậm -> thao tác dễ lỡ frame.
window.C = await System.import('cc');                  // cc global của preview thiếu nhiều export
window.sl = ms => new Promise(r => setTimeout(r, ms));
window.SG = cc.director.getScene().getChildByPath('UI/Canvas3D/Scenes/ScaleGameplay');
window.N = p => SG.getChildByPath(p);                  // giữ tham chiếu node TRƯỚC khi kéo (kéo xong node đổi cha)
const _cv = document.querySelector('canvas');
const _cam = cc.director.getScene().getChildByPath('UI/Canvas3D/UICam').getComponent(C.Camera);
window.ev = (t, x, y) => _cv.dispatchEvent(new MouseEvent(t, { clientX: x, clientY: y, bubbles: true, button: 0, buttons: t === 'mouseup' ? 0 : 1 }));
window.P = n => { const o = new C.Vec3(); _cam.worldToScreen(n.worldPosition, o); const r = _cv.getBoundingClientRect();
  return [r.left + o.x * r.width / _cv.width, r.top + r.height - o.y * r.height / _cv.height]; };

// Kéo node đi (dx,dy) hoặc tới node khác
window.drag = async (n, dx, dy, toNode) => { let [x, y] = P(n); const [x1, y1] = toNode ? P(toNode) : [x + dx, y + dy];
  ev('mousedown', x, y); await sl(40); for (let i = 1; i <= 20; i++) { ev('mousemove', x + (x1 - x) * i / 20, y + (y1 - y) * i / 20); await sl(35); } ev('mouseup', x1, y1); };
window.click = async n => { const [x, y] = P(n); ev('mousedown', x, y); await sl(60); ev('mouseup', x, y); };

// Cầm item, đưa TipPoint vào target rồi giữ (vd chai nước chạm bông)
window.tipTo = async (item, tgt) => { const tp = item.getChildByName('TipPoint'); let [x, y] = P(item);
  ev('mousedown', x, y); await sl(80); ev('mousemove', x + 1, y + 1); await sl(150);
  for (let k = 0; k < 3; k++) { const [tx, ty] = P(tgt), t = P(tp); const gx = x + (tx - t[0]), gy = y + (ty - t[1]);
    for (let i = 1; i <= 8; i++) { ev('mousemove', x + (gx - x) * i / 8, y + (gy - y) * i / 8); await sl(30); } x = gx; y = gy; await sl(100); }
  for (let i = 0; i < 10; i++) { ev('mousemove', x + ((i % 2) ? 6 : -6), y); await sl(30); }
  ev('mouseup', x, y); };

// Cầm item vẽ: quẹt ngang qua từng target `times` lần (ra-vào target = 1 lần vẽ), tính bù TipPoint
window.stroke = async (item, targets, times = 2) => { const tp = item.getChildByName('TipPoint'); let [x, y] = P(item);
  ev('mousedown', x, y); await sl(80); ev('mousemove', x + 1, y + 1); await sl(80);
  for (const t of targets) for (let k = 0; k < times; k++) {
    const [tx, ty] = P(t), tip = P(tp); const ox = tip[0] - x, oy = tip[1] - y; const ax = tx - ox - 60, bx = tx - ox + 60, yy = ty - oy;
    for (let i = 1; i <= 6; i++) { ev('mousemove', x + (ax - x) * i / 6, y + (yy - y) * i / 6); await sl(30); } x = ax; y = yy;
    for (let i = 1; i <= 10; i++) { ev('mousemove', ax + (bx - ax) * i / 10, yy); await sl(30); } x = bx;
    for (let i = 1; i <= 5; i++) { ev('mousemove', bx + 80 * i / 5, yy); await sl(30); } x = bx + 80; }
  window.release = () => ev('mouseup', x, y); release(); };

// Trạng thái nhanh
window.state = () => { const s = cc.director.getScene();
  const dim = s.getChildByPath('Manager/DrawItemManager').getComponent('DrawItemManager');
  const di = s.getChildByPath('Manager/DrawInputManager').getComponent('DrawInputManager');
  return JSON.stringify({ map: dim.currentMapIndex, store: di.isGoToStoreOnClickEnabled, hidden: document.hidden,
    items: s.getComponentsInChildren('DrawItemController').map(d => d.node.name + ':' + (d.isCompleted ? 1 : 0)).join(' '),
    targets: s.getComponentsInChildren('MakeupTarget').map(t => t.node.name + ':' + (t.isApplied ? 1 : 0)).join(' ') }); };

// Đo animation zoom: thả tay rồi log scale spine mỗi 100ms
window.recScale = async (spinePath, ms = 1600) => { const n = N(spinePath); const t0 = performance.now(), out = [];
  while (performance.now() - t0 < ms) { out.push(((performance.now() - t0) / 1000).toFixed(2) + ':' + n.scale.x.toFixed(3)); await sl(100); } return out.join(' '); };

// Ví dụ chạy (Rapunzel ver43):
// const M1='Scene/rapunze/ItemMap1/', I2='Scene/Item Map 2/', T='Scene/rapunze/rapunzelSpine/Map2Targets/';
// for (const [n,dx,dy] of [['Shirt',-150,80],['Pants',150,80],['Shoe_L',-120,-120],['Shoe_R',120,-120]]) { await drag(N(M1+n),dx,dy); await sl(1000); }
// await click(N(I2+'Bandage_01')); await sl(800);
// await tipTo(N(I2+'Micellar_water'), N(I2+'Bandage_02/WetTarget')); await sl(900);
// await stroke(N(I2+'Bandage_02'), ['Clean_Leg_L','Clean_Leg_R','Clean_Arm_R','Clean_Arm_L'].map(t=>N(T+t)));
// ...; state();
// Store: chặn window.open rồi click bất kỳ, xem console có 'Gotostore' / 'CTA_CLICKED'.
'preview helpers ready';
