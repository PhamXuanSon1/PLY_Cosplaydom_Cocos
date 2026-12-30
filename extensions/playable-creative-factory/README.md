# Playable Creative Factory

Extension Cocos Creator 3.8 (menu **Tools → Playable Creative Factory** và **Tools → Creative Board**). Làm việc trên **một project game đã có gameplay** (thường do Playable Factory export, hoặc bất kỳ project nào dựng trên base này). Bạn viết yêu cầu bằng lời (kèm video / APK / project Unity / playable HTML hoặc zip làm tham khảo nếu muốn), chọn model và effort; AI tạo hàng loạt **creative**: level mới, đổi vật thể, đổi màu / theme, chỉnh số liệu, hoặc kết hợp cơ chế của thể loại khác. Creative Board hiện tất cả creative với thumbnail để bạn **Duyệt / Loại**.

**Một scene, creative là JSON.** Mọi creative chạy trên cùng scene và cùng code. Khác nhau chỉ ở file `creatives/levels/<id>.json`: level, tham số, skin (vật thể A → B), bảng màu, chữ, cờ tính năng. Không setup tay trên scene cho từng level.

## Cần có

| | Bắt buộc | Ghi chú |
|---|---|---|
| Claude Code CLI (`claude`) đã đăng nhập | có | chạy `claude` một lần trong terminal để đăng nhập |
| git | có | tool commit thay đổi của AI (khi repo sạch lúc bắt đầu job) |
| Node ≥ 22 + Edge hoặc Chrome | có | chụp thumbnail, AI chơi thử |
| ffmpeg | khi có video | `winget install Gyan.FFmpeg` |
| Python ≥ 3.11 | khi có APK / Unity | `tools/unity-port` của project |

Mục **Môi trường** cuối panel báo cái nào có / thiếu. Extension tự đủ, chép thư mục `extensions/playable-creative-factory` sang project khác là dùng được (project dựng trên base này).

## Dùng

1. Mở project game trong Cocos (hoặc chọn thư mục project khác ở ô **Project game**).
2. **Yêu cầu**: viết điều bạn muốn, hoặc bấm chip gợi ý (Level mới khó dần, Đổi vật thể A → B, Đổi màu / theme, Theo video / HTML, Kết hợp 2 thể loại, Level tự định nghĩa, Sửa logic nhỏ) rồi sửa lại. Chọn **Số creative**, **Dựa trên** (mặc định baseline) và **Phạm vi**:
   - **Chỉ dữ liệu JSON** (mặc định): AI không được sửa file `.ts` (tool chặn). Nhanh, an toàn, luật cốt lõi giữ nguyên.
   - **Cho phép mở rộng logic**: AI được thêm code, nhưng mọi luật mới nằm sau **cờ feature** trong JSON, mặc định tắt. Creative cũ chạy y như trước (người duyệt AI kiểm hồi quy bằng ảnh chụp lại).
   - **Ảnh / video đính kèm yêu cầu** (tuỳ chọn, tối đa 20): minh hoạ điều bạn muốn (bố cục level, màu, vật thể, đoạn gameplay cần giống). Thêm bằng nút **📎 Thêm ảnh / video** (chọn nhiều), kéo thả vào ô yêu cầu, hoặc **Ctrl+V** (ảnh chụp màn hình được lưu vào `.pcf/inbox/`, file copy từ Explorer được đính kèm theo đường dẫn). Mỗi file có số `#1`, `#2`… (bấm số để chèn vào yêu cầu, vd. "bố cục như #1, màu như #2") và ô ghi chú riêng. Job chép ảnh và tách frame + contact sheet của video (cần ffmpeg) vào `.pcf/jobs/<job>/attachments/`; AI tạo creative xem hết trước khi lên kế hoạch, ghi đã theo đính kèm nào vào `notes`; AI duyệt so ảnh chụp creative với đính kèm. Chỉ có đính kèm, không viết chữ cũng được. CLI: `--attach "<file>"` hoặc `--attach "<file>|<ghi chú>"` (lặp lại được).
3. **Đầu vào tham khảo** (tuỳ chọn): video, playable HTML / zip, APK, project Unity, **thư mục asset cấp sẵn** (ảnh, âm thanh, font, model… cho creative mới: tool lập mục lục `.pcf/jobs/<job>/assets/index.md`, AI lấy asset mới từ đây trước rồi mới tự làm, chỉ copy phần dùng vào `assets/` + `CreativeAssets.prefab`; thư mục gốc chỉ đọc, phải nằm ngoài project game; CLI `--assets "<thư mục>"`). **Đánh giá đầu vào** cho biết nguồn nào hữu ích cho phần nào.
4. **AI**: model (Opus 5.5, Fable 5.2, Sonnet 5.5, Haiku 5.5, hoặc tự nhập), effort (`low` → `max`), số vòng duyệt.
5. Bấm **Tạo N creative**. Đóng panel thì job vẫn chạy. Đang chạy có thể **Gửi bổ sung** cho AI. **Dừng** rồi **Chạy tiếp job** là làm tiếp giai đoạn dở.
6. Xong: mở **Creative Board** để duyệt.

### Lần đầu với một game: data hoá

Game chưa có `creatives/contract.json` thì job đầu tiên tự thêm bước **data hoá**: AI gắn `CreativeLoader` vào scene (`pcf.js attach-loader`), nối gameplay vào runtime (`creative.level()`, `applyParams`, skin slot, palette), viết **hợp đồng** `creatives/contract.json` (những gì creative được đổi + luật cốt lõi) và creative gốc `c0000` tái hiện đúng game hiện tại. Đặt **Số creative = 0** để chỉ data hoá. Tích **Data hoá lại** để AI viết lại hợp đồng.

## Nhân vật mới (dựng ver cosplay trong scene)

Menu **Tools → Creative Factory: Nhân vật mới**, hoặc nút **＋ Nhân vật mới** trong panel Creative Factory. Dùng cho project PLY Cosplaydom: mỗi nhân vật là một ver dựng trong scene, không phải creative JSON.

