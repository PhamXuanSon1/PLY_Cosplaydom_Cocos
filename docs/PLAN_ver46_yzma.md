# Plan ver46 Yzma (PlayScene_3Man · 3 màn · HasIntro + NoIntro)

## Tóm tắt

- **Hai bản:** làm bản **HasIntro** trước. Xong thì nhân bản file creative của nó thành một file **NoIntro**: cùng scene, chỉ đổi cờ intro. Không nhân đôi scene.
- **Màn intro (chỉ bản HasIntro):** Màn hình chia đôi: bên trái là Yzma lúc chưa hoá trang, bên phải là Yzma đã hoá trang xong và đang tạo dáng. Có chữ "Tap to cosplay". Người chơi chạm một cái là vào màn 1.
- **Màn 1 – Cởi đồ:** Yzma đứng cả người trong phòng thay đồ, ảnh Yzma lúc hoàn thành ở góc trái trên. Bản NoIntro vào game là tới thẳng màn này. Người chơi chạm (rồi kéo) lần lượt áo khoác xanh, áo sơ mi trắng, quần xanh lá, giày nâu để bỏ ra, còn lại bộ đồ lót đen.
- **Màn 2 – Trang điểm:** Camera phóng to vào mặt, băng đô xanh lá đã đeo sẵn. Người chơi đeo 2 kính áp tròng (hộp mở sẵn), chấm kem nền hồng, tán bằng mút, tô phấn mắt tím bằng cọ chấm từ bảng màu, kẻ mắt bằng bút kẻ mắt đen, rồi tô son tím. Không có bước dán mi giả.
- **Màn 3 – Tóc giả:** Băng đô được tháo, Yzma để lại mái tóc nâu, bên cạnh là đầu manocanh đội tóc giả tím búi cao. Vừa vào màn là bật ra store: tay gợi ý kéo tóc giả lên đầu, nhưng chạm vào đâu cũng mở store.

Khung lấy theo bản mẫu `R1_Cosplaydom_ver4_05022026_sailor`: 3 map, ra store ở map 3.

---

## 1. Nguồn đã xem

| Nguồn | Đã xem | Rút ra |
|---|---|---|
| Ảnh brief | Đủ | 3 màn; màn 2 bỏ khung đỏ (concealer + contour); lens mở sẵn; màn 3 vào là ra store |
| Video (172 hình) | 17 tấm tổng hợp | Thứ tự gốc: rửa mặt → trang điểm → làm tóc giả trên manocanh → đội tóc giả → làm khuyên tai → cởi đồ → mặc váy → dáng kết. **Video không có đoạn nào chơi trước bước cởi đồ**, nên PLY đảo cởi đồ lên đầu |
| Spine `yzma playable.skel.bytes` | Danh sách tên | Đủ slot quần áo, makeup, tóc, băng đô, tóc giả; anim `idle`, `happy`, `angry`, `end game`, `idle end game`. **Không có anim nhắm mắt** |
| Ripper `Yzma_Phase1.cs` | Tên biến | Thứ tự màn trang điểm: lens → kem nền → tán nền → concealer → contour → cọ tán → phấn mắt → **kẻ mắt (`eyeLiner`)** → dán mi → kẻ mày → son → tháo băng đô |
| Ripper `Yzma_Phase2/3/4.cs` | Tên biến | Phase 2: làm tóc giả trên manocanh (chải, cắt, sáp, xịt tím, gắn lên đầu); Phase 3: khuyên tai đá; Phase 4: cởi đồ + mặc đồ |
| Ripper `Texture2D` | Vài ảnh | Có `yzma_f.png` (ảnh after đủ nền, dùng cho góc trái), `mano_Yzma.png` (đầu manocanh trọc) |

---

## 2. Bảng từng bước

Ghi chú tên slot: danh sách tên trong file `.skel` dính thêm 1 ký tự rác ở cuối (vd `base_jacket_L8`, `cos_lip7`). Bảng dưới đã bỏ ký tự đó; lúc dựng sẽ đọc lại tên chính xác từ spine đã nạp vào Cocos.

### Màn intro – chỉ bản HasIntro (node `Intro` trong `ScaleGameplay`, không phải map)

