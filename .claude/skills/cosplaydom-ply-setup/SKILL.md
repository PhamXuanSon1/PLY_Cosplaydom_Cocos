---
name: cosplaydom-ply-setup
description: "Dựng 1 version PLY Cosplaydom mới (map 1 cởi đồ, map 2 làm sạch/makeup, chuyển map zoom, map 3 bàn đồ + ra store) trong PlayScene từ kịch bản/brief/video của user. Dùng khi user đưa kịch bản, ảnh brief, video walkthrough, hoặc nói 'setup ver mới', 'làm map 1/2/3', 'giống ver trước' cho project PLY_Cosplaydom_Cocos. Một prompt 'dựng verXX theo plan' là làm trọn từ asset tới test + so video (mục 🚀)."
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
- `scripts/scene-recipe.js <file.scene> [--map N]` – in "công thức" scene đã dựng (từng map: món, loại, khoá, xoay, ảnh Visual/Open, event, target, slot bật/tắt, continuous/Spine Reveal, hint, nhóm tim, FX + thông số hạt). Dùng để chép ver trước mà không phải mò trong editor.
- `scripts/compare-video.py` – ghép frame video gốc cạnh ảnh autotest (mục 8a).
- `references/ver48-dracula.md` – **mẫu đã duyệt** của ver kiểu "cởi đồ → rửa mặt + làm tóc → cạo râu/store": nguồn ảnh, các chỗ user bắt sửa, công thức đầy đủ.

---

## 🚀 Một prompt ra trọn game (chạy tự động, không ai trả lời giữa chừng)

Khi user chỉ đưa "dựng verXX <tên> theo plan" thì làm **hết** các bước dưới, không dừng lại hỏi. Mục tiêu: lần đầu đã ra bản giống bản ver48 cuối cùng (sau ~15 vòng sửa), user không phải trả lại.

1. **Đọc hết input trước khi đụng scene**: plan `docs/PLAN_verXX_*.md`, video (contact sheet + cắt dày từng màn), ripper (`ripper-sprites.py` chạy nền ngay từ đầu, mục 0.5),
   tên trường trong `Ripper/.../<Ver>_Phase*.cs` (thứ tự bước của game gốc), spine (slot, anim idle thật, vd `1.idle`).
2. **Câu hỏi trong plan không ai trả lời → chọn theo video + ripper, giữ đủ bước**, không lược cho gọn. Ver48: plan định bỏ vòi sen, user bắt thêm lại cả 2 lần vòi sen.
   Chỉ lệch video khi brief / quy tắc dưới đây bắt (vd cởi đồ là màn 1, bàn chung). Ghi mọi lựa chọn vào báo cáo.
3. **Tìm ver trước có món giống** (`git log --all --oneline`, `references/`, `scene-recipe.js` trên scene của nhánh đó) và **chép cấu hình**: vòi sen = `T_Water` ver47, hộp tóc giả = ver47,
   bọt / khăn / lược / tông đơ / kem tóc / sữa rửa mặt = `references/ver48-dracula.md`. Không tự chế cách mới khi đã có mẫu.
4. **Ảnh**: nguyên ảnh ripper (quy tắc 17), mỗi dụng cụ có ảnh trên bàn + ảnh lúc cầm nếu ripper có (`*_01` / `*_02`), FX lấy ảnh hạt gốc (bubble, water, smoke). Thu đúng cỡ, `packable = false`, sao lưu bản gốc.
5. **Tiếng vui / giận** thay theo level gốc (mục 6), không để tiếng của ver trước.
6. **Dựng theo thứ tự**: spine + idle → intro (nếu có) → map 1 → map 2 → map 3 → khai 3 manager cùng thứ tự → nhóm tim → `totalItemsRequired` → creative HasIntro / NoIntro. Lưu scene sau mỗi màn.
7. **Mỗi bước màn dụng cụ phải có đủ 6 thứ như video** (mục 8a): ảnh lúc cầm, góc xoay khi cầm, kiểu biến đổi (mờ cả slot hay hiện / ẩn theo vệt), FX (bọt, tóc rụng, nước, sao), nhắm mắt khi nước / bọt / cạo / chải lên mặt, hint đúng kiểu thao tác.
   Bảng chọn kiểu biến đổi:

   | Bước | Kiểu | Thông số mẫu ver48 |
   |---|---|---|
   | Vòi sen làm ướt / xả bọt | mờ cả slot, chạm đâu trên mặt cũng được | `continuous 2s`, target 620×700, không Spine Reveal, `followSpeed 0`, hint `Hint_Shower` |
   | Sữa rửa mặt, kem tóc (chấm từng chỗ) | mỗi chỗ 1 target | sữa: 2 target `drawTimes 1`; kem tóc: 4 target `continuous 0.5s` |
   | Máy rửa mặt (bọt hiện dần, kem chấm mất dần) | Spine Reveal (bật + ẩn) | `drawTimes 1`, bọt FX `Foam_Face`, `OnApplied → FoamLayer.fill` |
   | Khăn lau, lược chải | mờ cả slot | `continuous 1.5s` |
   | Tông đơ (tóc cũ mất dần, đầu trọc hiện dần) | Spine Reveal | `Fx_HairBits` bám TipPoint |
   | Khăn choàng, tóc giả | Snap | khăn: ảnh Open khi cầm; tóc: `scaleOnDrag 1.8` + `Fx_Star` |
