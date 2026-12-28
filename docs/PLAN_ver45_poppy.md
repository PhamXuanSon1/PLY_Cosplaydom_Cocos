# Plan ver45 Poppy: làm lại giống level gốc

> **Tiến độ (28/12/2026):** đã làm đủ bước 0–50 + dáng kết, chia thành 14 map (mỗi lần chuyển cảnh 1 map). Còn lại: build thử đo dung lượng, chốt điểm ra store.
> Cột "Nay" và mục 2 bên dưới là tình trạng **trước** khi làm lại. Các checkbox cũng chưa cập nhật.

Nguồn: `F:\AssetGame\AssetCosplaydom\RipperCosplaydom\ExportedProject\Assets`

- Scene: `_GAME/Levels/VinhLB/LvCosplayMascotPoppyPlaytime/Level19.unity` (còn đủ vị trí, slot, thời gian, ngưỡng)
- Script: `Scripts/Assembly-CSharp/VinhLB/LevelCosplayMascotPoppyPlaytime.cs` (chỉ còn tên hàm và biến, **phần thân hàm đã mất**). Thứ tự hiệu ứng nhỏ bên trong mỗi bước phải suy ra từ tên biến và từ video.

## 1. Quy đổi Unity → scene Cocos

Camera gốc: orthographic 12, khung 1080×1920, nên **1 đơn vị = 80 px**.

| Cần tính | Công thức |
|---|---|
| x | `X × 80` (trừ gốc của phase: 0 / 20 / 40 / 60) |
| y trong node `Table` | `Y × 80 + 851` |
| y trong node `Scene` | `Y × 80 − 324` |
| Scale ảnh | `scale gốc × 0,8` |
| Spine cận cảnh | scale `1,92`, y `−3708` (đang là 1,9 và −3671) |

Đã đối chiếu: khăn 399, băng đô 379, tuýp sữa 451, đúng bằng số đo từ video (399 / 380 / 453).

## 2. So sánh tổng quan

| Hạng mục | Game gốc | Bản hiện tại |
|---|---|---|
| Bố cục, cỡ đồ map 1–3 | | Khớp, lệch vài px |
| Số bước | 51 (bước 0–50) | 16 thao tác |
| Cách tô kem, phấn, nhuộm | **Cọ đi tới đâu hiện tới đó**, đủ 58–70% là xong | Cả lớp hiện mờ dần cùng lúc |
| Nước, bọt, khăn, sấy, chải | Giữ trong vùng 2 giây | 0,6–1,2 giây |
| Mắt | Trái và phải là 2 vùng riêng | 1 vùng chung |
| Đồ có nắp (lens, má hồng, phấn mắt, hộp tóc giả) | Chạm mở nắp trước | Không có |
| Cầm đồ | Xoay riêng từng món, đồ nằm lệch lên trên ngón tay, bám tay có độ trễ | Xoay ở vài món, bám tay cứng |
| Chuyển phase | Nền và bàn trượt ngang 0,5 giây | Đổi ngay |
| May thú bông | Bước 31–48 | Không có |
| Thay đồ | Cởi 8 món, mặc 11 món, tạo dáng kết | Hiện khay rồi ra store |

### Chỗ đang sai logic so với gốc

1. **Lược** đang ra luôn mái bằng (`bang_04`). Gốc: lược ra tóc thẳng (`bang_03` + `back_03`), gắn tóc giả mới ra `bang_04` + `back_04`.
2. **Xịt nước lần 1** đang xoá vết bẩn. Gốc: lần 1 chỉ làm ướt, vết bẩn mất ở lần xả thứ 2 cùng với bọt.
3. **Phấn má** đang bật luôn contour. Gốc: contour và highlight hiện ở bước tán (11), má hồng là bước 12.
4. **Cọ mắt** đang đổi cả mi, kẻ mắt, lông mày. Gốc: 3 bước với 3 dụng cụ (13, 14, 15).
5. **Mút** đang bật luôn highlight. Gốc: highlight thuộc bước 11.
6. **Hai bím và hai nơ** đang gắn một lần cả đôi. Gốc: từng bên một.
7. **Băng đô** đang tự biến mất. Gốc: người chơi tự kéo bỏ (bước 17).

## 3. Chi tiết từng bước

Ký hiệu: ✅ đã đúng, 🟡 có nhưng khác cách làm, ❌ chưa có. "Vẽ" = lộ hình theo vệt cọ. "Giữ" = đưa vào vùng và giữ/di chuyển đủ giây.

### Phase 1: rửa mặt (nền `BG-bath`)