| # | Phần | Thao tác | Slot / anim spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 0 | Nửa trái: Yzma trước khi hoá trang | Chỉ xem | đồ thường (`base_jacket_*`, `base_shirt_*`, `base_pant`, `base_shoes_*`, tóc nâu `hair_front_1`, `hair_bang_1`); anim `idle` | spine động, cùng nền phòng thay đồ | — |
| 0 | Nửa phải: Yzma đã hoá trang | Chỉ xem | bộ cos: `cos_dress_F/B`, `cos_dress_feather_*`, `cos_silk_ribbon_*`, `cos_bracelet_*`, `cos_earing_ball_*`, `cos_shoe_*`, `cos_wig_1/2`, `wig cap`, makeup đủ (lens, phấn mắt, kẻ mắt, son); anim `idle end game` (lặp) | spine động; tắt toàn bộ slot `base_` quần áo | — |
| 0 | Chạm bất kỳ | Chạm → vòng `Circle` → vào màn 1 | — | Hand tap gợi ý chạm sau 0,5 s | `Click` |

- Chữ **"Tap to cosplay"** (`TextBottom`) nằm trong `List Object In Intro`.
- Logo nằm giữa bề ngang ở màn intro, vào màn 1 thì trượt sang góc phải (`LogoDock`, Intro Node = `Intro`, Screen Center = `Canvas3D`, bật Avoid Notch).
- Nút `Install` có trong Objects của mọi map.
- Bản NoIntro dùng chung scene, `"intro": false` → bỏ qua node này, vào thẳng màn 1.

### Màn 1 – Cởi đồ (map `Map1_Undress`, nền phòng thay đồ có thảm)

| # | Món | Thao tác | Slot spine tắt khi cầm | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 1 | Áo khoác xanh | Chạm rồi kéo, thả tay là rơi mờ đi | `base_jacket_L`, `base_jacket_R`, `base_jacket_arm_L`, `base_jacket_arm_R` | `DragAwayToFade`, Fade On Release; mở đầu không khoá; hand tap sau 0,5 s | Tiếng vui + tim khi xong cả bộ (không dùng `Cloth`) |
| 2 | Áo sơ mi trắng | Như trên | `base_shirt`, `base_shirt_arm_L`, `base_shirt_arm_R` | `requireItemsToUnlock` = áo khoác; collider chỉ phần thân áo lộ ra giữa 2 vạt áo khoác cho tới khi áo khoác đi | như trên |
| 3 | Quần xanh lá | Như trên | `base_pant` | khoá sau sơ mi; cắt collider phía trên để không lấn áo | như trên |
| 4 | Giày nâu (2 chiếc 1 món) | Như trên | `base_shoes_L`, `base_shoes_R` | khoá sau quần; collider gồm 2 BoxCollider2D, mỗi chiếc 1 cái, tối thiểu 150 px | như trên |

- Đồ lót còn lại: `base_bodysuit` (áo ống + quần đùi đen như video) luôn bật.
- Ảnh rời mỗi món (`base_jacket.png`, `base_shirt.png`…) chỉ có nửa trái (`_L`) → xem mục 3.
- Map config: `itemsInMap` 4 món, `completeDelay ≈ 0,3`, `OnMapCompleted = TurnOnNextMap`. HeartRewardGroup = cả 4 món.
- Chữ **"Tap to cosplay"**: bản HasIntro chỉ hiện ở màn intro. Bản NoIntro hiện ở đầu màn 1 như brief, tắt khi sang map 2 (xem câu hỏi 1).
- Ảnh after `yzma_f.png` ở **góc trái trên** (`LogoLeft/KhungDen/AnhDemo`), mặt nằm giữa khung; logo ở góc phải (`LogoDock` tự tránh tai thỏ).
- Hand hint: bước đầu sau 0,5 s (logo bay xong mới bắt đầu đếm); sau đó 5 s không thao tác mới hiện. Kiểu tay: chạm rồi kéo ngang ra (như các bản 3 màn). Giống nhau ở cả 2 bản.

### Màn 2 – Trang điểm (map `Map2_Makeup`, nền phòng trang điểm, bàn 2 hàng)

Vào map: zoom nhân vật vào mặt (khai `poses`), **On Map Start** bật `cos_headband` + `headband_2`, tắt `hair_front_1`, `hair_bang_1` (tóc vén ra sau như video).

