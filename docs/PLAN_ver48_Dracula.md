# Plan ver48 Dracula – Bá tước Dracula (PlayScene_3Man · 3 màn · HasIntro + NoIntro)

## Tóm tắt

- **Hai bản, chung một scene:** bản **HasIntro** có màn mở đầu before | after, bản **NoIntro** vào thẳng màn 1. Làm bản HasIntro trước, xong nhân bản file creative và chỉ đổi cờ intro.
- **Màn intro (chỉ bản HasIntro):** Màn hình chia đôi. Bên trái là ông cụ tóc bạc đeo kính, vest tím; bên phải là Dracula áo choàng đỏ cầm gậy dơi, nền lâu đài rèm đỏ. Có chữ "Tap to cosplay". Chạm là vào màn 1.
- **Màn 1 – Cởi đồ:** Ông cụ đứng cả người trong phòng có thảm xanh, kệ hồng (giống ảnh brief). Ảnh Dracula lúc xong nằm ở góc trái trên. Người chơi chạm lần lượt: kính → áo vest tím → áo len caro xanh → áo sơ mi trắng → quần tím → giày trái → giày phải. Chạm vào món nào thì món đó rơi xuống và mờ đi, cuối cùng còn bộ đồ lót tím.
- **Màn 2 – Rửa mặt và làm tóc:** Camera phóng lên nửa người trong phòng tắm. Người chơi khoác khăn choàng lên vai, bôi sữa rửa mặt, chà máy rửa mặt cho ra bọt, lau sạch bằng khăn, cạo trụi tóc bạc bằng tông đơ, đội tóc giả tím, bôi kem vuốt tóc rồi chải lược hồng thành kiểu tóc tím vuốt ngược.
- **Màn 3 – Cạo râu → ra store:** Bàn đổi sang bộ cạo râu (bát bọt, cọ, hũ kem, quả cầu xanh, dao cạo). Tay gợi ý kéo cọ bôi bọt lên râu. Chạm vào đâu cũng mở store.

Khung lấy theo bản mẫu `R1_Cosplaydom_ver4_05022026_sailor` và ver47 (`PlayScene_3Man`): 3 map, ra store ở map 3.

---

## 1. Nguồn đã xem