| Bước | Dụng cụ | Thao tác | Slot spine | Thông số | Âm | Nay |
|---|---|---|---|---|---|---|
| 0 | Băng đô | Kéo thả lên đầu | tắt `Base_Hair_bang`, `Base_dirt_hair`; bật `headband`, `_2`, `_3` | hút 480 px, to 1,2 khi kéo | pop | ✅ |
| 1 | Vòi sen | Giữ | hiện `face_water` | 2 s; vùng x ±320 | water_shower | 🟡 |
| 2 | Sữa rửa mặt | Chạm 4 điểm: trán, má trái, má phải, cằm | `face_wash_apply1` → `4`, mỗi điểm một cái | xoay −150° | cream_3 | 🟡 |
| 3 | Máy rửa | Giữ + di chuyển | hiện `face_wash`, mờ các `apply` | 2 s; bọt bay 3 chỗ | wash_machine | 🟡 |
| 4 | Vòi sen | Giữ | mờ `Base_dirt_head`, `face_wash` | 2 s | water_shower | ❌ |
| 5 | Khăn | Giữ + di chuyển | mờ `face_water` | 2 s; vùng x ±260 | towel | 🟡 |

### Phase 2: makeup (nền `BG-makeup`)

| Bước | Dụng cụ | Thao tác | Slot spine | Thông số | Âm | Nay |
|---|---|---|---|---|---|---|
| 6 | Lens | Chạm mở nắp L/R, kéo từng lens vào mắt | `Pupil_L`, `Pupil_R` | hút 240 px, to 1,5 | box_open | 🟡 |
| 7 | Kem nền | Vẽ | `foundation_apply` | 70%, xoay −10° | cream_2 | 🟡 |
| 8 | Mút | Vẽ | `foundation`, mờ dần kem ở bước 7 | 70%, xoay 20° | brush_3 | 🟡 |
| 9 | Thỏi concealer | Vẽ | `conclear_apply` | 58%, xoay 20° | brush_3 | ❌ (đang là đồ trang trí) |
| 10 | Thỏi contour | Vẽ | `contour_apply` | 58%, xoay 20° | brush_3 | ❌ (đang là đồ trang trí) |
| 11 | Cọ lớn | Vẽ (tán) | `contour` + `highlight`, mờ bước 9 và 10 | 60% mỗi lớp, xoay 30° | brush_3 | ❌ |
| 12 | Cọ lớn | Mở hộp má hồng, chấm, rồi vẽ | `blush` | 60% | brush_3 + magic-sparkle | 🟡 |
| 13 | Cọ mắt | Mở bảng phấn, chấm, tô từng mắt | `eyeshadow_L/R`, `Eye_close_*` mới; mờ bản cũ | 0,75 s mỗi mắt | brush_3 | 🟡 |
| 14 | Mascara | Tô từng mắt | `Eyeliner_L1/L2`, `R1/R2` | 0,5 s mỗi mắt, xoay −145° | brush_3 | ❌ |
| 15 | Cọ mày | Tô từng bên | `Brow_L`, `Brow_R` | 0,5 s mỗi bên, xoay −40° | brush_3 | ❌ |
| 16 | Son | Tô môi | `makeup_mouth_01`, tắt `Base_Mouth` | 1 s; vùng x ±96 | brush_3 | 🟡 |

### Phase 3: tóc (nền `BG-hair`, trên bàn đổi 3 lượt đồ)

| Bước | Dụng cụ | Thao tác | Slot spine | Thông số | Âm | Nay |
|---|---|---|---|---|---|---|
| 17 | Băng đô | Kéo vứt đi | trả lại `Base_Hair_bang`, `Base_dirt_hair` | | pop | ❌ |
| 18 | Vòi sen | Giữ | `hair_water` + `hair_back_water` | 2 s | water_shower | ❌ |
| 19 | Dầu gội | Chạm 4 điểm trên tóc | 4 vệt dầu gội (sprite) | xoay 30° | cream_3 | ❌ |
| 20 | Bàn chải gội | Giữ + di chuyển | `hair_soap` + `hair_soap_back` | 2 s, bọt 4 chỗ | brush | ❌ |
| 21 | Vòi sen | Giữ | mờ bụi tóc và bọt | 2 s | water_shower | ❌ |
| 22 | Khăn | Giữ + di chuyển | mờ lớp nước | 2 s | towel | ❌ |
| 23 | Máy sấy | Giữ | `Base_Hair_*` → `bang_02` + `back_02` (tóc xù) | 2 s | dryer | ❌ |
| 24 | Lược | Giữ + di chuyển | `_02` → `bang_03` + `back_03` (tóc thẳng) | 2 s, xoay −30° | brush | 🟡 |
| 25 | Hộp tóc giả | Vứt nắp, kéo mái lên đầu | `_03` → `bang_04` + `back_04` | hút 640 px, to 1,8 | pop | ❌ |
| 26 | Kéo | Chạm vào mái | `bang_04` → `bang_05` | tóc rơi | cut | ❌ |
| 27 | Bình xịt đỏ | Vẽ | `bang_06` 70%, `back_05_L/R` 25% mỗi bên; tắt `bang_05`, `back_04` | xoay −30° | spray | 🟡 |
| 28 | 2 dây buộc | Kéo từng dây | trái: `06a_L` + `06b`; phải: `06a_R` + `06c` | hút 480 px | pop | 🟡 |
| 29 | Máy kẹp tóc | Giữ từng bên | `06b` → `07a`, `06c` → `07b` | 1 s mỗi bên, xoay −50°, có khói | iron_1 | 🟡 |
| 30 | 2 nơ | Kéo từng nơ | `hair_tie`, `hair_tie2` | hút 480 px, to 1,5 | pop | 🟡 |