8. **Test đủ**: autotest từng màn + trọn intro → store dọc / ngang + bản NoIntro; đo bằng `playtest eval` những gì autotest không thấy (hạt bọt, tốc độ, thời gian);
   **so video từng màn** bằng `compare-video.py` (mục 8a) và sửa lệch trước khi báo. Dọn trang ẩn (8b).
9. **Báo cáo** chia theo màn: đã làm, đã test, so video giống / lệch, lựa chọn thay user, asset ripper không có (kèm bằng chứng).

---

## ⭐ Quy tắc bắt buộc (user đã nhắc, làm sai là phải sửa lại)

1. **Mỗi lần chuyển cảnh = 1 map riêng.** Đổi nền, đổi lượt đồ trên bàn, đổi bộ phận đang làm… đều là map mới.
   Không gộp nhiều cảnh vào 1 map rồi bật/tắt cụm đồ bên trong. Khai báo cùng thứ tự ở 3 chỗ:
   `GameManager.maps` (tên, objects, poses, openStore) · `DrawItemManager.mapConfigs` (targets, items) · `HandHintManager.mapHints`.
   `OnMapCompleted` của mọi map = `[GameManager.TurnOnNextMap]`. Map kết (không có gì để chơi) chỉ khai ở `maps`, không khai `mapConfigs`.
2. **BoxCollider2D của món kéo/click = cả phần ảnh của nó**, không phải chỉ 1 phần (VD vòi sen: phủ hết đầu vòi, không chỉ miệng vòi).
   Lấy `size = kích thước ảnh × scale`, `offset` = tâm ảnh. Được to hơn ảnh cho dễ bấm (tối thiểu ~150px), không được nhỏ hơn.
   Món gồm nhiều phần ảnh thì thêm mỗi phần 1 BoxCollider2D trên cùng node (VD vòi sen: 1 cho đầu vòi, 1 cho ống nước), chạm phần nào cũng cầm được.
   Ngoại lệ duy nhất: món cắm trong cốc/giá thì chỉ cần phủ phần nhìn thấy.
3. **Kích thước ảnh**
   - **BG**: cạnh **dài nhất** tối đa **696px**, cạnh kia theo tỉ lệ (ảnh dọc 928×1237 → 522×696). Ảnh đã nhỏ hơn thì giữ nguyên, không phóng to. Trước khi thu cũng đặt `sizeMode = CUSTOM` và giữ nguyên content size để nền trên màn hình không nhỏ đi.
   - **Ảnh khác**: file không được lớn hơn kích thước hiển thị thật. Nếu content size × scale (tính cả scale node cha và lúc cầm lên phóng to)
     nhỏ hơn ảnh thì thu ảnh về đúng cỡ đó. Trước khi thu: `sizeMode = CUSTOM` và giữ nguyên content size để hình không đổi.
   - **Không dùng atlas cho ảnh**: không tạo `.pac`, meta sprite-frame để `packable = false`. (Spine thì vẫn cần atlas của nó.)
   - Ảnh gốc luôn sao lưu ở scratchpad trước khi ghi đè.
4. **Nhân vật luôn có idle**: `sp.Skeleton` đặt `defaultAnimation = animation = '<tên idle của spine>'` (`Idle`, ver48 là `1.idle`), `loop = true`. Để trống là nhân vật đứng im.
5. **Kéo cắt (scissors)**: lấy hình + anim từ prefab `assets/5.Prefabs/DrawItems/Scissors.prefab` (`Animation` clip `scissor` + `AnimStopAfterLoop`):
   On Grab → `playLoop`, On Drop → `stopAfterLoop`. Cắt khoảng **3 giây** mới xong (`T_Cut`: `continuousMode`, `continuousRequiredSeconds = 3`;
   item: `progressWhenStill = true`), xong hẳn mới đổi mái tóc, không để 2 mái mờ chồng lên nhau.
6. **Dầu gội**: thời gian tạo bọt (`T_HairSoap`) = **1 giây**.
7. **Khay đồ ngang (map mặc đồ)**: 4 món 1 hàng (ô 245px, món cao ~200px), nhãn đếm `0/11` ở góc trái, thanh cuộn bên dưới. Dùng `ItemTray` + `WorldSpaceScrollbar`.
   **Căn cạnh dưới bằng `UI.ts`** (thêm node khay vào `Bindings` type `Bottom`). Nền khay chỉ kéo xuống tới ngay trên nút INSTALL một chút, phía dưới là nền phòng.
8. **Tỷ lệ màn hình như game gốc** (khung 1080x1920): phần trên ~20% (ảnh góc trái, logo), nhân vật ở giữa (mắt ~46% chiều cao, rộng ~72% bề ngang),
   mặt bàn ~24% dưới cùng (bàn chung, quy tắc 16). Đặt thẳng vị trí/scale trong scene; **bàn chỉ căn cạnh dưới bằng `UI.ts`**, không viết script tự co giãn hay nâng bàn lên theo màn hình.
