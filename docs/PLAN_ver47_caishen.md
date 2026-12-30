# Plan ver47 Caishen – Thần Tài (PlayScene_3Man · 3 màn · HasIntro + NoIntro)

## Tóm tắt

- **Hai bản, chung một scene:** bản **HasIntro** có màn mở đầu, bản **NoIntro** vào thẳng màn 1. Làm bản HasIntro trước, xong thì nhân bản file creative và chỉ đổi cờ intro.
- **Màn intro (chỉ bản HasIntro):** Màn hình chia đôi. Bên trái là cậu bé áo xanh lúc chưa hoá trang, bên phải là Thần Tài đã hoá trang xong, đứng tạo dáng trên nền đồng cỏ hoa đào. Có chữ "Tap to cosplay". Chạm một cái là vào màn 1.
- **Màn 1 – Cởi đồ:** Cậu bé đứng cả người trong phòng tắm (gương vòm, bồn rửa, rèm tím), giống ảnh brief. Ảnh Thần Tài lúc hoàn thành nằm ở góc trái trên. Người chơi chạm lần lượt vào áo thun xanh, quần jean, rồi từng chiếc giày. Món nào được chạm thì rơi xuống và mờ dần, còn lại bộ đồ lót đỏ.
- **Màn 2 – Làm tóc:** Camera phóng to lên nửa người. Cậu bé tóc rối, mặt còn lem bẩn. Trên bàn có kéo, lược, bình xịt đen và hộp tóc nối. Người chơi chải gọn tóc, gắn bộ tóc nối dài, cắt mái (cắt xong ra luôn kiểu rẽ ngôi giữa), rồi xịt tóc thành màu đen.
- **Màn 3 – Rửa mặt → ra store:** Cảnh chuyển sang phòng tắm, có vòi sen trên đầu, trên bàn có máy rửa mặt hồng, tuýp sữa rửa mặt xanh và khăn trắng. Tay gợi ý kéo vòi sen qua mặt, nhưng chạm vào đâu cũng mở store.

Khung lấy theo bản mẫu `R1_Cosplaydom_ver4_05022026_sailor`: 3 map, ra store ở map 3.

---

## 1. Nguồn đã xem

| Nguồn | Đã xem | Rút ra |
|---|---|---|
| Ảnh brief | Đủ | Màn 1: cậu bé áo xanh trong phòng tắm (đúng ảnh `caishen_b.png` của ripper) + ảnh after Thần Tài. Màn 2: tóc rối, mặt bẩn, bàn có kéo · lược · bình xịt đen · hộp nâu. Màn 3: tóc đen dài, mặt ướt dưới vòi sen, bàn có máy rửa mặt · sữa rửa mặt · khăn. Ghi chú: làm 2 ver (có / không mở đầu) |
| Video (16 tấm tổng hợp + hình chi tiết 0:30–0:50, 4:14–4:20) | Đủ | Thứ tự game gốc: gội đầu (0:00–0:29) → **làm tóc (0:30–0:49)** → **rửa mặt (0:50–1:13)** → đắp miếng dán, trang điểm, gắn râu (1:14–2:33) → làm mũ (2:34–3:20) → máy gắp (3:21–4:09) → **cởi đồ (4:10–4:18)** → mặc đồ (4:19–4:50) → dáng kết |
| Video – đoạn làm tóc | Hình 0:30–0:49 | 1) lược chải tóc rối → tóc bát úp có mái; 2) kéo tóc dài nâu từ hộp lên đầu → tóc dài; 3) kéo cắt mái → mái thưa hai bên, lấm tấm tóc vụn; 4) lược chải lại → rẽ ngôi giữa; 5) bình xịt đen → tóc đen |
| Video – đoạn cởi đồ | Hình 4:14–4:18 | Áo thun → giày + tất từng bên → quần jean. Bên dưới là áo ba lỗ + quần đùi đỏ |
| Ripper `LevelCosplayCaishen.cs` | Tên bước | Step 6 Comb Hair → Step 7 **Add Wig** → Step 8 **Cut Hair** → Step 9 Comb Hair 2 → Step 10 **Dye Hair** → Step 11 Wash Face… Step 40 Remove Old Items |
| Ripper `Level223.unity` | Thông số | Mỗi lần chải 2 s, gội/sấy/rửa mặt 2 s; cắt tóc đổi `bang_03→bang_04` và `hair_back_01→hair_back_02`; nhuộm tắt `bang_05`, `tophoe`, `hair_back_02`, vẽ màu lên 2 lớp (đủ 70 % và 60 %); cởi đồ: giày T/P tự do, tất sau giày cùng bên, quần sau cả 2 giày, áo tự do |
| Ripper `Texture2D` | Vài ảnh | `caishen_b.png` (ảnh before đủ nền phòng tắm, giống brief màn 1), `caishen_f.png` (ảnh after đủ nền), `caishen.png` (icon mặt 153 px) |
| Spine `than tai export.json` (4.2.43) | Toàn bộ slot, anim | Anim: `1.idle`, `2.angry`, `3.happy`, `4.endgame`, `5.idle end game`, `5.idle end game home`. Đủ slot tóc 6 kiểu, tóc sau 3 kiểu, quần áo base, bẩn mặt, bộ đồ Thần Tài |

