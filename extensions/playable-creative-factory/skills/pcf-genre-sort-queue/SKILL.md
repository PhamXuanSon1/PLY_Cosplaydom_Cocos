---
name: pcf-genre-sort-queue
description: Thể loại xếp hàng/sort khách lên xe theo màu (bus jam, cabin cột chạm lấy khách). Biến thể nên tạo, tham số tạo độ khó, bẫy level không giải được, cơ chế của level gốc và cách bot chơi thử.
---

# Thể loại: sort khách vào xe theo màu

## Biến thể và độ khó
- Biến thể nên tạo: dễ (ít xe, 2 cột cabin, nhiều slot), tương đương bố cục khác (cụm xe 2×2 hai mép), khó (nhiều xe/cabin, ít slot) [Bustopia, 2026-11-25]
- Tham số độ khó: số slot chờ (ít = khó nhất), số xe/cabin, số cột (1..3), số màu [Bustopia, 2026-11-25]
- Cơ chế game gốc lần lượt xuất hiện (ví dụ BusFlow): xe 4 hướng (L2) → xe dài 3/4 ô (L6) → cabin ẩn "?" (L8) → cabin nối (L14) → xe ẩn màu (L31) → cạnh bãi đóng, TNT + đá (L46) → spawner (L61) → cửa hầm (L81). Muốn creative "có cơ chế X" thì lấy level ngay sau mốc đó, ngắn hơn [Bustopia, 2026-12-21]
- Từ khoảng L8 game gốc có 400+ khách, 30–70 cabin, 40–65 lần chạm: quá dài cho playable; cho quảng cáo ưu tiên L1–L7 [Bustopia, 2026-12-21]

## Bẫy
- Tổng khách mỗi màu phải bằng tổng ghế màu đó; slot quá ít làm level không thắng được; kiểm bằng solver trừu tượng trước khi playtest [Bustopia, 2026-11-25]
- Cột cabin tự căn giữa khi một cột hết: toạ độ chạm trong playtest đổi theo, chụp lại ảnh trước khi chạm [Bustopia, 2026-11-25]
- Số màu bị khoá bởi palette/enum trong code: không "thêm màu" được nếu không scope logic [Bustopia, 2026-11-25]
- Cabin ẩn ở đầu cột lúc vào màn phải lộ màu ngay, nếu không màn mở đầu không có nước đi rõ [Bustopia, 2026-12-21]
- Bố cục 4 cột: nút Install che cabin hàng 2 cột 4, thanh booster che hàng 3; hàng đầu vẫn chạm được, ghi vào báo cáo chứ đừng sửa HUD bằng JSON [Bustopia, 2026-12-21]

## Bot chơi thử
- Bot tham lam (lấy cabin lên xe được, không thì lấp slot) thua level có cabin nối vì lấp slot bằng màu bị chặn. Bot tốt hơn: chỉ lấy cabin chưa lên xe được khi bãi đứng yên, ưu tiên cột có cabin kế tiếp lên xe được (thắng 10/13 level L1–L27) [Bustopia, 2026-12-21]
- Bot thua: dump trạng thái bãi; còn xe làn thông mà slot đầy màu bị chặn = bot dở, không phải level kẹt [Bustopia, 2026-12-21]