| # | Món | Thao tác | Slot spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 5 | Lens trái (trong hộp mở sẵn) | Kéo từ hộp vào mắt trái | bật `cos_pupil_L`, tắt `base_pupil_L` | `SnapToTarget`/target mắt trái; vùng hút ~220 px; to 1,5 khi cầm; hộp `Item_Lens` gồm hộp + 2 nắp đã mở + 2 lens | `Snap` |
| 6 | Lens phải | Kéo vào mắt phải | bật `cos_pupil_R`, tắt `base_pupil_R` | khoá sau lens trái | `Snap` |
| 7 | Chai kem nền hồng | Kéo tới mặt, chạm đủ 5 chấm (trán, 2 má, mũi, cằm) | bật `foundation_01` → `foundation_05`, mỗi chấm 1 slot | 5 target nhỏ cùng makeupID; TipPoint ở vòi bơm; `requiredDrawTimes = 2`; auto complete 80% | `Cream` |
| 8 | Mút trứng (tím nhạt) | Tán xoay tròn trên mặt | bật `foundation_blend`, tắt `foundation_01…05` khi xong | target cả mặt ~1,5× bound; tán ~1,2 s; auto complete 80%; hint xoay tròn ở vùng chưa tán | `Brush` |
| 9 | Cọ mắt (cán hồng) + bảng phấn tím (mở sẵn) | Cầm cọ, chấm vào ô tím, tô mí trái rồi mí phải | bật `cos_upper_lid_L/R`, `cos_under_lid_L/R` (tắt bản `base_` tương ứng) | `DipAndDraw`; mỗi mắt 1 target, 1–1,3 s; lấp lánh khi chấm | `Magic` khi chấm, `Brush` khi tô |
| 10 | Bút kẻ mắt đen (eyeLiner, đã chốt) | Kẻ dọc mí trên 2 mắt | bật `cos_eyeliner_top_L/R`, `cos_eyeliner_bot_L/R` | 2 target, 1 s mỗi mắt; TipPoint ở đầu bút; hint đi dọc nét mi | `Brush` |
| 11 | Son tím (vỏ vàng) | Tô môi | bật `cos_lip` (attachment `cos_mouth_1`), tắt `base_lip` | 1,5 s; target ~1,5× môi | `Brush` |

- Map config: `targetsInMap` = mọi target trên, `itemsInMap` = 7 món, `completeDelay = 0`, `OnMapCompleted = TurnOnNextMap`.
- Khoá thứ tự bằng `requireItemsToUnlock` đúng thứ tự 5 → 11; hand hint cùng thứ tự.
- `SpineEmotionController`: `happy` / `angry`; mặt cười dùng `Base_mouth_1→4`, khi đã có son dùng `cos_mouth_1→4`.
- `ProgressTrackingManager.totalItemsRequired` = 11 (4 món màn 1 + 7 món màn 2).
- Các món bị bỏ theo brief **không đặt lên bàn**: concealer, thỏi contour, cọ lớn tán contour. Hộp mi giả cũng không đặt (đã chốt: không có bước dán mi giả). Bút kẻ mày chưa đặt (xem câu hỏi 2).

### Màn 3 – Tóc giả (map `Map3_Wig`, cùng nền phòng trang điểm, bàn đổi đồ) → ra store

| # | Món | Thao tác | Slot spine | Thông số | Âm thanh |
|---|---|---|---|---|---|
| 12 | Tóc giả tím trên đầu manocanh | Tay gợi ý kéo tóc giả lên đầu Yzma; **chạm đâu cũng mở store** | (nếu được kéo tới) bật `wig cap`, `cos_wig_1`, `cos_wig_2`; tắt `hair_front_1`, `hair_bang_1` | `openStore = true` ở map này; hint kéo từ manocanh lên đỉnh đầu; delay hint 1 s | `Pop` |

- **On Map Start** map 3: tắt `cos_headband`, `headband_2`; bật lại `hair_front_1`, `hair_bang_1` (tóc nâu như ảnh brief).
- Nhân vật dịch sang trái một chút, manocanh đứng trên bàn bên phải (giống ảnh brief màn 3). `Item Map 3` có `FadeInChildren` (từ dưới lên, 0,4 s).
- Không cần bước bắt buộc nào: vào map là `GotoStore` khi chạm.