| Nguồn | Đã xem | Rút ra |
|---|---|---|
| Ảnh brief | Đủ | Màn 1: ông cụ đứng cả người, kính, vest tím, len caro xanh, cổ sơ mi trắng, quần tím, giày đen, phòng thảm xanh + ảnh after Dracula nền rèm đỏ. Màn 2: ảnh chụp game ở bàn rửa mặt (khăn gấp kem, khăn cuộn trắng, tuýp, tông đơ / máy rửa mặt, hũ kem, lược hồng), ghi "vào màn rửa mặt cạo râu này". Màn 3: tóc tím vuốt ngược, bàn có bát bọt, cọ, hũ kem, quả cầu xanh, dao cạo; "click đầu tiên sang store". Ghi chú: làm 2 ver có / không mở đầu |
| Video (16 tấm tổng hợp, hình chi tiết 0:12–0:56, 3:44–3:50) | Đủ | Thứ tự game gốc: **rửa mặt + làm tóc (0:10–0:52)** → **cạo râu, đắp mặt nạ (0:53–1:42)** → trang điểm (1:43–2:55) → làm gậy (2:56–3:42) → **cởi đồ (3:43–3:50)** → sơn người, mặc đồ (3:51–4:40) → dáng kết (5:00) |
| Video – đoạn rửa mặt, làm tóc | Hình 0:10–0:52 | 1) kéo kính khỏi mặt; 2) **khăn gấp kem = khăn choàng**, kéo lên vai thì vest biến thành khăn choàng; 3) vòi sen làm ướt mặt (mặt xanh nước); 4) tuýp sữa rửa mặt → chấm kem; 5) máy rửa mặt → bọt trắng phủ mặt; 6) vòi sen xả bọt; 7) **khăn cuộn trắng** lau mặt → sạch; 8) hộp xanh hiện ra, tông đơ cạo tóc bạc → đầu trọc; 9) hộp mở ra có **tóc giả tím**, kéo lên đầu; 10) hũ kem vuốt tóc chấm lên tóc; 11) lược hồng chải → tóc tím vuốt ngược |
| Video – đoạn cạo râu | Hình 0:53–1:42 | Bàn đổi đồ: bát bọt, cọ, hũ kem, quả cầu xanh, dao cạo. 1) **cọ nhúng bát bọt rồi bôi lên râu**; 2) dao cạo → sạch râu; 3) hũ kem mở ra → miếng dán mắt vàng; 4) quả cầu xanh → mặt nạ giấy |
| Video – đoạn cởi đồ | Hình 3:44–3:50 | Giày trái, giày phải → vest → áo len → **áo sơ mi trắng** → quần. Bên dưới là áo ba lỗ + quần đùi tím. Không có kính (đã tháo ở màn rửa mặt) |
| Ripper `Dracular_Phase1.cs` | Tên trường | `removeOldGlass` → `snapSalonCape` → `waterFace` → `cleanserFace` → `cleanserMachine` → `waterFaceAgain` → `towelFace` → `boxHairSHow` → `shaveHair` → `snapWig` → `hairGel` → `combHair` → `groupItem2` → `beardGel` → `shaveBeard` → `snapEyeMask` → `snapFaceMask`. Khớp video. Thân hàm đã mất |
| Ripper `Dracular_Phase4.cs` | Tên trường | `removeCloth` (cởi đồ) → `sprayBody` → mặc đồ |
| Ripper `Level39.unity` | Tên node | `RemoveCloth` có `Blazer`, `Shirt`, `Trouser`, `Shoe_L`, `Shoe_R` và nhóm `P1_Jacket`, `P1_Sweater`, `P1_Shirt`, `P1_Pants`, `P1_ShoeL/R`, `P1_RemoveGlass`; bàn `Desk`/`Slot_0..2`: `SalonCape`, `Cleanser`, `FacialMachine`, `TowelFace`, `Wigbox`/`BoxHair_*`, `Wig`, `HairWaxBox`, `Comb`, `BrushSoap`, `Brush`, `BeardCream`, `LidGel`, `BoxFacemask` |
| Spine `59.dracula play able.json` (4.2.43, 1 atlas 4049², scale 0.6) | Toàn bộ slot, anim | Anim: `1.idle`, `2.angry`, `3.happy`, `4.end game`, `5.idle end game`, `6.idle end game home`. Đủ slot đồ base, khăn choàng, nước, bọt, tóc bạc, đầu trọc, tóc giả tím 2 kiểu, kem tóc, kem râu, bộ đồ Dracula. **Không có slot dơi** (ảnh `spine/bat` chỉ nằm ở bản `json/59.dracula.json` 7 atlas) |

---

## 2. Bảng từng bước

### Trạng thái tóc / mặt theo slot (dùng cho cả màn 1–3)

| Trạng thái | Slot bật | Ảnh |
|---|---|---|
| Tóc bạc (màn 1, đầu màn 2) | `hair1` | tóc bạc bù xù (mặc định của spine) |
| Sau tông đơ | `hair_03` | đầu trọc lún phún tóc bạc |
| Sau đội tóc giả | `wig_03` | tóc tím rối, rủ xuống trán |
| Sau kem tóc | `wig_03` + `wax_hair_02..05` | các vệt kem trắng trên tóc |
| Sau chải (cuối màn 2, cả màn 3) | `cos_wig_04` | tóc tím vuốt ngược có chóp nhọn giữa trán |
| Râu (màn 1–3) | `hair_beard_Up`, `hair_beard_down` | ria và chòm râu bạc |
| Mặt bẩn (màn 1, đầu màn 2) | `makeup_dirty` | đốm nâu trên mặt |

### Màn intro – chỉ bản HasIntro (node `Intro` trong `ScaleGameplay`, không phải map)