1. **Nhập**: gõ tên nhân vật. Tool tự tìm thư mục asset, level và script trong ripper, số ver, nhánh git. Dán, thả hoặc chọn **1 ảnh brief**: AI đọc ảnh rồi điền kịch bản từng màn. Ô Video nhận file hoặc link YouTube, ghi kèm đoạn cần xem được, vd `https://youtu.be/abc (0:30 - 3:10)`.
2. **Tạo plan**: AI xem video, asset, ripper rồi viết `docs/PLAN_<ver>.md`, hiện ngay trong panel. Phiên này chỉ ghi được đúng file plan. Ghi góp ý hoặc trả lời câu hỏi rồi bấm **Sửa plan theo góp ý**, bao nhiêu lần cũng được.
3. **Duyệt & dựng**: sao lưu scene vào `.pcf/characters/<nhánh>/backup/`, tạo nhánh nếu ver chưa có, rồi AI dựng từng màn và chơi thử. Không commit, không push.
4. **Sửa**: ghi lỗi, mỗi dòng một lỗi, bấm **Sửa các lỗi này**.

- Đóng panel thì job vẫn chạy; đóng Cocos thì dừng. Mỗi lúc chỉ một job AI, dùng chung với Creative Factory. Dừng khi hạn mức gói tới 90%.
- Link YouTube: tool mở trang trong cửa sổ ẩn, chờ hết quảng cáo, tua từng giây và chụp màn hình. Không tải video. Video riêng tư hoặc chặn theo tuổi thì dùng file .mp4.
- AI điều khiển scene qua MCP của Cocos (`cocos-ply-cosplaydom` trong `.mcp.json`), nên Cocos phải đang mở project.
- Hồ sơ từng ver ở `.pcf/characters/<nhánh>/`: hình từ video, log, bản sao lưu scene. Máy khác để asset chỗ khác thì đổi ở **Đường dẫn trên máy này** cuối form.
- Code: `character/` (dò file, prompt, video, job) và `panel/character/`. Test không gọi AI: `node character/test.js`.

### Chơi thử nhanh một món

```
node extensions/playable-creative-factory/character/autotest.js --url http://localhost:7456 --out <thư mục> --map 2 --item Eyeliner
```

Máy tự chơi (cùng bộ với nút 🤖 Tự chơi) ở tốc độ x3, các món trước coi như đã xong, ghép ảnh lúc đang làm / lúc xong vào `<out>/sheet.png`. Bỏ `--item` để chơi trọn màn, bỏ cả `--map` để chơi tới lúc ra store, thêm `--landscape` để thử màn ngang. AI dùng lệnh này khi dựng và sửa.

## Creative Board

- Lưới thumbnail (ảnh chụp game thật với từng creative), cỡ ảnh S / M / L, **phân trang** 12 / 24 / 48 / 96 mỗi trang.
- Tab trạng thái có đếm số: Tất cả, Chờ duyệt, Đã duyệt, Xong, Bị loại, Ý kiến khác nhau (còn người loại, hoặc có ý kiến gửi sau khi dev quyết), Lỗi, Cần sửa (chỉ hiện khi còn góp ý chưa xử lý), Đã ẩn (chỉ hiện khi có creative đã xoá khỏi board). Tìm theo id / tên / tag, lọc theo job, sắp theo mới nhất / cũ nhất / điểm AI / tên.
- Mỗi thẻ: trạng thái, điểm của người duyệt AI, nhãn "Gốc" / "Đang dùng", nút **Duyệt** (bản đã duyệt thì thành **↺ Bỏ duyệt**: về Chờ duyệt), **Loại**, **▶ Chơi thử**, **🗑 Xoá**.
- Chọn nhiều (ô vuông góc dưới ảnh, hoặc Ctrl/Shift + click): Duyệt / Loại / Về chờ duyệt / Sửa theo góp ý / Đã sửa, duyệt lại / Chụp lại / Xoá hàng loạt.
- Bấm ảnh để mở **chi tiết**: ảnh lớn, đánh giá AI (khớp yêu cầu, giữ luật, chơi được, issue), lỗi kiểm JSON, thay đổi so với gốc (tham số, skin, feature, màu), ghi chú của AI, yêu cầu của job, JSON đầy đủ, lịch sử góp ý, ô góp ý của dev. Phím tắt: **A** duyệt / bỏ duyệt (bỏ duyệt thì ở lại creative đó), **R** loại, **Delete** xoá, **← / →** creative trước / sau (duyệt xong tự sang cái kế tiếp), **Esc** đóng.
- **Áp dụng vào scene**: chép creative vào `assets/9.Levels/creatives/active.json`; scene không đổi. Sau đó Build như thường (docs/03) để xuất playable của creative đó. Xuất nhiều creative cùng lúc thì dùng **Build hàng loạt** (dưới).
- **🗑 Xoá** (thẻ, khung chi tiết, thanh chọn nhiều) hỏi hai cách:
  - **Chỉ xoá khỏi board**: đánh dấu `hidden` trong `board.json`, JSON + thumbnail giữ nguyên trong `creatives/`. Creative ẩn không hiện ở các tab khác, không vào Build hàng loạt, không được chụp lại khi bấm Chụp tất cả. Xem và **↺ Hiện lại** ở tab **Đã ẩn**.
  - **Xoá hoàn toàn** (hỏi xác nhận lần hai): xoá hẳn `creatives/levels/<id>.json` và thumbnail, không qua `_trash`, không hoàn tác. `board.json` giữ dòng `{ deleted }` để id không bị cấp lại. Creative gốc (baseline của hợp đồng) không xoá hoàn toàn được; `active.json` đang áp dụng không bị đụng tới.