### Phase 4: may thú bông (nền `BG_theme_3`) ❌ toàn bộ

Lặp lại 5 lần trên tấm vải lông: **vẽ theo nét → cắt theo nét → (nhồi bông) → khâu**.

| Bước | Bộ phận | Nhồi bông | Số nét vẽ / cắt |
|---|---|---|---|
| 31–33 | Tay | không | 1 vùng / 2 nét |
| 34–36 | Chân | không | 1 / 2 |
| 37–40 | Đầu | có | 1 / 1 |
| 41–44 | Thân | có | 1 / 1 |
| 45–47 | Bàn tay + bàn chân (vải vàng) | không | 1 / 2 |
| 48 | Ghép 12 mảnh lên bóng mờ | | thân, đầu trước; tay, chân sau thân; bàn tay sau 2 tay… |

### Phase 5: thay đồ (nền phòng ngủ → sân khấu)

| Bước | Thao tác | Thông số |
|---|---|---|
| 49 | Cởi 8 món: 2 giày → 2 tất trắng → 2 tất đen; váy; áo | camera 40, y −22; tất chỉ mở sau khi bỏ giày |
| 50 | Mặc 11 món từ khay cuộn ngang | camera 51, y −31,5; hút 6–7 đơn vị; có bóng mờ gợi ý nhấp nháy |
| Kết | Đổi nền `bg_end 1`, anim `End game` → `End game idle` | camera 49 |

Thứ tự mặc: tất, găng → váy dưới → váy trên → áo → tay áo; giày sau tất.

## 4. Việc cần làm

### Đợt 0: chuẩn bị
- [ ] Commit bản hiện tại làm mốc quay lại.
- [ ] Build thử 1 bản AppLovin để biết dung lượng thật. Mọi đợt sau so với mốc này.

### Đợt 1: khung tương tác (làm trước vì các phase đều dùng)
- [ ] **Vẽ lộ hình**: lấy lại `SpineMaskReveal.ts` + `SpineMaskReveal.effect` từ commit `01efb7b` (đã gỡ ở `04dc84a`). Bản cũ tối đa 4 nhóm; ver này cần 10 lớp nên sửa thành: tô xong lớp nào thì chuyển lớp đó sang hiện hẳn và trả kênh cho lớp sau. Ngưỡng hoàn thành đặt theo từng target.
- [ ] **Dụng cụ dùng lại nhiều bước**: vòi sen (4 lần), cọ lớn (2 lần), khăn. Dùng `extraMakeupIDs` có sẵn; target bước sau chỉ bật khi bước trước xong (`OnAppliedEvent`).
- [ ] **Chạm theo điểm** (sữa rửa mặt, dầu gội): 4 target nhỏ cùng ID, chạm là xong.
- [ ] **Chạm mở nắp**: lens, má hồng, phấn mắt.
- [ ] **Kéo vứt đi**: băng đô, nắp hộp, quần áo cũ. Dùng loại `DragAwayToFade` có sẵn.
- [ ] **Chấm phấn rồi tô**: loại `DipAndDraw` có sẵn.
- [ ] **Cầm đồ**: thêm độ trễ bám tay, độ lệch và góc xoay riêng cho từng món theo bảng trên; thả tay bay về 0,3 s.
- [ ] **Chuyển phase**: nền và bàn trượt ngang 0,5 s.
- [ ] **Số phase**: `GameManager` và `HandHintManager` hiện cứng 4 map; đổi sang danh sách.
- [ ] Chép âm thanh cần dùng, đổi `.ogg` sang `.mp3`, thêm vào `FxType` (chỉ thêm ở cuối enum).