| # | Phần | Thao tác | Slot / anim spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 0 | Nửa trái: ông cụ chưa hoá trang | Chỉ xem | trạng thái màn 1: `base_glass`, `base_comp_L/R`, `base_comp_arm_L/R`, `base_lend`, `base_lend_shirt_L/R`, `base_shirt`, `base_shirt_arm_L/R`, `base_shirt_upper_L/R`, `base_trouser`, `base_Shoe_L/R`, `hair1`, `makeup_dirty`; anim `1.idle` | spine động, nền phòng thảm xanh như màn 1 | — |
| 0 | Nửa phải: Dracula | Chỉ xem | bộ cos: `cos_body`, `cos_arm_*`, `cos_Coat_back`, `cos_coat_*`, `cos_Arm_coat_L/R`, `cos_Shirt_2`, `cos_scarf`, `cos_Trouser`, `cos_Shoe_L/R`, `cos_Glover_L/R`, `cos_line_coat`, `cos_wig_04`, `cos_ear_L/R`, `cos_Brow_L/R`, `cos_eye_B_*`, `cos_purpil_*`, `cos_lip`, `cos_tooth_L/R`, `face_grey_makeup_L/R`, gậy `cos_staff` + `cos_forearm_L_2`; anim `5.idle end game` (lặp) | nền `spine/Bg_final_phase.png` (lâu đài rèm đỏ); tắt toàn bộ slot `base_` quần áo, `hair1`, `hair_beard_*` | — |
| 0 | Chạm bất kỳ | Chạm → vòng `Circle` → màn 1 | — | Hand tap sau 0,5 s | `Click` |

- Chữ **"Tap to cosplay"** (`TextBottom`) nằm trong `List Object In Intro`.
- Logo ở giữa bề ngang lúc intro, vào màn 1 trượt sang góc phải (`LogoDock`, Intro Node = `Intro`, Screen Center = `Canvas3D`, bật Avoid Notch).
- Lúc dựng kiểm anim `5.idle end game` có tự bật đủ bộ cos không; thiếu slot nào thì bật bằng `Character` khi intro hiện.

### Màn 1 – Cởi đồ (map `Map1_Undress`, nền phòng thảm xanh, kệ hồng)

**On Map Start:** tư thế cả người; bật đủ đồ base như ảnh brief, `hair1`, `makeup_dirty`, râu; tắt `salon_cape`, `makeup_water`, `makeup_cleasner_blend`, `cleasner_apply_1/2`, `hair_02`, `hair_03`, `wig_03`, `cos_wig_04`, `wax_hair_02..05`, `beard_cream1/2`.

| # | Món | Thao tác | Slot spine tắt khi cầm | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 1 | Kính | Chạm, thả tay là rơi mờ đi | `base_glass` | `DragAwayToFade` + Fade On Release; không khoá; **hand tap 0,5 s**; collider phủ cả gọng (~300×120 px, mở rộng tối thiểu 150 px chiều cao); `On Cancel` trả slot | Tiếng vui + tim khi xong cả bộ (không dùng `Cloth`) |
| 2 | Áo vest tím | Như trên | `base_comp_L`, `base_comp_R`, `base_comp_arm_L`, `base_comp_arm_R` | khoá sau kính | như trên |
| 3 | Áo len caro xanh | Như trên | `base_lend`, `base_lend_shirt_L`, `base_lend_shirt_R` | khoá sau vest; cắt collider để không lấn vest/quần | như trên |
| 4 | Áo sơ mi trắng | Như trên | `base_shirt`, `base_shirt_arm_L/R`, `base_shirt_upper_L/R` | khoá sau áo len (xem câu hỏi 3) | như trên |
| 5 | Quần tím | Như trên | `base_trouser` | khoá sau sơ mi; cắt collider phía trên để không lấn áo | như trên |
| 6 | Giày trái (đen) | Như trên | `base_Shoe_L` | khoá sau quần; collider ≥ 150 px | như trên |
| 7 | Giày phải (đen) | Như trên | `base_Shoe_R` | khoá sau giày trái | như trên |

- Còn lại `base_underwear` (áo ba lỗ + quần đùi tím).
- Map config: `itemsInMap` 7 món, `completeDelay ≈ 0,3`, `OnMapCompleted = TurnOnNextMap`. HeartRewardGroup = cả 7 món.
- Ảnh after ở **góc trái trên** (`LogoLeft/KhungDen/AnhDemo`), mặt Dracula nằm giữa khung; logo góc phải.
- Hand hint: bước đầu 0,5 s (logo bay xong mới đếm), sau đó 5 s không thao tác mới hiện lại. Tay chạm rồi kéo ngang ra. Giống nhau ở cả 2 bản.