9. **Ảnh góc trái trên** (`LogoLeft/KhungDen/AnhDemo`) luôn hiện: ảnh nhân vật lúc xong, mặt nằm giữa khung.
10. **Logo**: `IntroLogo` (logo bay từ màn load vào chỗ) → On Intro Finished gọi `LogoLightSweeper.StartSweep` (component để tắt sẵn), logo tới nơi mới quét sáng.
    `backgroundColor` của `IntroLogo` = màu nền splash trong Project Settings; cỡ logo tự khớp với màn load.
11. **Chạm rồi thả không được tính là xong**: món phải kéo (`DrawInputManager.minDragDistance`), vùng hút vừa phải (~200–250px), thời gian tô đủ để thấy thao tác
    (mắt 1–1,3 giây, môi 1,5 giây). Đồ cởi ra phải có `On Cancel Event` trả slot về như cũ.
12. **Hand hint phải khớp thao tác của từng món**: đi dọc nét khi vẽ/cắt, kéo tới rồi **xoay tròn** ở vùng chưa tô xong khi tô (mút, phấn nền, xịt tóc; không quét gấp khúc), đưa qua đưa lại khi xả nước/sấy/cắt tóc. Tay **luôn chuyển động**, không được kéo tới nơi rồi đứng im; tay chỉ **thẳng vào chỗ cần làm** (hộp phấn, má, mắt…), không cộng độ lệch ngón tay - đầu cọ; món mới thêm vào `mapHints` đúng thứ tự.
13. **Tâm (gốc node) của băng đô = giữa bản băng ở đỉnh đầu**, không phải tâm khung ảnh (ảnh hình vòm nên tâm khung rơi xuống trán).
    Áp dụng cho cả món đeo vào lẫn món tháo ra: dời gốc node lên, rồi dời `Visual`/`Open` và offset BoxCollider2D xuống đúng bằng đó, `snapTarget` cũng dời lên
    → hình không xê dịch, tay cầm và hand hint chỉ đúng vào băng. Tính từ ảnh: lấy cột pixel giữa, trung điểm đoạn không trong suốt trên cùng.
    Đồ hình vòm/vòng khác cũng làm vậy: gốc node nằm trên phần có hình.
14. Sau khi đổi map/đồ: bấm thử từng nút ở **Công cụ Test Map** (mục 9).
15. **Xong lượt nào dọn trang ẩn lượt đó** để máy không lag (mục 8b). Tự làm trước khi báo cáo, không cần hỏi, kể cả khi test lỗi hoặc dừng giữa chừng.
16. **Bàn luôn dùng bàn chung** `assets/3.Sprites/Table-larger-surface-brown-preserved.png` (gỗ hồng nâu, một mặt phẳng) cho mọi map có bàn, kể cả khi video / ripper / ver trước dùng bàn khác.
    Không cắt hay vẽ bàn riêng cho ver mới (`<ver>_table.png`), trừ khi user yêu cầu. Mẫu: `PlayScene_3Man` của ver46, node `Scene/Table/Image`:
    - 1 tấm duy nhất: `sizeMode = CUSTOM`, type SIMPLE, content size **5600×540**, scale 1, y = **266** (tính trong `Table`). Đừng lát nhiều tấm: hai mép ảnh có viền sáng, lộ đường nối.
    - `Apron` (dải màu dưới bàn) = **(131, 96, 92)** cho liền màu.
    - Mặt bàn nằm trong khoảng y 185–535: hàng trước có đáy món ~200, hàng sau ~410. Không xếp món theo kiểu kệ hai tầng.
17. **Ảnh món đồ lấy nguyên ảnh full trong ripper**, không tự ghép / tự vẽ. Đồ cởi ra (áo, quần, giày, tất), dụng cụ trên bàn, tóc giả, manocanh…
    đều đã có ảnh hoàn chỉnh trong `Texture2D` của ripper. Thư mục asset của ver thường chỉ có mảnh spine (vd `base_jacket.png` chỉ nửa trái),
    ghép từ spine sẽ thiếu mặt lưng / phần bị che → user bắt làm lại (ver46: `jacket_1`, `shirt_30`, `pant_10`, `shoes_L_5/R_5` của `RemoveCloth`).
    Tra đúng ảnh bằng `scripts/ripper-sprites.py <Level.unity>` (mục 0.5). Chỉ khi ripper thật sự không có mới dựng từ spine, và phải ghi vào báo cáo.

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
5. **Ảnh gốc trong ripper** (quy tắc 17): chạy `python -I scripts/ripper-sprites.py "<ripper>/Assets/_GAME/Levels/.../LevelNNN.unity" > <scratchpad>/srs.txt`
   (mất ~2 phút, chạy nền). Mỗi dòng: đường dẫn GameObject, file sprite, **file PNG thật trong `Texture2D`**, vị trí, scale.
   Tìm theo tên node của level: `RemoveCloth/Jacket|Shirt|Pant|P1_ShoeL…` (đồ cởi), `Desk/Slot_0/...` (bàn màn makeup),
   `Desk/Slot_1/...` (bàn màn tóc), `HairContainer`, `FakeHair`, `Mano`, `BG_*`. Ghép contact sheet các PNG tìm được để xem nhanh.
   - Ảnh full thường lớn hơn hoặc lệch tỉ lệ với nhân vật: thu theo **bề ngang** của slot trên spine, căn **mép trên** (áo, quần) hoặc **đế** (giày) vào đúng chỗ trên người.
   - Ảnh nhỏ hơn cỡ hiển thị thì giữ nguyên file, chỉ tăng content size (không phóng to file).
   - Sao lưu ảnh cũ trước khi ghi đè.