**Xong khi:** mỗi kiểu thao tác chạy đúng trên một món mẫu, không lỗi console.

### Đợt 2: phase 1 + 2 (bước 0–16)
- [ ] Đóng gói lại spine: thêm `contour_apply`, `conclear_apply`.
- [ ] Sửa các lỗi logic 2, 3, 4, 5 ở mục 2.
- [ ] Thêm mascara, cọ mày, bảng phấn đóng/mở, hộp má hồng đóng/mở, đế máy rửa trước/sau.
- [ ] Thay cốc cọ tự vẽ bằng ảnh gốc `box_front` / `box_back`.
- [ ] Hạt: bọt xà phòng, bụi phấn, lấp lánh khi chấm phấn.

**Xong khi:** chơi hết 17 bước, chụp từng bước đặt cạnh khung hình video.

### Đợt 3: phase 3 (bước 17–30)
- [ ] Đóng gói spine: thêm nước, bọt, `bang_02/03/05`, `back_02/04`.
- [ ] Sửa lỗi logic 1, 6, 7; ba lượt đồ trên bàn.
- [ ] Thay máy uốn bút bằng máy kẹp gốc (2 mảnh), kéo 2 lưỡi có anim cắt.
- [ ] Hạt: gió máy sấy, khói kẹp tóc, tóc vụn rơi.

**Xong khi:** đủ 14 bước, tóc đổi đúng 7 trạng thái như video.

### Đợt 4: phase 5 (bước 49–50 + kết)
- [ ] Spine: thêm bộ `Set_Poppy` và 2 anim `End game`.
- [ ] Cởi 8 món, khay cuộn ngang 11 món, bóng mờ gợi ý, luật thứ tự mặc.
- [ ] Zoom 2 mức, đổi nền sân khấu, tạo dáng.

### Đợt 5: phase 4, may thú bông (bước 31–48)
- [ ] Vẽ và cắt theo nét trên sprite: dùng `MaskReveal.ts` (bản cho sprite) cũng trong commit `01efb7b`.
- [ ] Làm một khuôn "vẽ → cắt → nhồi → khâu" rồi nạp dữ liệu cho 5 bộ phận, không viết 5 lần.
- [ ] Ghép 12 mảnh theo luật phụ thuộc.

Để cuối vì tách rời hoàn toàn, thiếu nó các phase khác vẫn chơi được.

### Đợt 6: điểm ra store và xuất bản
- [ ] Chọn bước bắt đầu mở store (đặt được bằng một số, không sửa code).
- [ ] Kiểm tra màn dọc, ngang, máy yếu; build các kênh; đưa lên Creative Board.

## 5. Rủi ro

| Rủi ro | Cách xử lý |
|---|---|
| **Dung lượng**: đủ 51 bước phải thêm nhiều lớp tóc, bộ váy, ảnh may thú bông | Đo sau mỗi đợt. Vượt mức thì hạ cỡ ảnh tóc, nền trước |
| **Độ dài**: video chơi hết gần 7 phút, quá dài với quảng cáo | Làm đủ rồi đặt điểm ra store sớm, hoặc cắt thành nhiều bản (rửa mặt, makeup, tóc, thay đồ) |
| Vẽ lộ hình từng bị gỡ ở ver37, chưa rõ lý do | Thử riêng trên máy thật ở đợt 1. Không ổn thì quay về mờ dần nhưng chia vùng nhỏ |
| Thân hàm gốc đã mất | Đối chiếu video cho thứ tự hiệu ứng, âm thanh |

## 6. Ảnh lấy từ bản rip

Đều có trong `Texture2D` của bản rip, trừ `fabric` phải lấy từ sprite hoặc bộ `Base items`:

- Phase 2: `box_front`, `box_back`, `eyeshadow_1_1`, `blush_5`, `BlushPowder1_0`, `BlushPowder1_open_0`, `mascara_1/2`, `paint_brush_0`, `brush_face`, `brush_eye`
- Phase 3: `shampoo_1_0`, `shampoo_02_0`, `scalp_massage_brush_1a`, `HairBlowDryer`, `stand_2a/2b`, `wig_3`, `box_01_4/02_4/03_4`, `scissors_1a/1b`, `hair_straightener_1a/1b`
- Phase 4: `fabric_*_mask`, `fabric_*_cut`, `*_marker`, `knife_2`, `needle_4`, `cotton_02_0`, `hint_2`, `body_02`, `head_02`…
- Phase 5: `bg-make-up`, `bg_end 1`, bộ quần áo trong `Base items/Full_clothes`
