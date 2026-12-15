---
name: cosplaydom-ply-setup
description: "Dựng 1 version PLY Cosplaydom mới (map 1 cởi đồ, map 2 làm sạch/makeup, chuyển map zoom, map 3 bàn đồ + ra store) trong PlayScene từ kịch bản/brief/video của user. Dùng khi user đưa kịch bản, ảnh brief, video walkthrough, hoặc nói 'setup ver mới', 'làm map 1/2/3', 'giống ver trước' cho project PLY_Cosplaydom_Cocos."
---

# Cosplaydom PLY – setup version mới từ kịch bản

Project: Cocos Creator 3.8.8, scene duy nhất `assets/6.Scenes/PlayScene.scene`, mỗi version là 1 branch `Cosplaydom_verXX_<tên>`.
Thao tác scene qua Funplay Cocos MCP (đọc skill `funplay-cocos-mcp-workflow`). Mọi chỉnh scene làm bằng
`execute_javascript` context `scene` (safety_checks=false khi code có `\n` hoặc đường dẫn), rồi **luôn** lưu bằng
editor: `await Editor.Message.request('scene','save-scene')`. Sau khi lưu, `soft-reload` để Inspector cập nhật.

Script hỗ trợ trong thư mục này:
- `scripts/mkanim.js` – sinh file `.anim` (vector track scale/position) không cần mở Animation editor.
- `scripts/scene-snippets.js` – các đoạn code scene-context hay dùng (tạo node, item, target, EventHandler…).
- `scripts/preview-helpers.js` – dán vào `mcp__Claude_Browser__javascript_tool` để tự chơi thử trên preview.

---

## 0. Đọc input của user

1. **Kịch bản/brief ảnh**: số map, item từng map, thứ tự, text, ảnh "after" (AnhDemo), hand hint.
2. **Video walkthrough** (nếu có): cắt contact sheet để xem nhanh, rồi cắt dày ở đoạn quan trọng:
   ```bash
   ffmpeg -v error -i "<video>" -vf "fps=1,scale=240:-1,tile=8x3" <scratchpad>/sheet_%02d.jpg
   ffmpeg -v error -ss 8 -t 6 -i "<video>" -vf "fps=2,scale=360:-1,tile=6x2" <scratchpad>/b_%02d.jpg
   ```
   Ghi lại: thứ tự cởi đồ, item nào click/kéo/vẽ, vị trí item trên màn, màu/biến đổi item, cách chuyển map.
3. **Asset** của version: `assets/3.Sprites/<Ver>/` (ảnh item) và `assets/0.Spines/<Ver>Json/` (spine). Ghép
   contact sheet ảnh item bằng PIL để nhìn từng ảnh là gì.
4. Nếu chi tiết nào không rõ và ảnh hưởng gameplay (thứ tự, item nào làm gì) → hỏi user; còn lại theo mặc định ở dưới.

## 1. Khảo sát scene + spine

- Cấu trúc chuẩn (dưới `UI/Canvas3D/Scenes/ScaleGameplay`):
  - `Bg`, `LogoLeft/KhungDen/AnhDemo` (ảnh after → gán sprite ảnh demo của ver).
  - `Scene/<charRoot>` (có `Animation` + `PhysicsSyncAfterAnim`) → `<charSpine>` (sp.Skeleton + `Character` +
    `SpineEmotionController`), con: `HeartSpawnPOs`, `CircleFillWhite`(progress), `HeartSpawnPOsMap3`, `Map2Targets`, `Map3Targets`.
  - `Scene/Item Map 2`, `Scene/Table/{Image/P2_table_3, Item Map 3}`, `Tut/Hand`.
- Managers (`Manager/...`): `GameManager` (list object từng map + `map2ToMap3Sequence`), `DrawItemManager`
  (`mapConfigs`, `heartRewardGroups`, `availableMakeupIDs`), `HandHintManager` (`mapX_Hints`, `delayBeforeHint`),
  `DrawInputManager` (`drawItemLayerMask=1`, `makeupTargetLayer=2`, `enableGoToStoreOnClick`), `CharacterManager`,
  `ProgressTrackingManager.totalItemsRequired`.
- Spine: liệt kê slot/attachment/animation từ file json (node), tìm slot quần áo `base_*`, slot dirt/freckles/scars,
  slot `*_conclear`, animation `3.happy`/`2.angry` và key attachment của chúng (dùng cho SpineEmotionController).
- **Đọc lại scale thật của spine node ngay trước khi resize ảnh** (user có thể đang chỉnh trong editor; từng gặp 0.4 → 0.38).
- Bound attachment trong toạ độ charRoot (để đặt item/target), chạy trong scene:
  ```js
  const k=sk._skeleton, slot=k.findSlot(name), att=slot.getAttachment();
  const arr=new Array(att.worldVerticesLength).fill(0); att.computeWorldVertices(slot,0,att.worldVerticesLength,arr,0,2);
  // min/max → cx = x*scale + spn.x ; cy = y*scale + spn.y ; w,h *= scale
  ```
  Toạ độ con của spine node (target, heart…) tính bằng **đơn vị spine**: `((x - spn.x)/scale, (y - spn.y)/scale)`.