### Màn 2 – Rửa mặt + làm tóc (map `Map2_WashHair`, nền phòng tắm, bàn chung 2 hàng)

**Vào map:** trượt nền sang phòng tắm (`slideNodes`), zoom nhân vật lên nửa người (khai `poses`), mặt nằm khoảng 46 % chiều cao. Đồ đã cởi ở màn 1 **không mặc lại**, kính cũng không đeo lại (khác ảnh chụp màn 2 trong brief, xem mục 4). **On Map Start:** giữ `hair1`, `makeup_dirty`, râu; vai trần.

Bàn (theo ảnh brief): hàng sau khăn gấp kem · khăn cuộn trắng · tuýp sữa rửa mặt · tông đơ; hàng trước máy rửa mặt · hũ kem vuốt tóc · lược hồng. Hộp tóc giả hiện ra ở chỗ khăn gấp sau bước 12.

| # | Món | Thao tác | Slot spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 8 | Khăn gấp kem (khăn choàng) | Kéo lên vai, thả vào là khoác | bật `salon_cape` | `SnapToTarget` vào vai; vùng hút ~250 px; không khoá; hint kéo từ khăn lên vai | `Poppy/towel` |
| 9 | Tuýp sữa rửa mặt | Kéo lên mặt, chấm 2 lần | bật `cleasner_apply_1`, `cleasner_apply_2` | `DirectDraw`, TipPoint ở miệng tuýp; target mặt ~1,5× bound; `requiredDrawTimes = 2`, không continuous; khoá sau 8; hint kéo tới rồi xoay tròn trên má | `cleanser` |
| 10 | Máy rửa mặt (xanh ngọc) | Chà khắp mặt | bật `makeup_cleasner_blend` (bọt), tắt `cleasner_apply_1/2` | TipPoint ở đầu chổi; continuous ~1,5 s; auto complete 80 %; khoá sau 9; hint xoay tròn ở vùng chưa có bọt | `Poppy/wash_machine` |
| 11 | Khăn cuộn trắng | Lau mặt | tắt `makeup_cleasner_blend`, `makeup_dirty` | continuous ~1,5 s; auto complete 80 %; khoá sau 10; hint đưa qua đưa lại trên mặt | `Poppy/towel` |
| 12 | Tông đơ | Cạo tóc, đưa qua lại | tắt `hair1`, bật `hair_03` | TipPoint ở lưỡi tông đơ; target cả mái tóc; continuous ~2 s, `progressWhenStill = true`; đổi tóc khi xong hẳn; tóc rụng dùng prefab `HairFX`; khoá sau 11 | tiếng tông đơ (chưa có, mục 3) |
| 13 | Tóc giả tím trong hộp (`Item_WigBox`: đáy hộp, tóc giả, thành trước) | Hộp hiện ra (anim Awake), kéo tóc giả lên đầu | tắt `hair_03`, bật `wig_03` | hộp bật bằng `OnCompleteEvent` của 12; `SnapToTarget` đỉnh đầu, vùng hút ~220 px; gốc node tóc đặt ở phần có hình (quy tắc 13); xem câu hỏi 2 | `snapSound` |
| 14 | Hũ kem vuốt tóc | Kéo lên tóc, chấm | bật `wax_hair_02`, `wax_hair_03`, `wax_hair_04`, `wax_hair_05` | TipPoint ở miệng hũ; `requiredDrawTimes = 2`; ~1 s; khoá sau 13 | `Poppy/cream` |
| 15 | Lược hồng | Chải ngược tóc | tắt `wig_03`, `wax_hair_02..05`; bật `cos_wig_04` | continuous ~1,5 s; target cả tóc; khoá sau 14; hint đưa qua đưa lại từ trán ra sau | `sfx_comb_0` |