- **Góp ý và duyệt lại**: cả game chung một board, mỗi creative có lượt duyệt riêng. Lượt mới bắt đầu khi creative được sửa.
  - **Lịch sử góp ý** (khung chi tiết, và trên Board web): ai duyệt / loại / góp ý, lúc nào, cho bản nào, đã sửa gì. Chỉ ghi thêm, không ghi đè, không giới hạn số dòng (`human` trong `board.json`; `note` là góp ý mới nhất).
  - Tab **Cần sửa** gom creative còn góp ý chưa xử lý (nhãn 💬 trên thẻ). Để trống ô sửa rồi bấm **✎ Sửa theo góp ý** thì AI nhận mọi góp ý chưa xử lý của creative đó; có viết yêu cầu thì AI nhận cả hai.
  - AI sửa xong (đủ hoặc một phần) thì góp ý được đóng và creative về Chờ duyệt, nhãn "Đã sửa, duyệt lại". AI không sửa được, creative lỗi sau khi sửa, hoặc **↶ Hoàn tác** thì góp ý vẫn mở. Góp ý gửi tới trong lúc AI đang sửa cũng vẫn mở.
  - Góp ý gửi bằng **💬 Gửi feedback** (kèm ảnh được) cũng nằm trong tab Cần sửa và được đưa cho AI. Loại này chỉ đóng khi bấm **✓ Sửa xong** hoặc **✓ Đã sửa, duyệt lại**, Duyệt không tự đóng.
  - Sửa tay (code, asset): bấm **✓ Đã sửa, duyệt lại**, kèm lời nhắn cho người duyệt nếu cần.
  - Người duyệt bấm Duyệt thì góp ý trước đó của chính họ được đóng; dev bấm Duyệt thì đóng mọi góp ý.
- **Nhiều người duyệt**: mọi người góp ý, dev quyết cuối cùng.
  - Tính lần chọn cuối của từng người (tên không phân biệt hoa thường, khoảng trắng). Có người duyệt và không ai loại thì Đã duyệt, một người cũng đủ. Chỉ viết góp ý thì không tính là một lựa chọn.
  - Còn một người loại thì chưa build được: cùng có người duyệt là **Ý kiến khác nhau** (`mixed`, có tab riêng), không ai duyệt là Bị loại. Bấm Loại mà chưa ghi lý do thì web nhắc, không bắt buộc.
  - Sửa xong thì về Chờ duyệt và mọi người đã chọn đều xem lại (nhãn "Đã sửa, chờ 3 người xem lại"). Tất cả bấm Duyệt thì thành Đã duyệt; ai quên thì dev bấm Duyệt để build luôn.
  - **Dev bấm Duyệt / Loại trên Creative Board là quyết định cao nhất**, vượt mọi ý kiến, kể cả khi có người chưa xem lại. Ý kiến trái gửi sau vẫn được ghi, không lật kết quả: thẻ hiện "Có ý kiến mới" và nằm trong tab Ý kiến khác nhau tới khi dev bấm **Giữ** hoặc đổi. Creative được sửa sau đó thì vòng duyệt mở lại.
  - Dev đưa về Chờ duyệt (Bỏ duyệt) thì hỏi lại mọi người từ đầu. Ý kiến cũ còn trong lịch sử.
- **Tạo biến thể**: mở Creative Factory với "Dựa trên" = creative đang xem.
- **✎ Sửa bằng prompt** (khung chi tiết): viết điều cần sửa cho **đúng creative đang xem** (ví dụ "tay hướng dẫn hiện từ đầu, thêm 2 squishy") rồi bấm **✎ Sửa** (hoặc Ctrl+Enter). AI sửa đè `creatives/levels/<id>.json`, **giữ nguyên id**, rồi tool kiểm JSON + chụp lại; creative về **Chờ duyệt** (điểm AI cũ bị bỏ vì là của bản trước).
  - Sửa nhiều cái: mở từng creative, gõ yêu cầu, bấm Sửa. Các yêu cầu xếp **hàng đợi** (thẻ có nhãn "✎ Chờ sửa" / "✎ Đang sửa"); khi rảnh, mọi yêu cầu đang chờ được gom vào **một job sửa** (một phiên AI). Có job khác đang chạy (tạo creative, chụp, build hàng loạt) thì đợi nó xong. Bấm Sửa lại trên creative đang chờ thì thay yêu cầu; đang sửa thì yêu cầu mới chạy ngay sau.
  - AI báo kết quả từng creative: **Đã sửa**, **Sửa một phần** hoặc **Không sửa được** (chỉ đổi `notes` cũng tính là không sửa được: tool tự trả bản cũ, giữ trạng thái duyệt và điểm). Lý do và phần còn thiếu hiện ngay dưới ô sửa. Yêu cầu cần đổi code (ví dụ cỡ khung, icon cố định trong script) thì có nút **Chạy lại với "Cho sửa logic"**.
  - Mặc định chỉ sửa JSON; tích **Cho sửa logic** để AI được sửa script gameplay (sau cờ feature). Model / effort mặc định lấy theo job gần nhất, đổi được ngay cạnh nút.
  - Trước khi sửa, tool sao lưu JSON + thumbnail + trạng thái duyệt vào `.pcf/jobs/<job>/revise/`. **↶ Hoàn tác** trả về bản trước lần sửa gần nhất (bấm nhiều lần để lùi tiếp, giữ 10 lần). Mục "Lịch sử sửa bằng prompt" liệt kê các yêu cầu đã gửi.
  - Quy trình gợi ý: sửa từng cái cho đạt → **Duyệt** → **📦 Build hàng loạt** một lần.
- **Hiện trên web** (công tắc trên từng thẻ và trong khung chi tiết): **mặc định là tắt**, bật ver nào thì người khác mới thấy ver đó; đang tắt thì creative không có mặt trên Board web, và server từ chối cả khi gõ thẳng địa chỉ ảnh / trang chơi của nó. Làm cho nhiều cái: chọn các thẻ rồi bấm **🌐 Hiện trên web** / **⊘ Ẩn khỏi web**, hoặc **Hiện tất cả** / **Ẩn tất cả** ở dòng "Board web đang hiện N/M". Lưu ở `board.json` (`webShown`); creative chưa đặt (kể cả creative mới) là không hiện. Máy dev vẫn chơi thử được mọi creative từ panel. Không ảnh hưởng Build hàng loạt.
- **▦ QR**: link riêng của từng creative, xem mục "Link riêng (QR)" bên dưới.
- **Chụp ảnh thiếu / Chụp lại tất cả**, **Dọn bản bị loại** (chuyển JSON + ảnh vào `creatives/_trash/<giờ>/`, khôi phục được).

Thumbnail chụp bằng Edge/Chrome headless: editor đang mở project thì dùng server preview của editor (không cần build); không thì build web-mobile bằng Cocos CLI. Tool tiêm JSON creative vào trang (`window.__PCF_CREATIVE__`), nên một bản chạy dùng cho mọi creative.