## 2. Map 1 – cởi đồ (DragAwayToFade)

- **Resize ảnh quần áo** cho khớp nhân vật ở scale = 1: ảnh gốc ở đơn vị spine → `new = gốc × spineScale` (PIL LANCZOS).
  ⚠️ Ảnh trong folder ver thường chưa commit → **backup bản gốc** (vd `<scratchpad>/orig/`) trước khi ghi đè.
  Sau đó `asset-db refresh-asset` folder đó.
- Node `ItemMap1` đặt **dưới charRoot** (scale 1), ngay sau spine node. Mỗi món:
  - node item: `UITransform`, `BoxCollider2D` (bằng bound attachment), `DrawItemController(itemType=4)`,
    `DrawItemMovement`, `DrawItemGraphic`; **layer = 1 (DrawItem)**.
  - con `<tên>_sprite`: Sprite ảnh đã resize, `ActiveColliderVsNode(targetNode=chính nó)`, **inactive**, layer UI_2D.
  - `OnGrabEvent`: `[sprite.ActiveColliderVsNode.activeObj, spine.Character.turnOffSlotAttachments("slotA;slotB")]`.
- **Thứ tự: đồ lớn trước, đồ bé sau** (áo → quần → giày/găng…) bằng `requireItemsToUnlock`; hint theo đúng thứ tự đó.
- Collider chồng nhau (áo/quần) thì cắt collider món dưới cho khỏi lấn.
- Kiểm tra căn ảnh: trên preview tắt slot quần áo + bật sprite để so với spine.
- MapConfig Map1: `itemsInMap` = 4 món, `OnMapCompleted = [GameManager.TurnOnMap2]`, `completeDelay≈0.3`.
  HeartRewardGroup cho cả bộ đồ.

## 3. Map 2 – dụng cụ trên người

Mặc định user muốn:
- **TipPoint ở đầu dụng cụ** (đầu tuýp, nắp chai, mép bông…), không ở giữa; bật `hitAtTipPoint=true`.
- Collider item và target **to** cho dễ click/vẽ (target ~1.5× bound slot, item ≥ 150px).
- MakeupTarget **không continuous**: `continuousMode=false`, `requiredDrawTimes=2`.
- Item vẽ nhiều target: `enableAutoComplete=true`, `autoCompleteThreshold=0.8`.
- Khóa thứ tự bằng `requireItemsToUnlock`.

Mẫu tương tác:
| Kịch bản | Cách làm |
|---|---|
| Click hộp → hiện đồ mới | Hộp `ClickOnly`; đồ mới inactive, `OnCompleteEvent` → `ActiveColliderVsNode.activeObj`. Đồ mới có con `Visual` mang `Animation` clip **Awake** (pop scale, `playOnLoad`) – đặt anim ở con, không ở node kéo. |
| Dụng cụ A làm biến đổi dụng cụ B (vd nước tẩy trang làm ướt bông) | A = `DirectDraw` (makeupID riêng, TipPoint ở miệng chai). B có con `WetTarget` (BoxCollider2D, layer 2, `MakeupTarget`: `requiredDrawTimes=1`, `objectToTurnOn=Wet`, `objectToTurnOff=Dry`, `turnOffOnlyWhenDone=true`). Thêm target vào `targetsInMap`. A thả tay tự bay về spawn. **Không dùng SnapToTarget** (snap xong item bị ẩn → phải dùng ảnh static, user không muốn). |
| Trạng thái màu khác (bông ướt màu xanh) | 2 sprite con Dry/Wet, Wet dùng cùng ảnh + `color` tint (vd 140,205,255). |
| Lau sạch vùng da | Target turn off slot dirt/freckles (`multipleTurnOffSlots`). |
| Che khuyết điểm | Target `slotName=*_conclear` + `attachmentName`, `multipleTurnOffSlots=[*_scars]`. |

Target của nhân vật đặt dưới `<spine>/Map2Targets` (đi theo animation zoom).
MapConfig Map2: `targetsInMap` = mọi target, `itemsInMap` = mọi dụng cụ,
`OnMapCompleted = [DrawInputManager.enableGoToStoreOnClick, GameManager.GoToMap3WithAnimation]`, **`completeDelay = 0`**
(map tự hoãn tới lúc thả tay + item bay về 0.2s → zoom chạy ngay khi thả tay).

## 4. Chuyển Map 2 → 3

- Clip `IntroMap3` trên charRoot: track `scale` + `position` của spine node, **chỉ phóng to, tuyến tính, 2 key**
  (không thu nhỏ trước), ~1s. Sinh bằng `scripts/mkanim.js`, đích bust: scale ≈ 2.5× scale gốc, Y sao cho đầu ở ~1/3 trên.