## 1. Khảo sát scene + spine

- Cấu trúc chuẩn (dưới `UI/Canvas3D/Scenes/ScaleGameplay`):
  - `Bg`, `LogoLeft/KhungDen/AnhDemo` (ảnh after → gán sprite ảnh demo của ver).
  - `Scene/<charRoot>` (có `Animation` + `PhysicsSyncAfterAnim`) → `<charSpine>` (sp.Skeleton + `Character` +
    `SpineEmotionController`), con: `HeartSpawnPOs`, `CircleFillWhite`(progress), `HeartSpawnPOsMap3`, `Map2Targets`, `Map3Targets`.
  - `Scene/Item Map 2`, `Scene/Table/{Image/P2_table_3, Item Map 3}`, `Tut/Hand`.
- Managers (`Manager/...`): `GameManager` (`maps[]`: objects + tư thế từng map, `slideNodes`, `fadeNodes`), `DrawItemManager`
  (`mapConfigs`, `heartRewardGroups`, `availableMakeupIDs`), `HandHintManager` (`mapHints[]`, `delayBeforeHint`),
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

- **Ảnh đồ cởi lấy từ ripper** (`RemoveCloth/*` trong Level.unity, quy tắc 17), mỗi món một ảnh full (áo có cả mặt lưng, giày trái / phải riêng).
  Không ghép từ mảnh spine. Món nào ripper tách trái/phải (giày, tất) thì làm 2 món riêng, cởi từng chiếc.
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
- MapConfig Map1: `itemsInMap` = 4 món, `OnMapCompleted = [GameManager.TurnOnNextMap]`, `completeDelay≈0.3`.
  HeartRewardGroup cho cả bộ đồ.

## 3. Map 2 – dụng cụ trên người

Mặc định user muốn:
- **TipPoint ở đầu dụng cụ** (đầu tuýp, nắp chai, mép bông…), không ở giữa; bật `hitAtTipPoint=true`.
- Collider item và target **to** cho dễ click/vẽ (target ~1.5× bound slot, item ≥ 150px).
- MakeupTarget **không continuous**: `continuousMode=false`, `requiredDrawTimes=2` — trừ các bước có kiểu riêng ở bảng mục "🚀" bước 7
  (vòi sen, khăn, lược, kem tóc = continuous; chấm từng chỗ = `drawTimes 1` mỗi target; máy rửa mặt, tông đơ = Spine Reveal).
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
`OnMapCompleted = [GameManager.TurnOnNextMap]`, **`completeDelay = 0`**
(map tự hoãn tới lúc thả tay + item bay về 0.2s → zoom chạy ngay khi thả tay).

## 4. Chuyển map (zoom, trượt, mờ)

- **Zoom nhân vật / nền**: khai `poses` của map đích (`node`, `position`, `scale`, `poseDuration`), không cần file `.anim`.
  Map 1 luôn khai tư thế ban đầu để editor đang để tư thế nào thì vào game vẫn đúng.
- Node vừa trượt cảnh vừa zoom: để trượt ở node cha (`BG_X` trong `slideNodes`), zoom ở node con (`BG_X/View` trong `poses`). Chung 1 node là 2 tween đè nhau.
- `slideNodes`: nền + cụm đồ trượt ngang khi sang cảnh mới. `fadeNodes`: cụm mờ đi/hiện lên khi nền giữ nguyên.
- `openStore = true` ở map bắt đầu cho ra store.

## 5. Map 3 – bàn đồ + store

- `Table` nằm trong `objects` của map; **`Item Map N` là 1 cụm riêng cho từng map** (FadeInChildren chạy ở onEnable).
- `FadeInChildren` trên Item Map 3: `direction=FromBottom(4)`, `offset 80`, `duration 0.4`, `stagger 0.1`, `useScale=true`.
- Đồ đặt lên mặt bàn, cho to (scale node ~0.8–0.9 với ảnh ~300–480px), dàn đều x ≈ -340/-115/115/345.
- **Món đầu tiên là DirectDraw** (hand hint kéo + xoay, không phải tap): makeupID riêng, TipPoint, kèm
  `<spine>/Map3Targets/Target_X` (layer 2, continuous, collider to) ở tóc/mặt. MapConfig Map3: target đó + món đó,
  `OnMapCompleted=[GameManager.TurnOnNextMap]`. Map cần ra store thì bật `openStore` → click đâu cũng `GotoStore`.

## 6. Cấu hình chung

- `HandHintManager`: `delayBeforeHint=5`, map1 `customDelayBeforeHint=0.5` (hand ngay bước đầu), map2/3 = 1.
- `DrawItemManager.availableMakeupIDs` thêm mọi ID mới; `heartRewardMode=RequiredItemGroups` với nhóm hợp lý.
- `SpineEmotionController`: `happyAnimationName='3.happy'`, `angryAnimationName='2.angry'`; smile/angry slots lấy từ
  key attachment của 2 anim đó (vd `base_lip: Base_mouth_1→Base_mouth_4` skip nếu `cos_lip` hiện; `cos_lip: lipstick1→lipstick3`).