### Creative Board bản web (người duyệt trong mạng LAN)

Server `web/server.js` chạy trên máy dev; người cùng mạng mở link để xem, chơi thử và duyệt, không cần Cocos.

- **Tự bật** khi editor mở project có `creatives/` (cổng 7710, bận thì 7711…). Menu **Tools → Creative Board (Web)** hoặc nút **🌐 Board web** trên Creative Board: mở trình duyệt và hiện link LAN (`http://<IP máy dev>:7710/`) để gửi người duyệt. Lần đầu Windows hỏi tường lửa: **Cho phép** (mạng Private). Ngoài editor: `node cli.js --project <game> --web` hoặc `node web/server.js --project <game>`.
- **Chơi thử** chạy `build/web-mobile` với JSON của creative chèn vào `index.html` (cùng cách Build hàng loạt), bằng **ply-preview nhúng ngay trong trang** (extension `ply-preview` nằm cạnh): đủ thiết bị, xoay ngang, tắt tiếng, chụp hình, nhật ký, kiểm tra CTA / game_end, QR mở thẳng creative đó trên điện thoại (`/?play=<id>`). Cột trái là phần duyệt và góp ý; ← → sang creative khác (giữ thiết bị đang chọn). Trên điện thoại thì chơi thẳng toàn màn hình, nút ☰ có Duyệt / Loại / Góp ý. Creative chạy theo scene hoặc có file build riêng cũng chơi trong khung này. Thiếu `ply-preview` thì dùng khung điện thoại đơn giản. Dung lượng và store link không chấm ở đây (bản chưa đóng gói): kiểm file đã build bằng Ply Preview. Bản build cũ hơn `assets/` thì board hiện cảnh báo "Bản chơi thử cũ hơn code": dev Build lại Web Mobile (Build panel) là board tự dùng bản mới.
- **Duyệt**: người duyệt nhập tên, chọn ✓ Duyệt / ✕ Loại hoặc chỉ viết góp ý trên từng creative, rồi bấm **Gửi cho dev**: thêm vào lịch sử trong `board.json`, lượt gửi lưu ở `creatives/reviews/<giờ>_<tên>.json`. Thẻ và màn chơi hiện ai đã chọn gì (✓ An, Bình · ✕ Chi). Quy tắc khi lệch ý: xem "Nhiều người duyệt" ở trên.
- **Nút Duyệt / Loại** ngoài bảng và trong màn chơi luôn giống nhau, kể cả khi mở board ở hai tab: sáng theo nháp chưa gửi ("Bạn chọn: duyệt · chưa gửi"), không có nháp thì theo ý kiến đã gửi ("Bạn đã duyệt", tính theo tên đang nhập). Đang chơi thì ý kiến của người khác tự cập nhật khoảng 20 giây một lần, game không nạp lại.
- **Nháp** (lựa chọn và góp ý chưa gửi) lưu trên trình duyệt của người duyệt theo từng phím gõ, đóng màn chơi hay tải lại trang không mất. Giữ **8 tiếng** kể từ lần sửa cuối của từng nháp. Trang đang mở thì tự xoá đúng lúc hết hạn; trang đã đóng thì xoá ngay khi mở lại, trước khi hiện ra. Creative được sửa trong lúc đó: lựa chọn Duyệt / Loại bị bỏ, góp ý giữ lại; server từ chối kết quả của bản cũ.
- **Báo dev**: thông báo Windows (bấm để mở board), dòng log trong Console, Creative Board trong editor tự làm mới.
- **Khu Dev** (chỉ hiện khi mở bằng `localhost` trên máy dev): link LAN để chép, **Góp ý cần sửa** (nút ✓ Đã sửa, duyệt lại), danh sách các lượt gửi duyệt kèm ghi chú. Máy khác không gọi được các API này. Web không có build: build ở Creative Board trong editor.
- **Tích chọn nhiều**: ô tích ở góc mỗi thẻ (giữ Shift để tích cả dãy, có "Tích hết"), rồi Duyệt, Loại, thêm góp ý chung, hoặc **Chơi lần lượt** các bản đang tích. Vẫn là nháp cho tới khi bấm **Gửi cho dev**. Đổi bộ lọc thì bản không còn hiện sẽ bị bỏ tích.
- **Chuyển bản khi đang chơi**: ← Trước, Sau → và nút **☰ n/N** ở giữa mở danh sách có ảnh + ô tìm để nhảy thẳng tới một creative (điện thoại toàn màn hình: ☰ → Danh sách). Đang Chơi lần lượt thì danh sách chỉ gồm các bản đã tích.
- **Địa chỉ trang ghi bản đang chơi** (`/?play=<id>`): F5 mở lại đúng bản, chép link gửi được; ✕, Esc hoặc Back về bảng chọn. F5 giữ tab, ô tìm, bản đang tích và chỗ cuộn (theo từng tab trình duyệt).

### Ver chạy theo scene (không cần build)

Ver đang làm thì chạy **thẳng theo scene**: sửa scene, lưu, mở lại là thấy bản mới. Bấm **＋ Thêm ver từ scene** trong panel Board (mỗi nhánh git một ver). Trong JSON của creative:

```json
"scene": "db://assets/6.Scenes/PlayScene.scene",
"branch": "Cosplaydom_ver45_poppy",
"build": "creatives/builds/....html"
```

- Trang chơi lấy từ preview của Cocos editor qua server của board, nên máy dev phải đang mở project. Người xem trên web và link QR cũng xem đúng scene đó.
- Các ver dùng chung một file scene, mỗi ver một nhánh. Project đang ở nhánh khác thì thẻ hiện **Khác nhánh** và chạy file `build` nếu có khai; không có thì báo cần mở đúng nhánh.
- Ver cũ không còn asset thì chỉ khai `build`, chạy file HTML đã build như trước.
- Luôn chơi từ map 1, bỏ qua "Test Start Map" đang để trong scene.

### Bản HasIntro / NoIntro từ cùng một scene

Hai file `creatives/levels/<id>.json` trỏ cùng `scene`, khác nhau ở `"intro": true` / `false`. Board thêm `?intro=1` / `?intro=0` vào trang chơi, `GameManager` dùng giá trị đó thay cho ô **Has Map Intro** (chỉ ở preview). **📦 Build hàng loạt** tự xuất đúng từng bản; chỉ khi build tay ở Build panel mới phải đặt ô **Has Map Intro** trong scene.