- Map config: `targetsInMap` = `T_Cape`, `T_Cleanser`, `T_Device`, `T_Towel`, `T_Shave`, `T_Wig`, `T_Wax`, `T_Comb` (đặt dưới `<spine>/Map2Targets`); `itemsInMap` = 8 món; `completeDelay = 0`; `OnMapCompleted = TurnOnNextMap`.
- Khoá thứ tự bằng `requireItemsToUnlock` 8 → 15; hand hint cùng thứ tự, tay luôn chuyển động.
- HeartRewardGroup: nhóm "rửa mặt" (9–11), nhóm "làm tóc" (12–15); khăn choàng 8 đi cùng nhóm rửa mặt.
- `SpineEmotionController`: `happyAnimationName = '3.happy'`, `angryAnimationName = '2.angry'`; slot cười / cau lấy từ key attachment của 2 anim (đọc lúc dựng).
- `ProgressTrackingManager.totalItemsRequired` = 15 (7 món màn 1 + 8 bước màn 2).

### Màn 3 – Cạo râu (map `Map3_Shave`, cùng phòng tắm, đổi đồ trên bàn) → ra store

**On Map Start:** giữ `salon_cape`, `cos_wig_04`, râu `hair_beard_Up/down`, mặt sạch. Đồ màn 2 mờ đi (`fadeNodes`), `Item Map 3` hiện lên.

| # | Món | Thao tác | Slot spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 16 | Cọ cạo râu + bát bọt | Tay gợi ý kéo cọ từ bàn lên râu rồi xoay tròn; **chạm đâu cũng mở store** | (nếu được kéo tới) bật `beard_cream1`, `beard_cream2` | `openStore = true`; hint delay 1 s; món đầu là `DirectDraw` có TipPoint ở đầu cọ + `<spine>/Map3Targets/T_Beard` (layer 2, continuous, collider to) | `cream_brush_0` |
| — | Bát bọt, hũ kem, quả cầu xanh, dao cạo | Chỉ bày trên bàn | — | `Item Map 3` có `FadeInChildren` (từ dưới lên, offset 80, 0,4 s, stagger 0,1); hàng sau: bát, cọ, hũ kem, quả cầu xanh (x ≈ -340 / -115 / 115 / 345); hàng trước: dao cạo | — |

- Không có bước bắt buộc: vào map là chạm đâu cũng `GotoStore`.
- Công dụng các món theo video (để bày cho đúng, không cần chơi): bát + cọ = bọt cạo râu, dao cạo = cạo râu, hũ kem = gel miếng dán mắt, quả cầu xanh = mặt nạ giấy.

---

## 3. Asset còn thiếu và cách xử lý

| Thiếu | Ở đâu | Cách xử lý |
|---|---|---|
| Spine chưa nạp vào project | `59.dracula/json play able/` | Chép `59.dracula play able.json` + `.atlas.txt` + `.png` vào `assets/0.Spines/DraculaJson/`. Dùng bản play able (1 atlas) thay vì bản `json/` 7 atlas cho nhẹ. `defaultAnimation = animation = '1.idle'` (không phải `Idle`), loop. Đọc lại scale thật của spine node trước khi thu ảnh |
| Ảnh full đồ cởi (kính, vest, áo len, sơ mi, quần, giày trái, giày phải) | Thư mục asset chỉ có mảnh spine nửa trái (`base_comp_L`, `base_lend`, `base_Shoe_L`…) | Lấy ảnh full trong ripper theo node `RemoveCloth/*` / `P1_*` (quy tắc 17), thu theo bề ngang slot trên spine, căn mép trên (áo, quần) hoặc đế (giày) |
| Dụng cụ màn 2 (khăn gấp, khăn cuộn, tuýp, máy rửa mặt, tông đơ, hộp tóc giả, tóc giả, hũ kem, lược hồng) | Ripper `Desk`/`Slot_0..1` | Tra node → ảnh trong `Texture2D`. Không có thì dùng prefab sẵn: `FaceCleanser`, `WashMachine`, `DryTowel`, `Comb`; tóc giả lúc cầm dùng `spine/cos/wig_03.png` thu nhỏ |
| Dụng cụ màn 3 (bát bọt, cọ, hũ kem, quả cầu xanh, dao cạo) | Ripper `BrushSoap`, `Brush`, `LidGel`, `BoxFacemask`, dao cạo | Tra node → ảnh; không có thì prefab `DipBrush` cho cọ |
| Nền phòng thảm xanh (màn 1, nửa trái intro) và phòng tắm (màn 2, 3) | Ripper node nền của `Phase_4` và `Phase_1` | Tra node → ảnh; thu cạnh dài về 696 px, `sizeMode = CUSTOM`, giữ content size |
| Nền after (nửa phải intro) | `spine/Bg_final_phase.png` | Dùng luôn, thu cạnh dài về 696 px |
| Ảnh after góc trái | Ripper `Texture2D` (ảnh Dracula xong) | Cắt khung quanh mặt, thu đúng cỡ hiển thị. Không có thì chụp spine Dracula ở anim `5.idle end game` trên nền `Bg_final_phase` |
| Bàn | | Bàn chung `Table-larger-surface-brown-preserved.png` (quy tắc 16), không dùng bàn gỗ của video |
| **Tiếng tông đơ** | Project không có | Dùng tạm `Poppy/dryer` (tiếng máy rè) cho bước 12; có file tiếng tông đơ thì thay |
| Âm thanh khác | Đã có: `Poppy/towel`, `cleanser`, `Poppy/wash_machine`, `snapSound`, `Poppy/cream`, `sfx_comb_0`, `cream_brush_0`, `sfx_man_happy_2`, `man_wrong` | Không cần thêm |
| Dơi bay ở màn after | Chỉ có trong spine bản `json/` (7 atlas) | Bỏ, không cần cho PLY |