---

## 2. Bảng từng bước

### Trạng thái tóc theo slot (dùng cho cả màn 1–3)

| Trạng thái | Slot bật | Ảnh |
|---|---|---|
| Tóc ngắn gọn (màn 1, ảnh before) | `bang_01`, `tophoe` | tóc nâu ngắn kiểu con trai |
| Tóc rối (đầu màn 2) | `bang_02`, `tophoe` | tóc nâu bù xù |
| Sau chải | `bang_03`, `tophoe` | bát úp có mái bằng |
| Sau gắn tóc nối | `bang_03`, `tophoe`, `hair_back_01` | thêm tóc sau dài |
| Sau cắt mái | `bang_05`, `tophoe`, `hair_back_02` | rẽ ngôi giữa, tóc sau ngắn hơn (bỏ `bang_04`) |
| Sau nhuộm (cuối màn 2, cả màn 3) | `bang_06`, `hair_back_03` | tóc đen dài |

### Màn intro – chỉ bản HasIntro (node `Intro` trong `ScaleGameplay`, không phải map)

| # | Phần | Thao tác | Slot / anim spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 0 | Nửa trái: cậu bé chưa hoá trang | Chỉ xem | trạng thái màn 1: `base_shirt`, `base_shirt_arm_L/R`, `base_trouser`, `base_socks_L/R`, `base_shoes_L/R`, `bang_01`, `tophoe`; tắt `tophoe_dust`, `bang_dust_01`; anim `1.idle` | spine động, nền phòng tắm như màn 1 | — |
| 0 | Nửa phải: Thần Tài | Chỉ xem | bộ cos: `cos_dress`, `cos_dress_B`, `cos_shirt_01/02`, `cos_trouser`, `cos_shoes_L/R`, `belly_pad`, `cos_hip_belt`, `cos_gemstone_belt_*`, `cos_neckle`, `cos_gold_ shoulder_L/R`, `cos_hat`, `cos_ear_L/R`, `beard_1/2/3_*`, `bang_06`, `hair_back_03`, `god_eyebrowS_L/R`, `god_eyeliner_01_L/R`, `red_dot`, `blush`, `makeup_lips`, `cos_eye_L/R`, tay cầm `cos_big_gold` + `bag_*` + `gold`; anim `5.idle end game` (lặp) | nền đồng cỏ `BGB` + lớp trước `BGF`, `BGF2`; tắt toàn bộ slot `base_` quần áo | — |
| 0 | Chạm bất kỳ | Chạm → vòng `Circle` → màn 1 | — | Hand tap sau 0,5 s | `Click` |

- Chữ **"Tap to cosplay"** (`TextBottom`) nằm trong `List Object In Intro`.
- Logo ở giữa bề ngang lúc intro, vào màn 1 trượt sang góc phải (`LogoDock`, Intro Node = `Intro`, Screen Center = `Canvas3D`, bật Avoid Notch).
- Lúc dựng kiểm anim `5.idle end game` có tự bật đủ bộ cos không; thiếu slot nào thì bật bằng `Character` ngay khi intro hiện.

### Màn 1 – Cởi đồ (map `Map1_Undress`, nền phòng tắm gương vòm)

**On Map Start:** tóc `bang_01` + `tophoe`; tắt `tophoe_dust`, `bang_dust_01`, `dirt` (mặt sạch, tóc gọn như ảnh brief); bật đồ lót `base_body`.

| # | Món | Thao tác | Slot spine tắt khi cầm | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 1 | Áo thun xanh | Chạm, thả tay là rơi mờ đi | `base_shirt`, `base_shirt_arm_L`, `base_shirt_arm_R` | `DragAwayToFade` + Fade On Release; không khoá; hand tap 0,5 s; `On Cancel` trả slot | Tiếng vui + tim khi xong cả bộ (không dùng `Cloth`) |
| 2 | Quần jean | Như trên | `base_trouser` | `requireItemsToUnlock` = áo; cắt collider phía trên để không lấn áo | như trên |
| 3 | Giày trái (trắng đỏ) | Như trên | `base_shoes_L` | khoá sau quần; collider ≥ 150 px | như trên |
| 4 | Giày phải | Như trên | `base_shoes_R` | khoá sau giày trái | như trên |