### Bản ra store sớm (1stClickMap2) từ cùng một scene

Thêm `"storeFromMap": 2` vào `creatives/levels/<id>.json`: chơi xong map 1, sang map 2 thì chạm đâu cũng ra store. Board thêm `?store=2` vào trang chơi (chỉ ở preview). **📦 Build hàng loạt** tự áp dụng; chỉ khi build tay mới phải đặt ô **Store From Map** của `GameManager` = 2, xong trả về 0.

### Độ nét khi xem trên máy tính

Màn hình máy tính thường chỉ có 1 điểm ảnh cho mỗi px, nên khung điện thoại 390 px dễ răng cưa và mờ. Trang chơi thử (board, link riêng, cửa sổ ▶) cho game vẽ ở độ nét 2x như điện thoại rồi thu lại (`HIDPI` trong `web/server.js`). Chỉ áp dụng khi xem bằng máy tính, không đụng tới file build.

### Gửi feedback

Trên Board web, ngoài **Duyệt** và **Loại**, người xem viết góp ý rồi bấm **💬 Gửi feedback**: gửi ngay cho dev, không đổi trạng thái duyệt, gửi bao nhiêu lần cũng được. Nút 💬 trên thẻ mở thẳng ô góp ý và hiện số góp ý chưa sửa. Máy dev hiện popup ở góc phải dưới màn hình (tên, nội dung, ảnh; `core/popup.js`), ở đó tới khi bấm **Xem trong Creative Board** hoặc ✕; Cocos Creator phải đang mở project. Trong panel Board, thẻ có nhãn 💬 và khung chi tiết liệt kê từng góp ý. Lưu ở `creatives/board.json` (`feedback`).

Kèm được tối đa 3 ảnh mỗi góp ý: **📷 Chụp màn game** lấy đúng hình đang hiện rồi khoanh đỏ chỗ sai, **🖼 Thêm ảnh** chọn ảnh có sẵn, hoặc dán bằng Ctrl+V. Ảnh lưu ở `creatives/feedback/<id>/`, người mở được Board web và panel Cocos xem được. Nút **⏸ Tạm dừng** dừng cả hình, tiếng và Tự chơi để xem kỹ. Trên trang link riêng mở bằng máy tính, nút feedback ở góc trái dưới. Code: `web/playkit.js` (chạy trong trang game), `web/playtools.js` (giao diện, dùng chung cho board và link riêng).

Dev sửa xong thì bấm **✓ Sửa xong** ở góp ý đó (panel Board trong Cocos, hoặc Board web mở bằng `localhost`); người xem board thấy **✓ Đã sửa** kèm giờ, bấm nhầm thì **↺ Mở lại**. Số trên nhãn 💬 là số góp ý chưa sửa. **Góp ý không bao giờ bị xoá**: không có nút xoá, không giới hạn số lượng, xoá creative thì góp ý vẫn còn trong `board.json`. Đừng thêm nút xoá.

Ghi chú gửi kèm Duyệt / Loại vẫn như cũ. Trang link riêng (QR) cũng có 💬 Gửi feedback, chỉ gửi được cho đúng creative của link đó; người nhận link không thấy góp ý của người khác.

### Tự chơi (chỉ máy dev)

Cửa sổ chơi thử (▶ trong panel Board) và khung chơi trên Board web mở bằng `http://localhost:7710/` có thanh nút ở cạnh dưới:

- **🤖 Tự chơi** / **⏸ Dừng tự chơi** (phím `A`): máy tự kéo, tô, cắt… theo thứ tự gợi ý của game. Dừng lúc nào cũng được, chơi tay tiếp được; bấm **▶ Chơi tiếp** thì máy làm tiếp từ chỗ đang dở.
- **Tốc độ** x0.5 – x3 (nhanh cả game), và số món đã xong / tổng số món.
- Tới bước ra store thì dừng, không mở store. Báo **Kẹt ở map…** nghĩa là tới đó không còn món nào làm được: chỗ cần xem lại của ver đó. Bấm **Chơi lại từ đầu** để tải lại rồi tự chơi.
- Nút **🤖** trên thẻ (hoặc trong khung chi tiết) mở cửa sổ và tự chơi luôn.

- Người khác không dùng được: thanh chỉ hiện khi mở bằng `localhost` trên chính máy dev, và server từ chối đưa `/autoplay.js` cho mọi máy khác (kể cả qua tunnel). Mở bằng IP LAN trên máy dev cũng tính là máy khác. Riêng trang link (QR): dev tích **Cho người nhận link dùng nút 🤖 Tự chơi** trong hộp QR (panel Cocos, hoặc board mở bằng `localhost`) thì link của creative đó có nút Tự chơi; mặc định tắt, bật từng creative.
- Dùng cho các ver có `DrawItemManager` / `DrawInputManager` / `HandHintManager` (`web/autoplay.js`); game kiểu khác sẽ báo không hỗ trợ.

### Link riêng (QR) cho từng creative

Mở link trên máy tính thì game nằm trong khung điện thoại, có chọn thiết bị, xoay, chơi lại, toàn màn hình như Board web. Mở trên điện thoại thì game phủ kín màn hình, các nút thu trong **⋯** ở mép phải (`web/share.html`).

Gửi cho người khác xem **đúng một creative**: bấm **▦ QR** trên thẻ (hoặc trong khung chi tiết, hoặc trong trình chơi thử của Board web) → quét QR hoặc **Chép link** (`http://<IP máy dev>:7710/s/<mã ngẫu nhiên>`).