- Heart/progress (con của spine) đặt cạnh đầu theo đơn vị spine, scale bù theo spine scale.
- `ProgressTrackingManager.totalItemsRequired` = số bước.
- ⭐ **Tiếng vui / giận của nhân vật luôn thay theo ver mới (mặc định, không chờ user nhắc)**: `Manager/PLY_Sound` → `Ply_SoundManager.fxAudio.happy.clip` và `fxAudio.wrong.clip`.
  Lấy đúng file mà level gốc dùng: dò `fileID: 8300000, guid` trong `Level*.unity` → tên file trong ripper `AudioClip/` (nam: `male_grow_correct_*` / `male_grow_wrong_*`,
  nữ: `*woman*positiv*` / `girl_*wrong*`…), chuyển `.ogg` → `.mp3` bằng ffmpeg vào `assets/4.Sounds/<Ver>/<ver>_happy.mp3`, `<ver>_angry.mp3`.
  Ver48 bị nhắc vì để sót tiếng trẻ con `sfx_kid_happy/angry` của ver trước (Dracula dùng `male_grow_correct_3` / `male_grow_wrong_4`).
- **Bọt khi chà (máy rửa mặt, dầu gội…)**: không dùng prefab `CloudVFX` (component `Cloud` không có `target` nên tự tắt node mỗi frame, bọt không bao giờ hiện),
  cũng không gắn hạt bọt bám đầu dụng cụ (user bắt xoá "bọt riêng ở máy"). Bọt nằm trên mặt, làm như dưới đây.
  ⭐ **Bọt trên mặt: CHÉP ĐÚNG FX CỦA GAME GỐC, đừng tự nghĩ** (user bắt làm lại 6 lần ở ver48 vì tự chế: in ảnh, phủ một hệ hạt, sủi tại chỗ…).
  Game gốc dùng ParticleSystem Unity: trong `Level*.unity` tìm GameObject `VFX_Face/SoapBubbleZone*` (dò guid sprite `bubble-1/3` nằm trong `textureSheetAnimation`
  của component `198` = ParticleSystem), đọc vị trí từng zone + thông số rồi dựng lại bằng `ParticleSystem2D`. Thông số Dracula (`Phase_1/VFX_Face`, 9 zone):
  vùng tròn r 1 × scale zone 1,7, `startSpeed 0`, `startLifetime 2–3`, `startSize 1–1,5`, xoay ngẫu nhiên, `maxParticles 20`, gravity 0,1, loop + prewarm,
  alpha 0 → 1 trong 29% đầu đời, size giữ ~1 tới 47% rồi teo về 0; emission 0 trong scene (script bật khi chà tới zone).
  Cocos: `Foam_Face` dưới `Map2Targets` chứa 9 node `SoapBubbleZone_i` (toạ độ spine = `((x+0,22)×74, 3950+(y+1,05)×74)` từ toạ độ zone gốc),
  mỗi node 1 `ParticleSystem2D` (`duration -1`, total 20, life 2,5±0,5, posVar 85, size 157±31 → 120, alpha 70 → 245, RELATIVE).
  **Bọt chỉ rơi thẳng xuống, rất chậm, không bay / quay lung tung** (user đã nhắc): `angle −90`, `angleVar 0`, `speed 12±4`, gravity (0, −6),
  tangential / radial accel 0, **startSpin = endSpin = 0, var 0** (Cocos lấy spin đầu và cuối ngẫu nhiên độc lập nên để var là hạt quay vòng).
  `FoamLayer` (`rinseTarget`, `zoneRadius` 120 px, `rate` 8): chà tới zone nào bật zone đó; `OnAppliedEvent` của target tạo bọt gọi `FoamLayer.fill` (bật hết);
  xả nước thì từng zone ngừng phát, hạt còn lại tự tan → bọt thưa dần. Node rỗng bám đầu dụng cụ (`drawFaceEffect` + `FollowNode`, **không có hạt**) mang `FoamStamp`.
  ⚠️ Đừng đặt tên hàm riêng là `start(...)` trong Component (trùng vòng đời, engine gọi không tham số → lỗi).
  Khói trắng trong FX nước vòi sen (`WaterStreamPTC-001/WaterStreamPTC-001`, ảnh Smoke) để ~18 hạt/s, speed 60, gravity −45, life 3,6 cho bay chậm, ngắn.
  Script `7.Scripts/Misc/FoamLayer.ts`, `FoamStamp.ts` (mỗi file chỉ một Component). Muốn đúng nhịp thì cắt video đoạn đó 6 fps, crop mặt, xem từng khung trước khi làm.
- **Khăn lau mặt = mờ alpha cả slot** (`continuousMode`, ~1,5 s, không Spine Reveal), user đã bắt sửa ở ver48.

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

## 8a. So với video (bắt buộc từng màn, trước khi báo xong)

Autotest "ĐẠT" chỉ nói là chơi được, **không** nói là giống game gốc. Mỗi màn dựng xong phải đặt cạnh video mà so:

1. Tìm đoạn video của màn (mốc trong plan / `video/<id>/index.md`, contact sheet `sheets/`).
2. Ghép ảnh so sánh: hàng trên frame video, hàng dưới ảnh autotest của màn đó:
   ```bash
   python -I .claude/skills/cosplaydom-ply-setup/scripts/compare-video.py --video "<video.mp4 | thư mục frames>" \
     --start 221 --end 233 --shots .pcf/characters/<ver>/playtest/map1 --out .pcf/characters/<ver>/work/cmp_map1.jpg
   ```