- Animation component charRoot: `clips=[IntroMap3]`, `playOnLoad=false`; xoá clip cũ của ver trước.
- `GameManager.map2ToMap3Sequence = [{targetAnimator: charRoot, triggerName:'IntroMap3', delayAfter: <độ dài clip>,
  onStepStart:[Item Map 2 . ActiveColliderVsNode.deactiveObj]}]`, `autoSwitchToMap3AtEnd=true`.
- Lists: `m1=[charRoot, Install, LogoLeft]`, `m2=[charRoot, Item Map 2, Install, LogoLeft]`, `m3=[charRoot, Install, LogoLeft, Table]`.

## 5. Map 3 – bàn đồ + store

- `Table` hiện bằng `TurnOnMap3`; **`Item Map 3` phải để active sẵn** trong scene (FadeInChildren chạy ở onEnable).
- `FadeInChildren` trên Item Map 3: `direction=FromBottom(4)`, `offset 80`, `duration 0.4`, `stagger 0.1`, `useScale=true`.
- Đồ đặt lên mặt bàn, cho to (scale node ~0.8–0.9 với ảnh ~300–480px), dàn đều x ≈ -340/-115/115/345.
- **Món đầu tiên là DirectDraw** (hand hint kéo + xoay, không phải tap): makeupID riêng, TipPoint, kèm
  `<spine>/Map3Targets/Target_X` (layer 2, continuous, collider to) ở tóc/mặt. MapConfig Map3: target đó + món đó,
  `OnMapCompleted=[enableGoToStoreOnClick]`. Store đã bật từ cuối map 2 nên click đâu cũng `GotoStore`.

## 6. Cấu hình chung

- `HandHintManager`: `delayBeforeHint=5`, map1 `customDelayBeforeHint=0.5` (hand ngay bước đầu), map2/3 = 1.
- `DrawItemManager.availableMakeupIDs` thêm mọi ID mới; `heartRewardMode=RequiredItemGroups` với nhóm hợp lý.
- `SpineEmotionController`: `happyAnimationName='3.happy'`, `angryAnimationName='2.angry'`; smile/angry slots lấy từ
  key attachment của 2 anim đó (vd `base_lip: Base_mouth_1→Base_mouth_4` skip nếu `cos_lip` hiện; `cos_lip: lipstick1→lipstick3`).
- Heart/progress (con của spine) đặt cạnh đầu theo đơn vị spine, scale bù theo spine scale.
- `ProgressTrackingManager.totalItemsRequired` = số bước.

## 7. Bẫy đã gặp (bắt buộc kiểm)

1. **Layer**: node có `DrawItemController` (+ TipPoint) → layer `1` (DrawItem); node `MakeupTarget` → layer `2` (Makeup).
   Để UI_2D thì raycast bị lọc → không kéo/vẽ được. Sprite con vẫn UI_2D.
2. **EventHandler tạo bằng code phải set `_componentId = cc.js.getClassId(cls)`** (set `component` thôi thì lưu ra rỗng).
3. Chỉnh node ở scene process không hiện trên Scene view ngay → save rồi `soft-reload`.
4. `PhysicsSystem2D.testPoint` trả về mảng dùng chung – đừng giữ 2 kết quả cùng lúc.
5. Xoá node cũ của ver trước (Item Map 3 children, Map3Targets…) và cập nhật mọi tham chiếu manager; cuối cùng
   kiểm uuid trong scene đều tồn tại (`asset-db query-asset-info`).
6. Ảnh bị resize đè không có trong git nếu folder chưa commit → backup trước.

## 8. Test trên preview (bắt buộc trước khi báo xong)

- `get_preview_mode` → URL `http://localhost:7457/`; mở bằng `mcp__Claude_Browser__navigate`, chờ load (có thể 10–20s sau khi lưu scene).
- Kéo bằng `computer.left_click_drag` **không** ăn; viewport mobile (<768) không nhận chuột. Dùng `scripts/preview-helpers.js`
  (phát MouseEvent từng frame, quy đổi node → toạ độ màn hình qua `UICam.worldToScreen`, `cc` thiếu export → `System.import('cc')`).
- Nếu `document.hidden` = true (pane ẩn) game chạy chậm, chuỗi thao tác dễ lỡ frame → nhờ user hiện pane hoặc test từng bước.
- Chơi hết: map1 (thử kéo món bé trước phải bị chặn) → map2 (từng dụng cụ, auto complete 80%) → đo scale zoom theo thời gian
  → map3 đồ fade in + hand hint DirectDraw → click bất kỳ log `Gotostore` / `CTA_CLICKED`.
- Chụp màn hình các mốc; báo user rõ cái đã test và cái chưa (vd chưa xem giữa animation, chưa thêm text).