- Trang mở ra chỉ có creative đó, phủ kín màn hình, có nút chơi lại. Không có đường sang creative khác. Creative đang tắt "Hiện trên web" thì link vẫn chạy.
- **Tạo lại link**: link cũ hết chạy ngay, có link mới. **Tắt link**: không ai mở được nữa tới khi tạo link mới. Người mở link cũ thấy trang "Link này không còn dùng được".
- Điện thoại phải **cùng mạng Wi-Fi / LAN** với máy dev, và máy dev đang mở project. Máy có nhiều địa chỉ mạng thì chọn địa chỉ ở ô trên link. IP hoặc cổng của máy dev đổi thì mở lại hộp QR và gửi lại link (mã giữ nguyên).
- Lưu ở `.pcf/share.json` trên máy dev, không vào git; khởi động lại editor link vẫn còn, xoá `.pcf/` thì mất hết link.
- Board web (`http://<IP>:7710/`) không có mật khẩu: người cùng mạng biết địa chỉ đó vẫn xem được các creative đang hiện. Bản nào không muốn họ thấy thì tắt "Hiện trên web".
- QR tạo ngay trên máy (`core/qr.js`), không gọi dịch vụ ngoài.

### Tab Xong

**☑ Xong** (trên thẻ đã duyệt, thanh chọn nhiều, hoặc phím D trong khung chi tiết): ver đã build / giao xong. Ver ở tab này không bị Build hàng loạt nữa và người xem web không duyệt / loại lại được (vẫn gửi góp ý được). **↺ Mở lại** đưa về Đã duyệt.

### Build hàng loạt theo scene

Tích sẵn các bản đã duyệt mà chưa build, hoặc đã sửa JSON / file scene sau lần build. Tool không nhận ra khi chỉ sửa script, prefab hay ảnh: tự tích bản muốn build lại. Chế độ này không chia thư mục theo đợt.

Dùng khi creative khai `scene` hoặc project chưa data hoá (không có CreativeLoader); hộp thoại tự chọn chế độ này. Tool chép project sang thư mục tạm rồi build Cocos bằng CLI theo cấu hình Build panel (mạng, store link, nén), **mỗi scene một lần**, sau đó xuất ra mọi ver của scene đó: `intro` và `storeFromMap` được chèn vào HTML, `GameManager.onLoad` đọc `window.__PCF_CREATIVE__`. Phải lưu scene trước khi build (tool đọc file trên ổ đĩa). Ver khác nhánh hoặc chỉ có file build sẵn thì bỏ qua. Mẫu tên mặc định `{kenh}_{nhan}`. Build lỗi thì kết quả lần trước vẫn còn.

Kết quả: **mỗi creative một thư mục, đủ các mạng bên trong**. Nút **📦 Build** trên thẻ build riêng một creative.

```
build/creatives/<Name>/
  Cosplaydom_ver45_poppy_1stClickMap2_NoIntro/
    AppLovin_….html  Facebook_….zip  Google_….zip  … (chỉ có file của các mạng)
```

Build lại chỉ thay file của creative và mạng đang chọn, thư mục khác giữ nguyên. Tên thư mục = Tên khi build (trống thì là id). Ghi chú của tool (thư mục thuộc creative nào, dung lượng, giờ build từng mạng) nằm ở `.pcf/builds.json`, không vào git.

### Build hàng loạt

Cocos chỉ build được một playable mỗi lần. Build hàng loạt **build một lần** rồi nhân bản ra mọi creative: tool chèn `<script id="pcf-creative">window.__PCF_CREATIVE__={…}</script>` ngay sau `<head>` của từng file HTML (với file zip thì chèn vào các `.html` bên trong zip, các file khác giữ nguyên). CreativeLoader (runtime v2) đọc biến này ở mọi bản, kể cả release. 50 creative × 9 mạng mất vài giây.

1. **Build panel → Web Mobile** như thường: Name, store link iOS / Android, chọn các mạng (chip), MD5 Cache tắt → **Build** (một lần, creative nào đang ở `active.json` cũng được).
2. Creative Board trong editor → **📦 Build**. Mục 1 của hộp thoại là danh sách creative có **ô tích**: tích sẵn các bản **đã duyệt mà chưa build, hoặc đã sửa sau lần build**. Chọn nhanh: Chưa build, từng đợt, Tất cả, Bỏ tích hết; giữ Shift để tích cả dãy. Hoặc tích thẳng trên board (giữ Shift để tích cả dãy, kể cả qua trang khác; **Chọn hết** lấy mọi bản khớp bộ lọc) rồi bấm **📦 Build N bản đã chọn** thì tích đúng các bản đó.
   - **Đợt** (V1, V2…): mỗi đợt ra một thư mục riêng; creative chưa có đợt được xếp vào đợt vừa build. Xếp tay: chọn thẻ → ô Đợt → **Xếp đợt**. Board lọc được theo đợt và tình trạng build.
   - **Sổ build** `creatives/builds.json` (vào git): creative nào đã build, lúc nào, đợt nào, mạng nào, theo nội dung JSON lúc đó. Creative sửa sau đó tự chuyển thành "Sửa sau build". Đủ mọi mạng đã chọn trong lần build mới được ghi.
   - Bản đã giao từ trước khi có sổ: tích rồi bấm **Đánh dấu đã build** (không tạo file).
3. **Đặt tên**: mục 1 của hộp thoại có cột **Tên khi build** cho từng creative (ví dụ `V3_FreeShop`; cũng sửa được ở ô cạnh ghi chú trong khung chi tiết, lưu trong `board.json`). Mục 4 có **Mẫu tên file**, mặc định `{kenh}_{ten}_{nhan}`: `{kenh}` mạng, `{ten}` Name ở Build panel, `{nhan}` Tên khi build (trống thì là id), `{id}`, `{game}`. Ví dụ `AppLovin_MysteryScoop_V3_FreeShop.html`. Dấu tiếng Việt và ký tự lạ bị bỏ; hai creative trùng tên thì tự thêm `_<id>`. Cột Tên file xem trước kết quả.
4. Hộp thoại hiện bản build gốc (mới nhất trong `build/playable/`, đổi được), các mạng tìm thấy (bỏ tích mạng không cần), kết quả kiểm tra, thư mục kết quả → bấm **Build N creative × K mạng**.

Kết quả, mỗi mạng một thư mục:

```
build/creatives/<Name>/<Đợt>/
  AppLovin/AppLovin_<Name>_c0003.html …
  Facebook/Facebook_<Name>_c0003.zip …
  …
  pcf-batch.json           bản gốc, giờ build, danh sách creative, file + dung lượng từng mạng, file lỗi
```