3. Đọc ảnh, so từng mục và ghi vào báo cáo (giống / lệch / lệch có chủ ý theo plan):
   - **Món cầm lên / rơi ra trông đúng món đó**: đồ cởi rơi tại chỗ rồi mờ, ảnh rơi phải là nguyên món đang mặc, không lẫn hình khác.
     Bắt buộc kiểm thêm bằng cách **tắt slot spine + bật hết `Visual` của `ItemMap1`** trên preview (playtest bước `eval`,
     `?intro=0`): mọi ảnh phải đè khít lên chỗ slot vừa tắt, không thừa mảnh lạ.
   - Thứ tự món, món nằm đâu (người / bàn / hàng trước-sau), thao tác (chạm, kéo thả, chà, chải).
   - Biến đổi trên người sau từng bước (slot bật / tắt, tóc, mặt) giống frame video.
   - Bố cục: cỡ nhân vật, vị trí mặt, nền, bàn.
4. Lệch không có lý do trong plan → sửa rồi chơi lại màn đó.

**Màn dụng cụ phải giống video từng thao tác** (ver48 bị trả lại vì làm "cho chạy được"):
- **Ảnh khi cầm khác ảnh trên bàn** (khăn gấp → khăn choàng mở, khăn cuộn → khăn phẳng, hũ kem → cục kem trên tay, tóc giả nhỏ → tóc to bằng đầu):
  con `Visual` = ảnh trên bàn, con `Open` (tắt sẵn) = ảnh lúc cầm, gán `closedSpriteObj = Visual`, `openSpriteObj = Open`. Ảnh lúc cầm có sẵn trong ripper
  (vd `salon_cape_02`, `FaceTowel-2`, `wig_02`, `wax_hair_05`): tra theo tên node `Desk/Slot_*/…` rồi tìm ảnh cùng họ tên (`_01`→`_02`).
- **Xoay khi cầm**: `DrawItemGraphic.DragRotation = (0,0,z)` cho đầu dụng cụ chĩa vào mặt / tóc như video (tuýp -135, máy rửa mặt 110, tông đơ -55, lược 125 với ảnh nằm ngang).
- **Hiện / ẩn từng phần theo vệt cọ** (nước, bọt, tóc bạc mất dần, tóc mới hiện dần): gắn `SpineMaskReveal` lên spine (effect `8.Models/Shaders/SpineMaskReveal.effect`,
  `maskArea` = node con `RevealArea` phủ đầu + mặt), target gán `spineReveal`. Slot ở `multipleTurnOnSlots` hiện dần, slot ở `multipleTurnOffSlots` **mất dần** đúng chỗ cọ đi qua
  (mã ẩn 235/231/227/223, thêm ở ver48). Bước chấm từng chỗ (kem rửa mặt, sáp tóc) = mỗi chỗ 1 target riêng.
- **FX như video**: `drawFaceEffect` + `FollowNode` bám TipPoint (tóc rụng `Fx_HairBits`; bọt thì node rỗng mang `FoamStamp`, hạt nằm ở `Foam_Face` trên mặt, mục 6); đội tóc xong bật `Star`; `Character.closeEyes / openEyes` ở On Grab / On Drop khi nước, bọt, cạo, chải lên mặt.
  ⚠️ Chỉ dùng cho bước video thật sự đi tới đâu đổi tới đó (ver48: máy rửa mặt ra bọt, khăn lau, tông đơ cạo). **Lược chải tóc = mờ alpha cả slot**
  (`continuousMode = true`, ~1,5 s, không Spine Reveal), user đã bắt sửa.
- **Vòi sen (cả làm ướt lẫn xả bọt) KHÔNG tô từng phần** (user đã nhắc 2 lần ở ver48): làm như `T_Water` của ver47 Caishen. Target `continuousMode = true`, `continuousRequiredSeconds = 2`,
  **không gán Spine Reveal**, để nước chảy trên mặt ở đâu cũng được và cả mặt ướt đều lên. Vòi sen: `hitAtTipPoint = false`, `hintDragTarget` = node `Hint_Shower` trên đỉnh đầu,
  `dragFollowSpeed = 0`, 2 collider (đầu vòi + ống).
- **Dụng cụ dùng 2 lần** (vòi sen làm ướt rồi xả bọt): 2 node cùng chỗ, node thứ hai tắt sẵn, bật lên + tắt node đầu ở `OnCompleteEvent` của bước giữa.
- **Instance prefab** (`cc.instantiate(prefab)`) trong scene: tham chiếu từ manager tới component bên trong **mất khi lưu** → `Editor.Message.request('scene','unlink-prefab', uuid, true)` ngay sau khi tạo,
  rồi mới chỉnh / gán tham chiếu (unlink trả node về đúng prefab, sửa trước unlink là mất). Kiểm `extraMakeupIDs` của prefab (prefab `Shower` có sẵn `rinse`).
  Hạt nước bật ở On Grab thì phải `stopSystem` ở On Drop, không thì phun mãi.

**Đồ cởi không có trong ripper (ver48 Dracula)**: `SpriteRenderer` của `RemoveCloth/P1_*` trong Level39 đều `m_Sprite: {fileID: 0}` (game gán lúc chạy), atlas spine trong ripper chỉ còn 3/7 trang,
dò `Texture2D` theo tên + hình dáng + màu không ra. Khi gặp đúng tình huống này mới render từ mesh spine (`work/render.py`), ghi rõ bằng chứng vào báo cáo.