- Tất trắng `base_socks_L/R` **giữ nguyên** (xem câu hỏi 3).
- Map config: `itemsInMap` 4 món, `completeDelay ≈ 0,3`, `OnMapCompleted = TurnOnNextMap`. HeartRewardGroup = cả 4 món.
- Ảnh after ở **góc trái trên** (`LogoLeft/KhungDen/AnhDemo`) lấy từ `caishen_f.png`, mặt nằm giữa khung; logo góc phải.
- Hand hint: bước đầu sau 0,5 s (logo bay xong mới đếm), sau đó 5 s không thao tác mới hiện lại. Tay chạm rồi kéo ngang ra. Giống nhau ở cả 2 bản.

### Màn 2 – Làm tóc (map `Map2_Hair`, nền phòng gội đầu gương tròn, bàn chung)

**Vào map:** zoom nhân vật lên nửa người (khai `poses`). Áo xanh đã cởi ở màn 1 nên **không mặc lại** ở màn 2, 3 (đã chốt, khác ảnh brief). **On Map Start:** `bang_01 → bang_02` (tóc rối), bật `dirt` (mặt bẩn như ảnh brief), tắt `tophoe_dust`, `bang_dust_01`.

Bàn (trái → phải như video): kéo · lược · bình xịt đen · hộp tóc nối.

| # | Món | Thao tác | Slot spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 5 | Lược xanh ngọc | Kéo lên tóc, chải qua lại | tắt `bang_02`, bật `bang_03` | target phủ cả mái tóc ~1,5× bound; tô liên tục ~1,5 s; hint đưa qua đưa lại trên tóc | `sfx_comb_0` |
| 6 | Tóc nối nâu trong hộp (`Item_WigBox`: đáy hộp, tóc, nắp kính trước) | Kéo tóc từ hộp lên đỉnh đầu | bật `hair_back_01` (giữ `bang_03`) | `SnapToTarget` vào đỉnh đầu; vùng hút ~220 px; khoá sau bước 5; gốc node tóc đặt ở phần có hình (quy tắc 13) | `snapSound` |
| 7 | Kéo cắt (prefab `Scissors`) | Cắt mái | tắt `bang_03`, `hair_back_01`; bật `bang_05`, `hair_back_02` | `continuousMode`, `continuousRequiredSeconds = 3`; `progressWhenStill = true`; On Grab `playLoop`, On Drop `stopAfterLoop`; đổi tóc khi xong hẳn | `scissor_1` |
| 8 | Bình xịt đen | Xịt lên tóc, xoay tròn | tắt `bang_05`, `tophoe`, `hair_back_02`; bật `bang_06`, `hair_back_03` | TipPoint ở vòi xịt; target cả tóc; tô ~2 s; auto complete 80 %; hint kéo tới rồi xoay tròn ở vùng chưa đen | `sfx_spray` |

- Map config: `targetsInMap` = `T_Comb`, `T_Cut`, `T_Dye`; `itemsInMap` = 5 món (lược, nắp hộp, tóc nối, kéo, bình xịt), `completeDelay = 0`, `OnMapCompleted = TurnOnNextMap`.
- Khoá thứ tự bằng `requireItemsToUnlock` 5 → 8 (bình xịt chờ `T_Cut`); hand hint cùng thứ tự.
- `SpineEmotionController`: `happyAnimationName = '3.happy'` (`base_lips`: `mouth 1 → mouth 2`), `angryAnimationName = '2.angry'` (`mouth 3`/`mouth 4`).
- `ProgressTrackingManager.totalItemsRequired` = 9 (4 món màn 1 + 5 bước màn 2).

### Màn 3 – Rửa mặt (map `Map3_FaceWash`, nền phòng tắm gương vòm) → ra store

**On Map Start:** giữ tóc đen (`bang_06`, `hair_back_03`), mặt còn `dirt`.

| # | Món | Thao tác | Slot spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 10 | Vòi sen (treo trên đầu) | Tay gợi ý kéo vòi sen đưa qua đưa lại trên mặt; **chạm đâu cũng mở store** | (nếu được kéo tới) bật `face_wet` | `openStore = true`; hint delay 1 s; collider phủ cả đầu vòi lẫn ống nước (2 BoxCollider2D) | `water_shower_0` |
| — | Máy rửa mặt hồng, tuýp sữa rửa mặt xanh, khăn trắng | Chỉ bày trên bàn | — | `Item Map 3` có `FadeInChildren` (từ dưới lên, 0,4 s); máy rửa mặt là `Item_Device` (giá sau, máy, giá trước) | — |