---

## 3. Asset còn thiếu và cách xử lý

| Thiếu | Ở đâu | Cách xử lý |
|---|---|---|
| Ảnh dụng cụ màn 2 (hộp lens, chai kem nền hồng, mút tím, bảng phấn 3 ô tím, cọ mắt cán hồng, bút kẻ mắt đen, son tím vỏ vàng) | Thư mục `135.yzma` **chỉ có ảnh spine** | Lấy trong `Texture2D` của ripper: tra node `Lensnap`, `Foundation`, `FoundationBlend`, `BoxEyeshadow`, `Brush`, `EyeLiner`, `Lipstick` trong `Level233.unity` → guid sprite → file ảnh. Món nào không tra được thì dùng ảnh có sẵn trong project (`Anna/base_item/phase 2/`, `Poppy/item/`, `DrawItems/`) và chỉnh màu cho giống video |
| Manocanh đội tóc giả tím | Ripper chỉ có `mano_Yzma.png` (đầu trọc) | Ghép: `mano_Yzma.png` + ảnh spine `cos_wig_1.png`, `cos_wig_2.png` đặt lên đầu manocanh (2 sprite con trong `Item_WigStand`) |
| Ảnh after góc trái | | `ripper/Texture2D/yzma_f.png`, cắt khung quanh mặt, thu về đúng cỡ hiển thị |
| Nền phòng thay đồ (màn 1) và phòng trang điểm (màn 2–3), bàn | Không có trong `135.yzma` (`BG.png` là nền đền dùng cho dáng kết) | Dùng nền và bàn đang có trong `PlayScene_3Man` (giống video). Không dùng `BG.png` |
| Ảnh rời quần áo chỉ có nửa trái (`base_jacket.png`, `base_shirt.png`, `base_shoes_L.png`…) | `spine/base` | Map 1 dùng cách tắt slot khi cầm + sprite rơi mờ. Sprite rơi: chụp từ spine (bật riêng slot của món, xuất ảnh), hoặc lật ảnh `_L` ghép thành cả đôi/cả áo. Resize theo scale spine, sao lưu ảnh gốc trước |
| Yzma đã hoá trang ở màn intro (bản HasIntro) | | Không cần ảnh mới: dùng chính spine Yzma, bật bộ slot `cos_*` và chạy anim `idle end game`. Lúc nạp spine kiểm atlas có đủ ảnh váy, lông vũ, tóc giả |
| Animation nhắm mắt khi tô mắt | Spine không có | Bỏ: mắt mở khi tô (không ảnh hưởng gameplay). Nếu cần thì phải thêm anim vào file `.spine` gốc rồi xuất lại |
| Spine chưa nạp vào project | | Chép `yzma playable.skel.bytes` + `.atlas.txt` + `.png` vào `assets/0.Spines/YzmaJson/`. Đóng gói lại atlas chỉ khi thiếu slot |
| Âm thanh | Đã có đủ: `Snap`, `Cream`, `Brush`, `Magic`, `Pop`, tiếng vui | Không cần thêm |
| Nến lửa (`flame loop candle`, 21 hình) | | Không dùng (chỉ cho dáng kết; màn intro dùng nền phòng thay đồ) |

---

## 4. Chỗ các nguồn lệch nhau