**Nhân bản node của ver trước làm mẫu** (`cc.instantiate(Old_Shirt)`…) thì **xoá hết con cũ** (`Visual/Part_*`, sprite, TipPoint thừa) trước khi gán ảnh mới.
Ver48 bị trả lại vì 7 món cởi đồ còn 3 mảnh áo Caishen dưới `Visual`, cầm lên là hiện chồng hình cũ. Sau khi nhân bản, in danh sách con của từng món để kiểm.

## 8b. Dọn trang ẩn (bắt buộc, làm cuối mỗi lượt)

- Chạy `node extensions/playable-creative-factory/tools/reap.js`: đóng trình duyệt ẩn mà `playtest.js` / `autotest.js` / `shoot.js` bỏ lại (hay gặp khi lệnh bị timeout) và xoá profile tạm.
  Lệnh chỉ đụng tới trang mồ côi, không ảnh hưởng lượt thử đang chạy ở phiên khác. **Không** thêm `--all`: nó đóng cả lượt đang chạy và cửa sổ Chơi thử của user.
- Đóng các tab preview **do mình mở** trong pane trình duyệt của Claude (`mcp__Claude_Browser__tabs_close`): game vẫn chạy ngầm khi pane ẩn. Chụp xong ảnh cần báo cáo rồi mới đóng. Giữ lại tab user đang xem.
- Không tắt Chrome / Edge của user, không tắt cửa sổ ẩn của Cocos (`Worker - Assets`, `Packages`, `Programming DevTools`, `Blank`): editor cần chúng.

## 9. Công cụ Test Map

- Inspector của `GameManager` → **Công cụ Test Map**: mỗi map 1 nút (tự sinh theo `maps`). Bấm vào: scene view hiện đúng map đó
  (node, tư thế, tóc/makeup/quần áo như đã chơi tới đó) và preview sẽ **chơi thẳng từ map đó**. `▶ Chơi từ đầu` để trả về bình thường.
- Nhanh hơn khi test: thêm `?map=5` vào địa chỉ preview. Bản build luôn bỏ qua phần test, không sợ quên tắt.
- Cơ chế: các map trước được "chơi lại ngầm" theo thứ tự hint + điều kiện mở khoá (`completeInstantly`), nên hint và `requireItemsToUnlock` phải khai đúng.

## 9b. Đưa ver lên Creative Board

- Ver mới **chạy theo scene**, không build file HTML để đưa lên board: `creatives/levels/<id>.json` khai `scene` + `branch` (nhánh git của ver),
  hoặc bấm **＋ Thêm ver từ scene** trong panel. Chỉ các ver cũ mất asset (ver35–44) mới dùng `build`.
- Mặc định **không** bật "Hiện trên web"; user tự chọn ver nào cho người khác xem.
- Kiểm nhanh cả ver: bấm **🤖 Tự chơi** (chỉ máy dev), phải chạy tới "Xong: đã tới bước ra store". Báo "Kẹt ở map…" là chỗ cần sửa.

## 10. Script cho đoạn thủ công (vẽ – cắt – khâu) và bẫy mới gặp

- `OutlineReveal` (trên node Mask, `type = 2` GRAPHICS_STENCIL; đặt nhầm `1` là elip → vừa chạm đã hiện cả hình) + `MakeupTarget.outline`: đi bút/dao theo viền, đi tới đâu hiện tới đó.
  Điểm viền lấy mẫu từ ảnh marker bằng PIL, ~13px/điểm, xếp theo thứ tự nét, mỗi nét cách nhau bằng `|`; bán kính cọ ~42px.
- `CraftPart`: cắt xong → vải thừa rơi, các miếng chập lại → nhồi bông → khâu → phồng lên.
- `Character.playEndPose('anim tạo dáng, anim lặp')`: bỏ các slot đang ép rồi mới chạy, nếu không áo/tay bị kẹt theo trạng thái cũ.
- **Đừng gắn listener touch vào node phủ lên đồ kéo được**: Cocos nuốt sự kiện, `DrawInputManager` (nghe `input` toàn cục) không cầm được đồ.
- Món rời bàn (snap/kéo bỏ) phải đứng **cuối danh sách con**, nếu không các món khác bị lệch thứ tự vẽ.
- Đóng gói spine: không trim vùng `mesh`, chỉ trim `region`.
- Rip Unity → Cocos: camera ortho 12 = 1080×1920 → 1 unit = 80px, ảnh = kích thước gốc × 0.8.
- Pane preview bị ẩn thì game chỉ chạy 1–6 fps, dễ tưởng nhầm là bug.
- Không sửa script song song lúc đang dựng scene: script biên dịch lại làm scene bị nạp lại, mất phần chưa lưu. Lưu scene sau mỗi bước.

## Cặp HasIntro / NoIntro