- Nền đổi sang phòng tắm → trượt cảnh (`slideNodes`), bàn chung giữ nguyên.
- Không có bước bắt buộc: vào map là chạm đâu cũng `GotoStore`.

---

## 3. Asset còn thiếu và cách xử lý

| Thiếu | Ở đâu | Cách xử lý |
|---|---|---|
| Spine chưa nạp vào project | `130. than tai/json/` | Chép `than tai export.json` + `.atlas.txt` + `.png` vào `assets/0.Spines/CaishenJson/`. `defaultAnimation = animation = '1.idle'`, loop |
| Ảnh full đồ cởi (áo thun xanh, quần jean, giày trái, giày phải) | Thư mục asset chỉ có mảnh spine (`base_shirt`, `base_shirt_arm_L`, `base_trouser`, `base_shoes_L`). Trong `Level223.unity` các node `OldShirt_Remove`, `OldPants_Remove`, `OldShoe_L/R_Remove` **mất tham chiếu ảnh** (sprite rỗng) | Dò `Texture2D` của ripper bằng contact sheet, tìm ảnh áo thun xanh viền trắng, quần jean tím than, giày vải trắng đỏ giống video. Không tìm thấy mới dựng từ mảnh spine (lật ảnh `_L` thành `_R`) và ghi vào báo cáo (quy tắc 17) |
| Dụng cụ màn 2 | Ripper | Lược: sprite `comb` (node `Comb`), kéo: sprite `scissors_01` (node `Scissors`), tra qua `Sprite/*.asset` → `Texture2D`. Bình xịt đen (`SprayBottle_Black`), hộp tóc nối (`WigBox`), tóc nối (`Wig`) mất tham chiếu → dò `Texture2D` theo hình (hộp xanh xám nắp kính, bình đen nắp bạc). Kéo vẫn dùng hình + anim của prefab `Scissors` (quy tắc 5) |
| Tóc nối cầm trên tay | | Nếu ripper không có ảnh riêng: dùng ảnh spine `back_01.png` thu nhỏ làm hình lúc cầm |
| Dụng cụ màn 3 (vòi sen, máy rửa mặt hồng, tuýp xanh, khăn trắng) | Ripper (`VFX_Shower`, `Bottle_Cleanser`, `Towel`…) | Dò `Texture2D`; không có thì dùng prefab sẵn trong project: `Shower`, `FaceCleanser`, `DryTowel` |
| Nền phòng tắm gương vòm (màn 1, 3) và phòng gội đầu gương tròn (màn 2) | Ripper node `BG`, `BG_1`…`BG_4` (`BG_4` = sprite `BG_P3A`) | Tra từng node → ảnh; thu cạnh dài về 696 px, `sizeMode = CUSTOM`, giữ content size |
| Nền màn intro phần after | `girl/BG/BGB.png` (đồng cỏ), `BGF.png` (cỏ hoa phía trước), `BGF2.png` (cành hoa đào) | Dùng luôn, thu cạnh dài về 696 px |
| Ảnh after góc trái | `Texture2D/caishen_f.png` | Cắt khung quanh mặt, thu đúng cỡ hiển thị |
| Bàn | | Bàn chung `Table-larger-surface-brown-preserved.png` (quy tắc 16), không dùng bàn hồng của video |
| Âm thanh | Đã có: `sfx_comb_0`, `scissor_1`, `sfx_spray`, `snapSound`, `water_shower_0`, `sfx_man_happy_2`, `man_wrong` | Không cần thêm |

---

## 4. Chỗ các nguồn lệch nhau