- Build lại vào một đợt đã có: chỉ thay file của creative đang tích, file khác giữ nguyên; đợt khác không bị đụng tới. Tool từ chối ghi vào thư mục đã có file khác (không có `pcf-batch.json`).
- JSON nhúng vào playable bỏ các khoá chỉ dùng cho tool (`source` có prompt, `notes`, `tags`, `base`, `created`, `thumb`, `$schema`).
- Kiểm tra trước khi build: runtime Creative ≥ v2 (project cũ: nút **⤒ Cập nhật runtime** chép CreativeLoader mới, rồi Build lại một lần), scene có CreativeLoader, bản gốc build sau lần sửa runtime, bundle `build/web-mobile` của lần build đó có code đọc `__PCF_CREATIVE__`, creative không lỗi JSON. Cảnh báo (vẫn build được): `assets/` có file sửa sau lần build, file trong thư mục gốc không cùng một lần build.
- Chơi thử các bản đã xuất: **Tools → Ply Preview**, đổi thư mục tổng sang `build/creatives/<Name>`.
- Mọi creative dùng chung một bản build, nên kho `CreativeAssets.prefab` chứa asset của mọi skin: dung lượng mỗi bản = bản gốc + vài KB JSON.
- **Dung lượng so với giới hạn từng mạng** (cùng bảng của Ply Preview: 5 MB, Facebook HTML 2 MB…): bảng mạng hiện `dung lượng / giới hạn`, vàng khi trên 90%, đỏ ✖ khi vượt. Có mạng vượt thì hộp thoại báo đỏ, kèm ước tính khi build theo nhóm và nút **Chuyển sang build theo nhóm**.

#### Chế độ "Tự build theo nhóm asset" (tối ưu dung lượng)

Chọn ở đầu hộp thoại (nhớ lựa chọn). Tool tự build Cocos, mỗi bản build chỉ mang asset các creative của nó cần:

1. Phân tích từng creative cần asset nào của kho: tên asset xuất hiện trong JSON creative, chuỗi trong script gameplay, và mục của các catalog JSON trong kho (kệ → ảnh kệ, icon món…). JSON catalog luôn giữ.
2. Gom creative thành nhóm (tham lam: ít nhóm nhất mà mỗi nhóm vẫn dưới giới hạn mọi mạng đã chọn). Hộp thoại hiện kế hoạch: nhóm, số asset, ước tính dung lượng (đo theo `build/web-mobile` của lần build gần nhất; chưa có bản build thì ước tính thô).
3. Chép project sang thư mục tạm `%TEMP%/pcf-gbuild-<hash>` (editor đang mở project gốc vẫn được), mỗi nhóm: ghi `CreativeAssets.prefab` chỉ còn asset của nhóm → Cocos CLI build web-mobile với **cấu hình Build panel** (task Web Mobile gần nhất + tuỳ chọn playable-ads-builder: Name, store link, nén) → chèn JSON từng creative như chế độ thường. Mỗi nhóm khoảng 1 phút. Thư mục tạm xoá khi xong; project gốc không đổi gì.

- Cần: đã build Web Mobile bằng tay ít nhất một lần (để có cấu hình), đường dẫn Cocos Creator (`.pcf/config.json`), không có job AI đang chạy.
- `pcf-batch.json` ghi thêm `mode: "groups"`, từng nhóm (id, số asset, ước tính, file thật), creative thuộc nhóm nào, file nào vượt giới hạn.
- Ví dụ Mistery_Scoop: bản gốc 4,48 MB (AppLovin), theo nhóm 2,77 MB; Facebook zip 3,78 → 2,33 MB (kho 198 asset, mỗi creative cần 18). Các creative cần cùng một bộ asset thì chung một nhóm và cùng dung lượng: khác nhau ở dữ liệu / logic, không ở ảnh.
- Code gameplay ghép tên asset động (không qua catalog, không là chuỗi nguyên) thì tool không thấy asset đó: creative thiếu ảnh. **Luôn chơi thử** vài bản mỗi nhóm bằng Ply Preview.

## Pipeline một job

| % | Giai đoạn | Việc |
|---|---|---|
| 0–3 | Chuẩn bị | kiểm project, git, chép tool vào `.pcf/tools`, skill `pcf-*` vào `.claude/skills`, runtime Creative (file còn thiếu), giữ chỗ id |
| 3–8 | Đầu vào tham khảo | mục lục asset cấp sẵn, tách video (frame, contact sheet, audio), playable HTML / zip, nhận dạng APK / Unity, chấm nguồn |
| 8–30 | Data hoá (lần đầu) | AI: CreativeLoader, nối gameplay, `contract.json`, `c0000`, `validate.js` |
| 30–62 | Tạo creative | AI: `plan.md`, asset mới nếu cần (+ kho `CreativeAssets.prefab`), JSON từng creative, validate, tự chụp xem, chơi thử level khó |
| 62–70 | Kiểm + chụp | tool: validate (hợp đồng + `creatives/validate.js`) trong tiến trình riêng, chụp thumbnail |
| 70–92 | Duyệt & sửa | AI độc lập (không được sửa project) chấm từng creative → AI tạo sửa → chụp lại → chấm lại, tối đa N vòng |
| 92–97 | Rút kinh nghiệm | AI sửa bản copy skill, tool kiểm (khối `PCF:FIXED`, độ dài, xung đột) rồi chép về `skills/` (sao lưu `.backup/`) |
| 97–100 | Báo cáo | ghi board (chờ duyệt / lỗi), `report.md`, `history.md`, commit |

Creative do AI tạo vào board ở trạng thái **Chờ duyệt** (kèm điểm AI) hoặc **Lỗi** (JSON sai hợp đồng, game không chạy với creative đó). Trạng thái bạn đã đặt không bị job sau ghi đè.

## File trong project game