| Chỗ lệch | Brief / kịch bản | Video | Ripper | Chọn |
|---|---|---|---|---|
| Vị trí màn cởi đồ | Màn 1 | Gần cuối (sau làm tóc, khuyên tai) | Phase 4 | **Brief**: màn 1 |
| Thứ tự quần và giày | Quần rồi giày | Giày rồi quần | (mất thân hàm) | **Brief**: quần → giày (cũng đúng luật "đồ lớn trước, đồ bé sau") |
| Ống đen trên bàn | "Bút kẻ mắt (đoán)" | Trông như cây mascara, tô vào mi | Tên biến `eyeLiner`, kiểu tô mờ dần | **Kẻ mắt (eyeLiner)**: người duyệt đã chốt; slot là `cos_eyeliner_top/bot` |
| Chai hồng / quả trứng | Kem nền / mút | Chai chấm 5 chấm lên mặt, mút tán đều | `foundationApply` + `foundationBlended` | Đúng như đoán; mút là **bước riêng** |
| Cọ trên bàn | "Có kẻ mày không?" | Cọ cán hồng = tô phấn mắt; cọ lớn nâu = tán contour; kẻ mày bằng **bút chì riêng** (thanh mảnh hàng dưới) | `eyeShadow`, `blended`, `eyeBrow` là 3 bước riêng | Cọ hồng chỉ để tô phấn mắt; cọ lớn bỏ theo khung đỏ |
| Dán mi giả | Không có | Có (sau kẻ mắt) | `snapEyelash` | **Bỏ**: người duyệt đã chốt |
| Kẻ mày tím | Không có | Có (sau dán mi) | `eyeBrow` | **Brief**: bỏ (câu hỏi 2) |
| Đoạn before/after đầu game | Không để (bản NoIntro) | Không có | Không có | Người duyệt yêu cầu thêm bản **HasIntro**; bản NoIntro giữ đúng brief |
| Tháo băng đô | Không nói | Kéo băng đô ra cuối màn makeup | `throwHeadband` | Tự tháo khi sang màn 3 (không thêm bước) |
| Màn 3 | Vào là ra store | Đội mũ lưới trước rồi mới đội tóc giả | `wig cap` là slot riêng | Ra store ngay; gợi ý kéo tóc giả, khi đội bật luôn cả `wig cap` |
| Màn rửa mặt | Không có | Có (vòi sen, sữa rửa, máy, khăn) | Có | **Brief**: bỏ |

---

## 5. Việc làm ở lượt sau (theo thứ tự)

1. Nạp spine Yzma, đặt `defaultAnimation = animation = 'idle'`, loop. Đọc lại scale thật của spine node.
2. Tra và chép ảnh dụng cụ từ ripper, ảnh after, manocanh; resize đúng cỡ hiển thị, không atlas (`packable = false`).
3. Màn intro (bản HasIntro): node `Intro` chia đôi trước | sau (2 spine động), "Tap to cosplay" trong `List Object In Intro`, `LogoDock`, chạm → `Circle` → màn 1.
4. Map 1: xoá đồ ver cũ, dựng 4 món cởi đồ, ảnh góc trái.
5. Map 2: bàn 2 hàng (hàng trên: hộp lens, chai kem nền, mút, bút kẻ mắt, son; hàng dưới: bảng phấn, cọ mắt), target dưới `Map2Targets`.
6. Map 3: manocanh + tóc giả, `openStore`.
7. Khai 3 chỗ cùng thứ tự: `GameManager.maps`, `DrawItemManager.mapConfigs` (map 1, 2, 3), `HandHintManager.mapHints`.
8. Bấm từng nút Công cụ Test Map (có nút **0. Màn intro**), chơi thử trên preview từ intro tới store, thử xoay ngang/dọc ở intro và mọi map.
9. Tạo creative **HasIntro**: `creatives/levels/<id>.json` với `scene` = PlayScene_3Man, `branch` = `Cosplaydom_ver46_yzma`, `"intro": true`.
10. Bản HasIntro chạy ổn thì **nhân bản file đó** thành file creative NoIntro: id mới, tên "… Không intro", `"intro": false`, giữ nguyên `scene` và `branch`. Chơi thử bản NoIntro: vào thẳng màn 1, có chữ "Tap to cosplay", hand tap sau 0,5 s.

---

## Cần bạn trả lời

1. **Bản NoIntro có hiện chữ "Tap to cosplay" ở màn 1 không?** Brief muốn có. Quy ước chung là chữ này chỉ thuộc màn intro, nên bản NoIntro (bỏ qua intro) sẽ không thấy chữ nếu giữ quy ước.
   *Nếu không trả lời:* bản NoIntro vẫn hiện chữ ở đầu màn 1 như brief, tắt khi sang màn 2. Bản HasIntro chỉ hiện chữ ở intro.
2. **Có thêm bước kẻ chân mày tím không?** Video kẻ bằng bút chì riêng, spine có slot `cos_eyebrow_L/R`; brief không ghi.
   *Nếu không trả lời:* bỏ bước, chân mày giữ màu nâu.
3. **Màn 3 có cần đội tóc giả xong mới ra store không?**
   *Nếu không trả lời:* vào màn 3 là chạm đâu cũng ra store, tay chỉ gợi ý kéo tóc giả lên đầu.