---

## 4. Chỗ các nguồn lệch nhau

| Chỗ lệch | Brief / kịch bản | Video | Ripper | Chọn |
|---|---|---|---|---|
| Thứ tự màn | Cởi đồ là màn 1 | Cởi đồ gần cuối | `Phase4.removeCloth` | **Brief**: màn 1 |
| Kính | Kịch bản: tháo kính ở màn 1 | Tháo ở màn rửa mặt | `Phase1.removeOldGlass` | **Kịch bản**: màn 1, món đầu tiên (chỗ hand tap) |
| Ảnh chụp màn 2 có kính + vest | Ảnh brief màn 2 vẫn đeo kính, mặc vest | Đúng như vậy vì game gốc chưa cởi đồ | — | Màn 2 **vai trần, không kính** vì đã cởi ở màn 1; khoác khăn choàng ở bước 8 cho giống hình |
| Thứ tự cởi đồ | Kính → vest → len → quần → giày | Giày → vest → len → sơ mi → quần | — | **Kịch bản** (cũng đúng luật "đồ lớn trước") |
| Áo sơ mi trắng | Không nhắc (ảnh brief có cổ áo trắng) | Có cởi riêng | Có node `Shirt` / `P1_Shirt` | **Cởi riêng** sau áo len (câu hỏi 3) |
| Giày | "Giày đen" 1 bước | Cởi từng chiếc | `Shoe_L`, `Shoe_R` | **Từng chiếc** theo quy tắc của skill |
| Hai loại khăn ở màn 2 | Chưa rõ | Khăn gấp kem = khăn choàng vai; khăn cuộn trắng = lau mặt | `snapSalonCape`, `towelFace` | Dùng **cả hai** theo video (câu hỏi 1) |
| Thứ tự màn 2 | Đề xuất: rửa mặt → máy rửa mặt → khăn → tông đơ → kem tóc → lược | Thêm khăn choàng đầu tiên, vòi sen 2 lần, tóc giả sau tông đơ | Khớp video | Giữ thứ tự đề xuất, **thêm khăn choàng (đầu) và tóc giả (sau tông đơ)**, **bỏ vòi sen** |
| Tóc giả tím | Không nhắc | Có, kéo từ hộp lên đầu | `snapWig`, `Wig`, `Wigbox` | **Thêm**: không có thì cạo trọc xong chải lược không ra tóc tím như ảnh màn 3 (câu hỏi 2) |
| Vòi sen | Ảnh brief màn 2 không thấy vòi sen | Làm ướt mặt trước, xả bọt sau máy rửa mặt | `waterFace`, `waterFaceAgain` | **Bỏ** cho gọn; khăn lau sạch bọt luôn (câu hỏi 1) |
| Màn 3 – bước gợi ý | Kịch bản: dao cạo | Cọ bôi bọt lên râu trước, dao cạo sau | `beardGel` trước `shaveBeard` | **Video**: tay gợi ý kéo cọ bôi bọt; ảnh brief không ghi món nào (câu hỏi 4) |
| Hũ kem, quả cầu xanh màn 3 | Chưa rõ | Hũ = gel miếng dán mắt; quả cầu = mặt nạ giấy | `snapEyeMask`, `snapFaceMask` | Chỉ bày trên bàn, không chơi (chạm đầu đã ra store) |
| Bàn | Bàn gỗ 2 tầng | Bàn gỗ 2 tầng | — | **Bàn chung** (quy tắc 16), 2 hàng món trên cùng mặt bàn |
| Chữ "Tap to cosplay" | Ghi ở màn 1 | — | — | Theo quy tắc đã chốt từ ver46: chỉ ở màn intro, bản NoIntro không hiện |
| Ảnh after | Góc trái hoặc phải | — | — | **Góc trái** (quy tắc 9), logo góc phải |
| Tên anim idle | — | — | — | Spine dùng `1.idle` (không có `Idle`) |

