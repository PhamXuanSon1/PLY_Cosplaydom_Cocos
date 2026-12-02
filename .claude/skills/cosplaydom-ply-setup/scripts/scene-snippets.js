// Đoạn code dùng trong mcp__cocos-ply-cosplaydom__execute_javascript (context "scene", safety_checks=false).
// Copy phần cần dùng vào đầu script. Xong việc nhớ lưu: context "editor" ->
//   await Editor.Message.request('scene','save-scene'); await Editor.Message.request('scene','soft-reload');

const S = cc.director.getScene();
const G = n => cc.js.getClassByName(n);
const SG = S.getChildByPath('UI/Canvas3D/Scenes/ScaleGameplay');
const UI2D = 33554432, L_DRAWITEM = 1, L_MAKEUP = 2;

// Load asset theo uuid (sprite frame dùng "<uuid>@f9941")
const load = u => new Promise((res, rej) => cc.assetManager.loadAny({ uuid: u }, (e, a) => e ? rej(e) : res(a)));

function mk(name, parent, x = 0, y = 0, layer = UI2D) {
  const n = new cc.Node(name); n.layer = layer; n.addComponent(cc.UITransform);
  parent.addChild(n); n.setPosition(x, y, 0); return n;
}
function spr(n, sf) { const s = n.addComponent(cc.Sprite); s.sizeMode = 1; s.spriteFrame = sf; return s; }

// EventHandler: BẮT BUỘC set _componentId, nếu không khi lưu scene event bị rỗng.
function ev(target, compName, handler, data = '') {
  const e = new cc.EventHandler();
  e.target = target; e.component = compName; e._componentId = cc.js.getClassId(G(compName));
  e.handler = handler; e.customEventData = data; return e;
}

// Item kéo được. type: 0 ClickOnly, 1 DirectDraw, 2 DipAndDraw, 3 SnapToTarget, 4 DragAwayToFade
function item(n, type, cw, ch, ox = 0, oy = 0) {
  n.layer = L_DRAWITEM;
  const c = n.addComponent(cc.BoxCollider2D); c.size = new cc.Size(cw, ch); c.offset = new cc.Vec2(ox, oy);
  const d = n.addComponent(G('DrawItemController')); d.itemType = type;
  n.addComponent(G('DrawItemMovement'));
  const g = n.addComponent(G('DrawItemGraphic'));
  return { c, d, g };
}
function tip(itemNode, d, x, y) { // TipPoint ở ĐẦU dụng cụ
  const t = mk('TipPoint', itemNode, x, y, L_DRAWITEM); d.tipPoint = t; d.hitAtTipPoint = true; return t;
}

// Target trên nhân vật. parent là con của spine node -> toạ độ/size theo đơn vị spine.
function target(parent, name, x, y, w, h, id, charComp, opts = {}) {
  const n = mk(name, parent, x, y, L_MAKEUP);
  n.addComponent(cc.BoxCollider2D).size = new cc.Size(w, h);
  const t = n.addComponent(G('MakeupTarget'));
  t.targetCharacter = charComp; t.requiredMakeupID = id;
  t.continuousMode = opts.continuous ?? false; t.requiredDrawTimes = opts.times ?? 2; t.continuousRequiredSeconds = opts.seconds ?? 1;
  if (opts.off) t.multipleTurnOffSlots = opts.off;            // ['leg_freckles_L']
  if (opts.onSlot) { t.slotName = opts.onSlot; t.attachmentName = opts.onAtt; }
  if (opts.objOn) t.objectToTurnOn = opts.objOn;
  if (opts.objOff) { t.objectToTurnOff = opts.objOff; t.turnOffOnlyWhenDone = true; }
  return t;
}

// Bound attachment của slot, quy về toạ độ node cha của spine (charRoot)
function slotBounds(spineNode, slotName) {
  const sk = spineNode.getComponent('sp.Skeleton')._skeleton;
  const slot = sk.findSlot(slotName); const att = slot && slot.getAttachment(); if (!att) return null;
  const len = att.worldVerticesLength, arr = new Array(len).fill(0);
  att.computeWorldVertices(slot, 0, len, arr, 0, 2);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < len; i += 2) { x0 = Math.min(x0, arr[i]); x1 = Math.max(x1, arr[i]); y0 = Math.min(y0, arr[i + 1]); y1 = Math.max(y1, arr[i + 1]); }
  const s = spineNode.scale.x, p = spineNode.position;
  return { cx: (x0 + x1) / 2 * s + p.x, cy: (y0 + y1) / 2 * s + p.y, w: (x1 - x0) * s, h: (y1 - y0) * s,
           spine: { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 } };
}

// MapMakeupConfig mới
function mapCfg(name, targets, items, heartPos, progressPos, events, delay = 0) {
  const c = new (G('MapMakeupConfig'))();
  c.mapName = name; c.targetsInMap = targets; c.itemsInMap = items; c.heartSpawnPos = heartPos;
  c.progressUIPos = progressPos; c.OnMapCompleted = events; c.completeDelay = delay; return c;
}