```
creatives/
  contract.json            hợp đồng: params, skin slot, feature, palette, asset, luật cốt lõi, baseline
  validate.js              (tuỳ chọn) luật riêng của game cho level (giải được, đủ bộ…)
  levels/<id>.json         creative (schema pcf-creative/1)
  thumbs/<id>.jpg          thumbnail
  board.json               trạng thái duyệt, điểm, nhận xét AI, human (lịch sử góp ý), note (góp ý mới nhất), revisions (lịch sử sửa bằng prompt), hidden (đã xoá khỏi board), deleted (đã xoá hẳn), webShown (hiện trên Board web), feedback (góp ý kèm ảnh)
  builds.json              sổ build: creative nào đã build, lúc nào, mạng nào
  reviews/<giờ>_<tên>.json  từng lượt gửi duyệt từ Board web
  _trash/<giờ>/            bản bị loại đã dọn
assets/7.Scripts/Creative/ runtime: Creative.ts (singleton creative), CreativeLoader.ts, CreativeAssets.ts
assets/9.Levels/creatives/ active.json (creative đang chạy), CreativeAssets.prefab (kho asset gọi bằng tên)
.pcf/                      không vào git (thêm vào .git/info/exclude)
  tools/                   pcf.js, shoot.js, playtest.js, cocos-build.js (cho AI)
  inbox/                   ảnh dán bằng Ctrl+V vào ô yêu cầu
  jobs/<job>/              prompt.md, attachments/ (ảnh / frame video đính kèm), plan.md, generate-report.md, review/round-N/, logs/, report.md, state.json;
                           job sửa bằng prompt: revise/ (bản sao lưu để Hoàn tác), revise-report.md
  share.json               link riêng (QR) của từng creative
  editor.json              cổng cầu nối editor (pcf.js refresh / attach-loader)
.claude/skills/pcf-*/      skill đã dùng cho job
build/creatives/<Name>/<Đợt>/  kết quả Build hàng loạt: <Mạng>/<tên theo mẫu, mặc định Mạng_Name_nhãn>.html|zip + pcf-batch.json (trong build/, đã gitignore)
```

## Runtime cho người viết gameplay

```ts
import { creative } from '../Creative/Creative';
start() {
    const lv = creative.level(this.level.json);            // level của creative (fallback: JsonAsset của scene)
    creative.applyParams(this);                            // @property ← params[<tên class>]
    if (creative.feature('timer')) this.startTimer(creative.param('LevelController', 'timeLimit', 30));
    const p = creative.prefabFor('bus', this.busPrefab);   // vật thể A → B
    const n = instantiate(p); creative.applySkin('bus', n);
    this.bg.color = creative.color('bg', this.bg.color);
}
```

Chi tiết: skill `skills/pcf-json-contract/SKILL.md`.

## Chạy ngoài editor

```
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --prompt "6 level mới khó dần" --count 6 --model claude-sonnet-5-5 --effort medium
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --list
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --render missing
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --hide c0003,c0005   # xoá khỏi board (--unhide để hiện lại)
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --delete c0003       # xoá hẳn file
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --batch-build --check      # mặc định: bản cần build (--all = mọi bản đã duyệt)
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --batch-build [--from build/playable/<Name>] [--ids c0001,c0004] [--channels AppLovin,Unity] [--round V2] [--out build/creatives/x]
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --round V1 --ids c0001,c0002       # xếp đợt
node extensions/playable-creative-factory/cli.js --project "F:/Git/MyGame" --mark-built c0001,c0002 [--round V1]     # đã giao từ trước (--unmark-built <id> để bỏ)
```

## Skill

| Skill | Nội dung |
|---|---|
| `pcf-creative-playbook` | thứ tự làm, lệnh, lỗi hay gặp, mẹo token; `history.md` = bảng thời gian/token mỗi job (tool ghi) |
| `pcf-json-contract` | runtime, schema creative / contract, cách data hoá gameplay |
| `pcf-variation-design` | hiểu yêu cầu, thiết kế level / skin / theme / kết hợp thể loại, tiêu chí duyệt |
| `pcf-genre-*` | AI tự tạo khi gặp thể loại mới |

Cách học giống Playable Factory: AI sửa bản copy, tool từ chối file sửa khối `<!-- PCF:FIXED-START … PCF:FIXED-END -->`, quá 260 dòng, thiếu frontmatter; bản cũ sao lưu ở `skills/.backup/`, xung đột để ở `skills/.pending/`. Nên commit `skills/` sau mỗi job để xem lại bằng git.

## Bảo vệ

- AI chỉ ghi trong project game. Đầu vào tham khảo và thư mục của các extension factory chỉ đọc.
- Tool chặn AI sửa script lõi của base (`UI`, `SoundManager`, `PointerController`, `GameController`, `Pool/*`), runtime Creative, `active.json`, `board.json`. Scope "Chỉ dữ liệu" chặn mọi file `.ts`. Người duyệt AI bị chặn ghi `assets/`, `settings/`, `creatives/`; lỡ sửa thì tool hoàn tác vào `git stash` (trừ `board.json` và `creatives/reviews/`: kết quả của người duyệt gửi trong lúc đó được giữ).
- Repo có thay đổi chưa commit lúc bắt đầu job: tool không tự commit (bạn xem bằng `git diff`).
- Hạn mức: như Playable Factory, chỉ dùng gói Claude, dừng khi một cửa sổ hạn mức tới 90% hoặc tài khoản dùng extra usage.

## Giới hạn

- Editor đang mở project trong lúc job chạy: **đừng lưu scene** (AI có thể vừa sửa file scene / prefab; lưu sẽ ghi đè). Tool gọi editor nhập lại asset sau mỗi giai đoạn.
- Thumbnail qua preview của editor dùng scene đang mở: mở scene build (PlayScene) trước khi chạy.
- "Đạt" của người duyệt AI là đánh giá dựa trên ảnh, JSON và chơi thử có kịch bản, không thay được việc bạn chơi thử. Duyệt cuối cùng là của bạn.
- Kho `CreativeAssets.prefab` vào build cùng mọi asset trong đó: nhiều skin thì bản build nặng hơn. Trước khi xuất một creative, bỏ asset không dùng khỏi kho nếu cần giảm dung lượng (Tools → Playable Size Inspector). Build hàng loạt luôn mang cả kho (một bản build cho mọi creative): kho quá nặng so với giới hạn mạng thì xuất creative đó riêng bằng Áp dụng + Build.
- Scope "Chỉ dữ liệu" chỉ đổi được những gì hợp đồng cho phép. Yêu cầu cần luật mới thì AI ghi "Cần scope logic" trong báo cáo; chạy lại với "Cho phép mở rộng logic".