---

## 5. Việc làm ở lượt sau (theo thứ tự)

1. Nạp spine Dracula bản play able, idle `1.idle`. Đọc scale thật của spine node.
2. Tra ảnh trong ripper (đồ cởi, dụng cụ, nền, ảnh after), thu đúng cỡ hiển thị, `packable = false`, sao lưu ảnh gốc.
3. Màn intro (bản HasIntro): node `Intro` chia đôi before | after, "Tap to cosplay", `LogoDock`, chạm → `Circle` → màn 1.
4. Map 1: xoá đồ ver47, dựng 7 món cởi đồ, ảnh góc trái.
5. Map 2: nền phòng tắm, bàn chung, 8 món theo thứ tự, target dưới `Map2Targets`, hộp tóc giả bật sau tông đơ.
6. Map 3: đồ cạo râu bày bàn, cọ + `T_Beard`, `openStore`.
7. Khai 3 chỗ cùng thứ tự: `GameManager.maps`, `DrawItemManager.mapConfigs` (map 1, 2, 3), `HandHintManager.mapHints`.
8. Bấm từng nút Công cụ Test Map (có nút **0. Màn intro**), chơi thử từ intro tới store, xoay ngang / dọc.
9. Tạo creative HasIntro (`scene` = PlayScene_3Man, `branch` = `Cosplaydom_ver48_Dracula`, `"intro": true`), rồi nhân bản thành NoIntro (`"intro": false`).

---

## Cần bạn trả lời

1. **Màn 2 dùng hai khăn thế nào, có vòi sen không?** Video: khăn gấp kem là khăn choàng khoác lên vai (bước đầu màn 2), khăn cuộn trắng để lau mặt; giữa chừng còn 2 lần dùng vòi sen (làm ướt mặt, xả bọt).
   *Nếu không trả lời:* dùng cả hai khăn như video, bỏ vòi sen (khăn lau sạch bọt luôn).
2. **Có thêm bước đội tóc giả tím sau khi cạo tóc không?** Kịch bản không có, nhưng cạo trọc xong phải có tóc giả thì kem + lược mới ra được tóc tím như ảnh màn 3.
   *Nếu không trả lời:* thêm bước tóc giả (hộp hiện ra sau khi cạo xong, kéo tóc lên đầu). Màn 2 thành 8 bước.
3. **Có cởi áo sơ mi trắng riêng không?** Video và ripper có cởi sơ mi sau áo len; kịch bản chỉ ghi kính, vest, áo len, quần, giày.
   *Nếu không trả lời:* cởi riêng, màn 1 có 7 món: kính, vest, áo len, sơ mi, quần, giày trái, giày phải.
4. **Màn 3 tay gợi ý món nào?** Kịch bản ghi dao cạo, video thì bôi bọt bằng cọ trước rồi mới cạo.
   *Nếu không trả lời:* tay gợi ý kéo cọ bôi bọt lên râu (đúng bước đầu của game gốc). Chạm đâu cũng ra store nên không ảnh hưởng luồng chơi.
