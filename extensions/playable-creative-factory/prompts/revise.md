# Giai đoạn: SỬA CREATIVE THEO YÊU CẦU CỦA NGƯỜI DUYỆT

Người dùng đã xem các creative dưới đây trên Creative Board và muốn **sửa chính creative đó** (không tạo creative mới).
Mỗi creative có yêu cầu riêng. **Giữ nguyên id và tên file**, chỉ đổi những gì yêu cầu nói, phần còn lại giữ như cũ.

- Phạm vi: {{SCOPE_RULES}}

{{REVISE_LIST}}

## Việc phải làm

1. Đọc `creatives/contract.json` và JSON của từng creative cần sửa (bản sao lưu trước khi sửa nằm ở đường dẫn ghi kèm, đừng sửa bản sao lưu). Chỉ đọc code gameplay khi cần hiểu ý nghĩa một trường.
2. Với từng creative: tách yêu cầu thành thay đổi cụ thể (level, params, skin, palette, text, feature) rồi sửa `creatives/levels/<id>.json`.
   - Yêu cầu có mục "Góp ý của người duyệt chưa xử lý" thì làm từng dòng một. Hai góp ý trái nhau: theo dòng mới hơn, nói rõ trong `summary`.
   - Chỉ sửa đúng file của các id trong danh sách. Không đụng creative khác.
   - Yêu cầu mơ hồ: chọn cách hiểu sát lời người dùng nhất. Yêu cầu không làm được bằng dữ liệu (scope data): làm phần làm được, ghi phần thiếu vào `notes` và báo cáo, mục "Cần scope logic".
   - Cập nhật `name` nếu ý chính của creative đổi; cập nhật `notes` (1–3 câu: đã sửa gì theo yêu cầu).
3. Kiểm từng creative: `node .pcf/tools/pcf.js validate <id>` sạch lỗi; `node .pcf/tools/pcf.js shot <id>` rồi **xem ảnh**: yêu cầu đã thể hiện đúng chưa. Level đổi bố cục: playtest đường thắng.
4. Ghi báo cáo ngắn `{{JOBDIR}}/revise-report.md`: mỗi id một mục (yêu cầu, đã đổi gì, kiểm bằng gì, phần chưa làm được).
5. **Kết quả cuối** (trả về theo schema JSON, mỗi id một mục, viết tiếng Việt, ngắn gọn cho người duyệt đọc trên board):
   - `outcome`: `done` = làm đủ yêu cầu; `partial` = làm được một phần; `none` = không đổi được gì thấy được trong game (chỉ sửa `notes` cũng là `none`: tool sẽ tự trả bản cũ).
   - `summary`: 1–3 câu đã đổi gì (hoặc vì sao không đổi được). Người duyệt đọc câu này trong lịch sử góp ý: có góp ý thì trả lời đủ từng góp ý.
   - `need_logic`: `true` nếu phần còn thiếu cần sửa code (scope logic). `missing`: phần chưa làm được và cách làm khi có scope logic.

In `PCF_PROGRESS` sau mỗi creative đã sửa xong (đã validate + xem ảnh).