| Chỗ lệch | Brief / kịch bản | Video | Ripper | Chọn |
|---|---|---|---|---|
| Thứ tự màn | Cởi đồ là màn 1 | Cởi đồ gần cuối | Step 40 | **Brief**: màn 1 |
| Thứ tự màn 2 | Kịch bản ghi kéo → lược → xịt → hộp (ảnh brief chỉ bày đồ trái → phải, không ghi thứ tự) | Lược → tóc nối → kéo → lược → xịt | Step 6–10 đúng như video | **Video + ripper**: ảnh brief không có thứ tự, và chỉ đúng thứ tự này mới ra tóc đen dài như ảnh brief màn 3 (câu hỏi 1) |
| Hộp nâu là gì | Chưa rõ | Hộp chứa tóc dài nâu, kéo lên đầu | `Add Wig`, `WigBox`, `Snap_Wig` | **Hộp tóc nối**, không phải sáp hay thuốc nhuộm |
| Bình xịt đen | Chưa rõ | Xịt → tóc đen | `Dye Hair`, `SprayBottle_Black` | **Xịt nhuộm đen** |
| Số bước màn 2 | 4 món | 5 bước (lược dùng 2 lần) | 5 bước | **4 bước** (bạn đã chốt): bỏ lần chải 2, gộp kết quả vào bước cắt |
| Kéo cắt | — | Cắt nhanh | 2 điểm chạm là xong | Cắt **3 giây** theo quy tắc 5 |
| Thứ tự cởi đồ | Áo → quần → giày | Áo → giày + tất → quần | Quần chỉ mở sau 2 giày | **Kịch bản**: áo → quần → giày (cũng đúng luật "đồ lớn trước") |
| Giày | "Đôi giày" 1 bước | Cởi từng chiếc | Mỗi chiếc 1 món | **Từng chiếc** (2 món) theo quy tắc của skill |
| Tất | Không nhắc | Có cởi | Có món tất | **Giữ tất** (câu hỏi 3) |
| Nền màn 1 | Phòng tắm gương vòm | Phòng thay đồ rèm hồng | `caishen_b.png` = phòng tắm | **Brief** |
| Dáng nhân vật màn 1 | Tóc ngắn, mặt sạch | Đã có râu, tóc đen dài (vì cởi đồ ở cuối) | `caishen_b.png` giống brief | **Brief**: `bang_01`, tắt bụi tóc và vết bẩn mặt |
| Gội đầu trước khi làm tóc | Không có | Có (vòi sen, dầu gội, khăn, máy sấy) | Step 0–5 | **Brief**: bỏ, màn 2 vào thẳng tóc rối đã khô |
| Chữ "Tap to cosplay" | Ghi ở màn 1 | — | — | Theo quy tắc đã chốt ở ver46: chỉ ở màn intro, bản NoIntro không hiện (câu hỏi 2) |
| Màn 3 | Chạm đầu tiên ra store | Vòi sen là bước đầu | Step 11 Wash Face | Chạm đâu cũng ra store, tay gợi ý kéo vòi sen |

---

## 5. Việc làm ở lượt sau (theo thứ tự)

1. Nạp spine Caishen, idle `1.idle`. Đọc scale thật của spine node.
2. Tra ảnh trong ripper (đồ cởi, dụng cụ, nền, ảnh after), thu đúng cỡ hiển thị, `packable = false`, sao lưu ảnh gốc.
3. Màn intro (bản HasIntro): node `Intro` chia đôi before | after, "Tap to cosplay", `LogoDock`, chạm → `Circle` → màn 1.
4. Map 1: xoá đồ ver46, dựng 4 món cởi đồ, ảnh góc trái.
5. Map 2: bàn chung, 5 món theo thứ tự, target tóc dưới `Map2Targets`.
6. Map 3: nền phòng tắm, vòi sen + đồ bày bàn, `openStore`.
7. Khai 3 chỗ cùng thứ tự: `GameManager.maps`, `DrawItemManager.mapConfigs` (map 1, 2, 3), `HandHintManager.mapHints`.
8. Bấm từng nút Công cụ Test Map (có nút **0. Màn intro**), chơi thử từ intro tới store, xoay ngang / dọc.
9. Tạo creative HasIntro (`scene` = PlayScene_3Man, `branch` = `Cosplaydom_ver47_caishen`, `"intro": true`), rồi nhân bản thành NoIntro (`"intro": false`).

---

## Cần bạn trả lời

1. **Màn 2 làm theo thứ tự nào?** Kịch bản ghi kéo → lược → xịt đen → hộp nâu, nhưng video và ripper là lược → gắn tóc nối (hộp nâu) → cắt mái → chải lại → xịt đen. Chỉ thứ tự này mới ra tóc đen dài như ảnh màn 3.
   *Nếu không trả lời:* làm theo video.
   **Đã chốt:** lược → tóc nối → cắt mái → xịt đen, không chải lại lần 2.
2. **Bản NoIntro có hiện chữ "Tap to cosplay" ở màn 1 không?** Brief có ghi chữ này, còn ở ver46 bạn đã chốt là không hiện.
   *Nếu không trả lời:* chữ chỉ có ở màn intro của bản HasIntro, giống ver46.
3. **Có cởi tất trắng không?** Video và ripper có cởi tất (sau giày cùng bên), kịch bản chỉ ghi giày.
   *Nếu không trả lời:* giữ tất, màn 1 có 4 món: áo, quần, giày trái, giày phải.