- Một scene, hai creative: `"intro": true` / `false` trong `creatives/levels/<id>.json` (mẫu: c0023, c0024, scene `PlayScene_3Man`). Không nhân đôi scene.
- **HasIntro**: node `Intro` (trong `ScaleGameplay`) chia đôi before | after, cả hai là spine động; after dùng animation dáng kết (đã có đủ đồ). Chạm → `Circle` → màn 1.
- **NoIntro**: vào thẳng màn 1.
- Logo: ở màn intro nằm **giữa bề ngang**, vào màn chơi thì trượt sang góc phải. Gắn `LogoDock` vào node `Logo` (Intro Node = `Intro`, Screen Center = `Canvas3D`). `LogoDock` tự hạ logo xuống dưới tai thỏ / Dynamic Island ở cả intro lẫn màn chơi (**Avoid Notch**), không đặt tay.
- Thử xoay ngang / dọc ở intro và mọi map trước khi báo xong.
- Chữ `TextBottom` (Tap to cosplay) **chỉ có ở màn intro**: nằm trong `List Object In Intro`, không đặt ở `UI.firstOff`. Bản NoIntro **không có chữ này**, dù ảnh brief có vẽ: để trống `No Intro: Show On Map 1`. Nút `Install` nằm trong Objects của **mọi** map, nên bản NoIntro vào là thấy Install luôn.
- Hand hint: bước đầu 0,5 s, các lần sau 5 s không thao tác; logo bay xong mới bắt đầu đếm.
- Trạng thái có sẵn khi vào màn (đeo băng đô, sạch bẩn) đặt ở **On Map Start** của màn đó.
- Công cụ Test Map có nút **0. Màn intro** khi `List Object In Intro` có node. `Test Start Map`: 0 = từ đầu, -1 = luôn vào intro, 1 trở lên = vào thẳng map đó, bỏ qua intro.

## Món đồ nhiều lớp

- Món ghép từ nhiều ảnh phải nằm chung **một node cha `Item_<tên>`**, không để các ảnh rời trên `Item Map N`: `Item_Lens` (hộp, 2 nắp, 2 lens), `Item_EyeShadow` (hộp đóng, hộp mở, vùng chấm, vùng chạm), `Item_Blush`, `Item_Mascara` (cây, ống), `Item_BrushCup` (cốc sau, các cọ, cốc trước), `Item_Dryer` (giá sau, máy sấy, giá trước), `Item_Device` (giá sau, máy rửa mặt, giá trước), `Item_WigBox` (đáy, tóc giả, thành trước, nắp), `Item_CottonBox` (hộp, bông đầu, bông thân), `Item_Needle` (cuộn chỉ, kim). Làm vậy **ngay từ lúc dựng ver mới**, không đợi gom sau.
- Node cha không có scale / xoay, đặt ngay tâm ảnh chính; thứ tự con = thứ tự lớp (dưới lên trên). Món cầm được vẫn mang `DrawItemController` riêng, thả tay tự về đúng cha và đúng lớp.
- Món chỉ có một ảnh thì giữ nguyên node có `Visual`, `TipPoint`.
- ⭐ **Hộp tóc giả `Item_WigBox` luôn làm đúng mẫu ver trước** (`PlayScene_3Man` ver47, `PlayScene.scene` `Item Map 4`). User đã bắt sửa 2 lần ở ver48, đừng tự chế:
  - con theo thứ tự: `WigBox_Bottom` (sprite) → `Wig` → `WigBox_Front` (sprite) → `WigBox_Lid`.
  - `WigBox_Lid` = **một bước riêng**: layer 1, `BoxCollider2D` phủ nắp, `DrawItemController` `itemType = 4` (DragAwayToFade), `fadeOnRelease = true`,
    `dragOffset (0,20)`, `playFxOnComplete = true`, `completeFxToPlay = 20` (BoxOpen), con `Visual` là ảnh nắp. Khoá sau bước liền trước.
  - `Wig` = `SnapToTarget` vào `Snap_Wig`, `requireItemsToUnlock = [WigBox_Lid]`, `hintDragTarget = Snap_Wig`, cầm lên **phóng to bằng
    `DrawItemGraphic.enableScaleOnDrag = true`, `dragScaleMultiplier` 1,4–1,8**. Không dùng ảnh `Open`, không tắt nắp bằng event lúc cầm tóc.
  - Nắp và tóc đều nằm trong `itemsInMap`, `mapHints`, nhóm tim, và được tính vào `totalItemsRequired`.

## Màn cởi đồ

- Đồ cũ (`Old_*`): `DragAwayToFade` và bật **Fade On Release**: chạm vào món, **thả tay ra là món rơi mờ và biến mất**, không đòi kéo xa.
- Không phát tiếng vải (`Cloth`) khi cởi xong từng món; giữ tiếng vui kèm trái tim của nhóm.

## Bản 3 màn

- Màn 2: hộp phấn mắt và hộp lens **mở sẵn**, không có bước chạm mở.
- Màn cuối: tay gợi ý **kéo băng đô ra** (`HeadBand_Remove`), dùng kiểu gợi ý DragAwayToFade bình thường (kéo ngang), không làm hướng riêng; chạm đâu cũng ra store.
- Bản `1stClickMap2` (chỉ chơi màn cởi đồ): cùng scene, thêm `"storeFromMap": 2` trong `creatives/levels/<id>.json` (mẫu: c0025, c0026). Board → **📦 Build hàng loạt** tự xuất đúng từng bản (mỗi scene build một lần), chỉ build tay mới phải đặt `GameManager` → **Store From Map** = 2.
