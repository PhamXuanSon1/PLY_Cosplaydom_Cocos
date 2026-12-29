'use strict';
/*
 * Creative Board: mọi creative của project game, thumbnail, phân trang, lọc theo trạng thái / job / từ khoá,
 * Duyệt / Loại (từng cái hoặc nhiều cái), Xoá (chỉ khỏi board: file giữ nguyên, hiện lại ở tab "Đã ẩn"; hoặc xoá hẳn file),
 * Chơi thử, Áp dụng vào scene, xem chi tiết (đánh giá AI, JSON), chụp lại thumbnail,
 * Build hàng loạt (một bản build playable → mỗi creative được tích × mỗi mạng, chỉ chèn JSON vào HTML; mỗi đợt một thư mục).
 * "Hiện trên web": chọn creative nào có mặt trên Board web (từng cái, các cái đang chọn, tất cả).
 * ▦ QR: link riêng của một creative, người nhận chỉ chơi được đúng bản đó.
 * Phím tắt trong khung chi tiết: A = duyệt, R = loại, Delete = xoá, ← / → = creative trước / sau, Esc = đóng.
 */
const STYLE = require('./style');
const pick = require('../core/pick');
const PKG = 'playable-creative-factory';
const STORE = 'pcf.board.v1';
const req = (msg, ...a) => Editor.Message.request(PKG, msg, ...a);

const STATUS = {
    all: { label: 'Tất cả' },
    pending: { label: 'Chờ duyệt' },
    approved: { label: 'Đã duyệt' },
    done: { label: 'Xong' },
    rejected: { label: 'Bị loại' },
    mixed: { label: 'Ý kiến khác nhau' },
    todo: { label: 'Cần sửa' },
    error: { label: 'Lỗi' },
    hidden: { label: 'Đã ẩn' },
};

const SAID = { approved: 'Duyệt', rejected: 'Loại', comment: 'Góp ý', fixed: 'Đã sửa', pending: 'Về chờ duyệt', done: 'Xong', undo: 'Hoàn tác lần sửa' };
/** "✓ An, Bình · ✕ Chi": lần chọn cuối của từng người duyệt cho bản hiện tại. */
const votesHtml = (votes) => [['approved', '✓', 'ok-t'], ['rejected', '✕', 'bad-t']].map(([st, ic, tone]) => {
    const v = votes.filter((x) => x.status === st);
    return v.length ? '<span class="' + tone + '" title="' + esc(v.map((x) => x.by + (x.note ? ': ' + x.note : '')).join('\n')) + '">' + ic + ' ' + esc(v.map((x) => x.by).join(', ')) + '</span>' : '';
}).filter(Boolean).join(' · ');
const SAID_TONE = { approved: 'ok-t', rejected: 'bad-t', fixed: 'warn-t' };

const template = `
<div class="cf board">
  <header class="top">
    <div class="ttl">
      <div class="logo">▦</div>
      <div class="grow" style="min-width:0">
        <div class="name"><span id="game">Creative Board</span> <span class="pill info cf-hidden" id="runPill"></span></div>
        <div class="cf-muted cf-small path" id="proj"></div>
      </div>
    </div>
    <div class="cf-row acts">
      <button id="refresh" title="Tải lại">↻ Làm mới</button>
      <button id="web" title="Mở Creative Board bản web: người cùng mạng LAN xem, chơi thử, duyệt rồi Gửi cho dev">🌐 Board web</button>
      <button id="addScene" title="Thêm ver đang làm vào board: chạy theo scene đang mở, gắn với nhánh git hiện tại, sửa scene xong là board có bản mới, không cần build">＋ Thêm ver từ scene</button>
      <button id="shootMissing" title="Chụp thumbnail cho creative chưa có ảnh">◎ Chụp ảnh thiếu</button>
      <button id="shootAll" title="Chụp lại thumbnail cho tất cả">⟳ Chụp lại tất cả</button>
      <button id="trash" class="bad" title="Chuyển creative bị loại vào creatives/_trash (khôi phục được)">🗑 Dọn bản bị loại</button>
      <button id="batch" class="ok" title="Chọn creative và mạng để build. Tích sẵn các bản đã duyệt mà chưa build hoặc đã sửa sau lần build">📦 Build hàng loạt</button>
      <button id="factory" class="primary">✦ Tạo thêm</button>
    </div>
  </header>

  <div class="tools">
    <div class="tabs" id="tabs"></div>
    <div class="cf-row filt">
      <input id="q" placeholder="Tìm id, tên, tag, ghi chú…" style="width:200px">
      <select id="job" title="Lọc theo job"><option value="">Mọi job</option></select>
      <select id="round" title="Lọc theo đợt"><option value="">Mọi đợt</option></select>
      <select id="fbuild" title="Lọc theo tình trạng build"><option value="">Build: tất cả</option><option value="need">Cần build</option><option value="none">Chưa build</option><option value="built">Đã build</option><option value="changed">Sửa sau build</option></select>
      <select id="sort" title="Sắp xếp">
        <option value="new">Mới nhất</option><option value="old">Cũ nhất</option><option value="score">Điểm AI cao</option><option value="name">Tên A→Z</option>
      </select>
      <select id="size" title="Số creative mỗi trang"><option>12</option><option selected>24</option><option>48</option><option>96</option></select>
      <div class="seg" id="zoom" title="Cỡ ảnh"><button data-v="s">S</button><button data-v="m" class="on">M</button><button data-v="l">L</button></div>
    </div>
  </div>

  <div class="webbar" title="Mặc định creative KHÔNG hiện trên Board web. Bật 'Hiện trên web' ở ver nào thì người khác mới thấy và mở được ver đó.">
    <span>🌐 Board web đang hiện <b id="webN">0/0</b> creative</span>
    <button class="ghost" id="webAll" title="Hiện mọi creative của board trên Board web">Hiện tất cả</button>
    <button class="ghost" id="webNone" title="Ẩn mọi creative của board khỏi Board web">Ẩn tất cả</button>
  </div>

  <div class="selbar cf-hidden" id="selbar">
    <b id="selN"></b>
    <button class="ok" id="selOk">✔ Duyệt</button>
    <button id="selDone" title="Đã build / giao xong: chuyển sang tab Xong, không build hàng loạt nữa">☑ Xong</button>
    <button class="bad" id="selNo">✖ Loại</button>
    <button id="selPending">↺ Về chờ duyệt</button>
    <button id="selNotes" title="AI sửa các creative đang chọn theo góp ý chưa xử lý của người duyệt">✎ Sửa theo góp ý</button>
    <button id="selFixed" title="Đã sửa tay xong: đóng góp ý đang chờ và đưa về Chờ duyệt để người duyệt xem lại">✓ Đã sửa, duyệt lại</button>
    <button id="selShoot">◎ Chụp lại</button>
    <button id="selBatch" title="Mở hộp build, tích sẵn đúng các creative đang chọn">📦 Build bản đã chọn</button>
    <input id="selRound" placeholder="Đợt, vd. V2" title="Tên đợt cho các creative đang chọn. Để trống rồi bấm Xếp đợt = bỏ đợt" maxlength="40" style="width:96px">
    <button id="selRoundGo">Xếp đợt</button>
    <button id="selWebOn" title="Hiện các creative đang chọn trên Board web">🌐 Hiện trên web</button>
    <button id="selWebOff" title="Ẩn các creative đang chọn khỏi Board web">⊘ Ẩn khỏi web</button>
    <button id="selUnhide" class="cf-hidden" title="Đưa các creative đang chọn trở lại board">↺ Hiện lại</button>
    <button class="bad" id="selDel" title="Xoá khỏi board hoặc xoá hẳn các creative đang chọn">🗑 Xoá…</button>
    <span class="grow"></span>
    <button class="ghost" id="selAll">Chọn cả trang</button>
    <button class="ghost" id="selEvery" title="Chọn mọi creative khớp bộ lọc đang đặt, ở mọi trang">Chọn hết</button>
    <button class="ghost" id="selNone">Bỏ chọn</button>
  </div>

  <div class="task cf-hidden" id="task"><div class="bar"><div class="fill" id="taskFill"></div><span id="taskTxt"></span></div></div>
  <div class="err" id="err"></div>

  <main class="grid zm" id="grid"></main>
  <div class="empty cf-hidden" id="empty"></div>

  <footer class="pager" id="pager"></footer>

  <div class="modal cf-hidden" id="modal">
    <div class="sheet">
      <div class="shot"><img id="dImg"><div class="noimg cf-hidden" id="dNoImg">Chưa có thumbnail</div></div>
      <div class="info">
        <div class="cf-row"><button class="icon ghost" id="dPrev" title="Trước (←)">‹</button><div class="grow"><div class="dname" id="dName"></div><div class="cf-muted cf-small" id="dSub"></div></div><button class="icon ghost" id="dNext" title="Sau (→)">›</button><button class="icon ghost" id="dClose" title="Đóng (Esc)">✕</button></div>
        <div class="cf-row" style="flex-wrap:wrap">
          <button class="ok" id="dOk">✔ Duyệt <span class="k">A</span></button>
          <button id="dDone" title="Đã build / giao xong: chuyển sang tab Xong">☑ Xong <span class="k">D</span></button>
          <button class="bad" id="dNo">✖ Loại <span class="k">R</span></button>
          <button id="dPlay">▶ Chơi thử</button>
          <button id="dAuto" title="Mở cửa sổ mới, máy tự chơi creative này từ đầu tới bước ra store. Chỉ có trên máy dev.">🤖 Tự chơi</button>
          <button id="dApply" title="Ghi creative này vào assets/9.Levels/creatives/active.json (scene không đổi)">⤓ Áp dụng vào scene</button>
          <button id="dVariant" title="Mở Creative Factory với 'Dựa trên' = creative này">✦ Tạo biến thể</button>
          <button class="wsw" id="dWeb" role="switch" title="Bật: người mở Board web thấy creative này. Tắt: không thấy, không mở được."><i></i>Hiện trên web</button>
          <button id="dShare" title="QR + link riêng: người nhận chỉ chơi được đúng creative này">▦ QR</button>
          <button class="ghost" id="dFile">Mở JSON</button>
          <button class="cf-hidden" id="dUnhide" title="Đưa creative này trở lại board">↺ Hiện lại</button>
          <button class="bad" id="dDel" title="Xoá khỏi board hoặc xoá hẳn (Delete)">🗑 Xoá…</button>
        </div>
        <div class="cf-row"><input id="dLabel" placeholder="Tên khi build (vd. V3_FreeShop)" title="Tên dùng trong tên file Build hàng loạt (biến {nhan}). Trống = dùng id. Chỉ A-Z a-z 0-9 _ - ." style="width:210px"><input id="dNote" class="grow" maxlength="1000" placeholder="Góp ý của dev: gõ rồi Enter để lưu vào lịch sử"></div>
        <div class="rev" id="dRevBox">
          <div class="cf-small notes cf-hidden" id="dNotes"></div>
          <textarea id="dRev" rows="2" placeholder="✎ Sửa creative này bằng prompt, ví dụ: tay hướng dẫn hiện từ đầu, thêm 2 squishy, đổi nền sang màu hồng… (Ctrl+Enter để gửi)"></textarea>
          <div class="cf-row revrow">
            <label class="cf-small cf-muted" title="Cho AI sửa script gameplay (sau cờ feature). Mặc định chỉ sửa JSON."><input type="checkbox" id="dRevLogic"> Cho sửa logic</label>
            <select id="dRevModel" title="Model AI"></select>
            <select id="dRevEffort" title="Effort"></select>
            <span class="grow"></span>
            <button class="ghost cf-hidden" id="dRevCancel" title="Bỏ creative này khỏi hàng đợi sửa">Huỷ chờ</button>
            <button class="ghost" id="dRevUndo" title="Trả creative về bản trước lần sửa gần nhất (JSON + ảnh + trạng thái duyệt)">↶ Hoàn tác</button>
            <button class="primary" id="dRevGo" title="AI sửa đè đúng creative này (giữ id, có sao lưu), rồi tự chụp lại">✎ Sửa</button>
          </div>
          <div class="cf-small cf-hidden" id="dRevSt"></div>
          <div class="cf-row revrow"><input id="dFixNote" class="grow" maxlength="1000" placeholder="Sửa tay xong: đã sửa gì (không bắt buộc, người duyệt sẽ thấy)"><button id="dFixed" title="Đóng góp ý đang chờ và đưa creative về Chờ duyệt để người duyệt xem lại">✓ Đã sửa, duyệt lại</button></div>
        </div>
        <div id="dBody" class="dbody"></div>
      </div>
    </div>
  </div>
  <div class="modal cf-hidden" id="bmodal">
    <div class="bsheet">
      <div class="cf-row"><div class="grow"><div class="dname">📦 Build hàng loạt</div><div class="cf-muted cf-small">Mỗi creative ra một bộ file đủ các mạng đã chọn.</div></div><button class="icon ghost" id="bClose" title="Đóng (Esc)">✕</button></div>
      <div id="bBody" class="dbody"></div>
      <div class="cf-row bfoot">
        <button class="ghost" id="bBuildPanel" title="Build panel → Web Mobile: Name, store link, chọn mạng → Build">⚙ Mở Build panel</button>
        <button class="ghost" id="bRecheck">↻ Kiểm lại</button>
        <span class="grow"></span>
        <button class="ghost cf-hidden" id="bOpenOut">📂 Mở thư mục kết quả</button>
        <button class="bad cf-hidden" id="bStop">■ Dừng</button>
        <button class="primary big" id="bRun">Build</button>
      </div>
    </div>
  </div>
  <div class="modal cf-hidden" id="qmodal">
    <div class="qsheet">
      <div class="cf-row"><div class="grow"><div class="dname">▦ Link riêng</div><div class="cf-muted cf-small" id="qName"></div></div><button class="icon ghost" id="qClose" title="Đóng (Esc)">✕</button></div>
      <div id="qOn">
        <div class="qr" id="qImg"></div>
        <select id="qHost" title="Máy có nhiều địa chỉ mạng: chọn địa chỉ cùng mạng với điện thoại"></select>
        <div class="cf-row"><input id="qUrl" class="grow" readonly><button class="primary" id="qCopy">Chép link</button></div>
        <div class="cf-muted cf-small" id="qNote"></div>
        <label style="display:flex;gap:8px;align-items:center;cursor:pointer" title="Tắt: chỉ máy này tự chơi được. Bật: trang link của creative này có thêm nút Tự chơi"><input type="checkbox" id="qAuto"> Cho người nhận link dùng nút 🤖 Tự chơi</label>
      </div>
      <div class="cf-muted qoff" id="qOff">Link riêng của creative này đang tắt. Link đã gửi trước đó không mở được nữa.</div>
      <div class="cf-row"><button id="qRenew" title="Tạo link mới, link đang gửi sẽ ngừng chạy">↻ Tạo lại link</button><span class="grow"></span><button class="bad" id="qStop" title="Người có link không mở được nữa">Tắt link</button></div>
    </div>
  </div>
  <div class="toast cf-hidden" id="toast"></div>
</div>`;

const style = STYLE + `
.board { display: flex; flex-direction: column; }
.top { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 14px 8px; flex-wrap: wrap; }
.ttl { display: flex; align-items: center; gap: 10px; min-width: 220px; flex: 1; }
.ttl .logo { width: 34px; height: 34px; border-radius: 10px; background: linear-gradient(135deg, #2fbf71, #4f8cff); display: flex; align-items: center; justify-content: center; font-size: 17px; color: #fff; flex: none; box-shadow: 0 4px 14px rgba(47,191,113,.3); }
.ttl .name { font-size: 15px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.ttl .path { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.acts { flex-wrap: wrap; }
.tools { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 4px 14px 10px; flex-wrap: wrap; border-bottom: 1px solid var(--line); }
.tabs { display: flex; gap: 4px; flex-wrap: wrap; }
.tabs button { height: 30px; border-radius: 15px; background: transparent; border-color: transparent; color: var(--muted); }
.tabs button .c { min-width: 20px; height: 18px; padding: 0 6px; border-radius: 9px; background: var(--panel2); font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; color: var(--text); }
.tabs button.on { background: var(--panel2); border-color: var(--line); color: var(--text); }
.tabs button.on[data-s=pending] .c { background: var(--amber); color: #201400; }
.tabs button.on[data-s=approved] .c { background: var(--green); color: #00210f; }
.tabs button.on[data-s=done] .c { background: var(--blue); color: #fff; }
.tabs button.on[data-s=rejected] .c { background: var(--red); color: #fff; }
.tabs button.has[data-s=mixed] .c { background: #ff8a3c; color: #2a1000; }
.pill.mixed { color: #2a1000; background: #ff8a3c !important; border-color: #ff8a3c; }
.card.mixed { border-color: #ff8a3c; }
.votes { font-size: 11px; margin-top: 3px; overflow-wrap: anywhere; }
.tabs button.on[data-s=error] .c, .tabs button.on[data-s=todo] .c { background: #ff8a3c; color: #2a1000; }
.tabs button.on[data-s=all] .c { background: var(--blue2); color: #fff; }
.filt { flex-wrap: wrap; }
.selbar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 8px 14px; position: sticky; top: 0; z-index: 6; background: #1c2740; border-bottom: 1px solid rgba(79,140,255,.35); }
.webbar { display: flex; align-items: center; gap: 6px; padding: 6px 14px; border-bottom: 1px solid var(--line); color: var(--muted); flex-wrap: wrap; }
.webbar b { color: var(--text); }
.webbar button { height: 24px; padding: 0 8px; font-size: 11px; }
.cweb { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 8px 6px; }
.cweb button { height: 26px; padding: 0 8px; font-size: 11px; }
.cf button.wsw { flex: 1 1 110px; justify-content: flex-start; color: var(--muted); min-width: 0; overflow: hidden; }
.cf button.wsw i { flex: none; position: relative; width: 24px; height: 14px; border-radius: 7px; background: #4a5161; transition: background .12s; }
.cf button.wsw i::after { content: ''; position: absolute; top: 2px; left: 2px; width: 10px; height: 10px; border-radius: 50%; background: #fff; transition: left .12s; }
.cf button.wsw.on { color: var(--text); }
.cf button.wsw.on i { background: var(--green); }
.cf button.wsw.on i::after { left: 12px; }
.cf button.shared { border-color: rgba(79,140,255,.6); color: #cfe0ff; }
.zs .cweb button { flex: 1 1 100%; }
.qsheet { width: min(360px, 100%); max-height: 100%; overflow-y: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; display: flex; flex-direction: column; gap: 12px; padding: 16px; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
#qOn { display: flex; flex-direction: column; gap: 10px; }
.qr { background: #fff; border-radius: 10px; padding: 4px; } .qr svg { display: block; width: 100%; height: auto; }
.qoff { padding: 24px 8px; text-align: center; line-height: 1.6; }
.task { padding: 8px 14px 0; }
.board > .err { padding: 6px 14px 0; }
.grid { display: grid; gap: 14px; padding: 14px; align-content: start; }
.grid.zs { grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); }
.grid.zm { grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); }
.grid.zl { grid-template-columns: repeat(auto-fill, minmax(236px, 1fr)); }
.card { position: relative; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; transition: transform .12s, border-color .12s, box-shadow .12s; }
.card:hover { transform: translateY(-2px); border-color: #4a5468; box-shadow: 0 8px 22px rgba(0,0,0,.35); }
.card.sel { border-color: var(--blue); box-shadow: 0 0 0 2px rgba(79,140,255,.45); }
.card.approved { border-color: rgba(47,191,113,.55); }
.card.done { border-color: rgba(79,140,255,.5); }
.card.rejected { opacity: .62; }
.card.rejected:hover { opacity: 1; }
.thumb { position: relative; aspect-ratio: 1080 / 2350; background: #121418 center/cover no-repeat; cursor: zoom-in; overflow: hidden; }
.zs .thumb { aspect-ratio: 9 / 16; }
.thumb img { width: 100%; height: 100%; object-fit: cover; object-position: center top; display: block; }
.thumb .ph { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; color: var(--weak); font-size: 11px; text-align: center; padding: 10px; background: repeating-linear-gradient(45deg, #15171b, #15171b 10px, #181a1f 10px, #181a1f 20px); }
.thumb .ph b { font-size: 26px; color: #3b4252; }
.badge { position: absolute; top: 8px; left: 8px; display: flex; gap: 4px; flex-wrap: wrap; max-width: calc(100% - 50px); }
.badge .pill { backdrop-filter: blur(4px); background: rgba(20,22,26,.78); }
.score { position: absolute; top: 8px; right: 8px; min-width: 34px; height: 22px; padding: 0 6px; border-radius: 11px; font-size: 11px; font-weight: 700; display: flex; align-items: center; justify-content: center; background: rgba(20,22,26,.8); border: 1px solid var(--line); }
.score.hi { color: #84e6ae; border-color: rgba(47,191,113,.5); } .score.mid { color: #ffd08a; border-color: rgba(242,169,59,.5); } .score.lo { color: #ff9f9d; border-color: rgba(239,83,80,.5); }
.check { position: absolute; bottom: 8px; left: 8px; width: 22px; height: 22px; border-radius: 6px; border: 2px solid rgba(255,255,255,.55); background: rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 13px; cursor: pointer; opacity: 0; transition: opacity .12s; }
.check { opacity: .8; }
.card:hover .check, .card.sel .check, .board.selecting .check { opacity: 1; }
.card.sel .check { background: var(--blue2); border-color: var(--blue2); }
.meta { padding: 8px 10px 6px; display: flex; flex-direction: column; gap: 4px; min-height: 52px; }
.meta .nm { font-weight: 600; font-size: 12px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.meta .id { font-size: 10.5px; color: var(--weak); font-family: ui-monospace, Consolas, monospace; }
.meta .tags { display: flex; gap: 3px; flex-wrap: wrap; }
.meta .tags span { font-size: 10px; padding: 0 6px; border-radius: 8px; background: var(--panel2); color: var(--muted); }
.meta .er { font-size: 10.5px; color: #ffb37a; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.cacts { display: grid; grid-template-columns: 1fr 1fr auto auto auto; gap: 4px; padding: 0 8px 8px; }
.cacts.hid { grid-template-columns: 1fr auto auto auto; }
.card.hidden { opacity: .7; } .card.hidden:hover { opacity: 1; }
.cacts button { height: 26px; padding: 0 6px; justify-content: center; font-size: 11px; }
.zs .cacts { grid-template-columns: 1fr 1fr; } .zs .cacts .play, .zs .cacts .del { display: none; } .zs .cacts.hid { grid-template-columns: 1fr; } .zs .meta .tags { display: none; }
.empty { margin: 40px auto; text-align: center; color: var(--muted); max-width: 420px; line-height: 1.7; }
.empty .big { font-size: 44px; color: #3b4252; }
.pager { display: flex; align-items: center; justify-content: center; gap: 4px; padding: 6px 14px 16px; flex-wrap: wrap; }
.pager button { min-width: 30px; height: 30px; padding: 0 8px; justify-content: center; }
.pager button.on { background: var(--blue2); border-color: var(--blue2); color: #fff; font-weight: 700; }
.pager .dots { color: var(--weak); padding: 0 4px; }
.pager .info { margin-left: 10px; }
.modal { position: fixed; inset: 0; background: rgba(8,9,12,.72); backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 18px; z-index: 50; }
.sheet { width: min(1040px, 100%); height: min(760px, 100%); background: var(--panel); border: 1px solid var(--line); border-radius: 14px; display: grid; grid-template-columns: minmax(220px, 36%) 1fr; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
.shot { background: #101215; display: flex; align-items: center; justify-content: center; padding: 14px; min-height: 0; }
.shot img { max-width: 100%; max-height: 100%; border-radius: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.6); }
.shot .noimg { color: var(--weak); }
.info { padding: 14px; display: flex; flex-direction: column; gap: 10px; min-height: 0; overflow: hidden; }
.dname { font-size: 15px; font-weight: 700; }
.dbody { overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding-right: 4px; min-height: 0; flex: 1; }
.sec { background: var(--bg); border: 1px solid var(--line); border-radius: 9px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
.sec h4 { margin: 0; font-size: 11.5px; color: var(--muted); font-weight: 600; text-transform: uppercase; letter-spacing: .4px; }
.sec ul { margin: 0; padding-left: 18px; line-height: 1.55; }
.sec pre { margin: 0; max-height: 320px; overflow: auto; font-size: 10.5px; line-height: 1.5; white-space: pre-wrap; word-break: break-all; font-family: ui-monospace, Consolas, monospace; color: #c9d1e0; }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 3px 12px; font-size: 11.5px; }
.kv span:nth-child(odd) { color: var(--muted); }
.sev-blocker { color: #ff8a87; } .sev-major { color: #ffc56b; } .sev-minor { color: var(--muted); }
.bmode { display: flex; flex: none; min-height: 32px; } .bmode button { flex: 1; padding: 7px 8px; white-space: normal; line-height: 1.3; font-weight: 600; }
#bBody > * { flex-shrink: 0; }
${pick.CSS}
.pill.built { color: #84e6ae; } .pill.changed { background: rgba(242,169,59,.85) !important; color: #201400; border-color: transparent; }
.meta .lbl { color: #9be8bc; }
.rev { display: flex; flex-direction: column; gap: 6px; padding: 8px; border: 1px solid rgba(79,140,255,.35); border-radius: 9px; background: rgba(79,140,255,.06); }
.rev textarea { width: 100%; box-sizing: border-box; min-height: 44px; }
.revrow { flex-wrap: wrap; gap: 6px; }
.revrow select { height: 26px; padding: 0 4px; }
.revrow button { height: 26px; }
#dRevSt { line-height: 1.5; }
.notes { line-height: 1.5; max-height: 110px; overflow-y: auto; overflow-wrap: anywhere; }
.his li { overflow-wrap: anywhere; }
.his .n { white-space: pre-wrap; }
.pill.note-on { background: rgba(242,169,59,.85) !important; color: #201400; border-color: transparent; }
#dRevSt .bar { margin-top: 4px; }
.pill.rev-on { background: rgba(79,140,255,.85) !important; color: #fff; border-color: transparent; }
.revres { padding: 6px 8px; border-radius: 7px; line-height: 1.5; }
.revres.done { background: rgba(47,191,113,.08); border: 1px solid rgba(47,191,113,.3); }
.revres.partial { background: rgba(242,169,59,.08); border: 1px solid rgba(242,169,59,.3); }
.revres.none { background: rgba(239,83,80,.08); border: 1px solid rgba(239,83,80,.3); }
.revres button { height: 24px; font-size: 11px; margin-top: 4px; }
.pill.rev-q { background: rgba(167,123,255,.8) !important; color: #fff; border-color: transparent; }
.k { font-size: 9.5px; padding: 0 4px; border-radius: 3px; border: 1px solid currentColor; opacity: .7; }
.toast { position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%); background: #2b3140; border: 1px solid #44506a; color: var(--text); padding: 8px 14px; border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.45); z-index: 60; max-width: 80%; }
.bsheet { width: min(940px, 100%); max-height: min(780px, 100%); background: var(--panel); border: 1px solid var(--line); border-radius: 14px; display: flex; flex-direction: column; gap: 12px; padding: 16px; overflow: hidden; box-shadow: 0 20px 60px rgba(0,0,0,.5); }
.bfoot { padding-top: 10px; border-top: 1px solid var(--line); flex-wrap: wrap; }
.btbl { width: 100%; border-collapse: collapse; font-size: 11.5px; }
.btbl td { padding: 3px 6px; border-bottom: 1px solid var(--line); }
.btbl td.sz { text-align: right; color: var(--muted); white-space: nowrap; }
.btbl td.cf-muted { overflow-wrap: anywhere; }
.btbl td.sz.bad-t { color: var(--red, #ef5350); font-weight: 600; } .btbl td.sz.warn-t { color: #e0a63b; }
@media (max-width: 560px) { .btbl td.fname { display: none; } }
.btbl label { display: inline-flex; align-items: center; gap: 6px; color: var(--text); font-size: 11.5px; cursor: pointer; }
.bids { display: flex; flex-wrap: wrap; gap: 4px; max-height: 84px; overflow-y: auto; }
.bids span { font-size: 10.5px; padding: 1px 7px; border-radius: 8px; background: var(--panel2); color: var(--muted); font-family: ui-monospace, Consolas, monospace; }
.bmsg { display: flex; align-items: flex-start; gap: 8px; padding: 7px 9px; border-radius: 8px; line-height: 1.5; }
.bmsg.e { background: rgba(239,83,80,.1); border: 1px solid rgba(239,83,80,.35); color: #ffb0ae; }
.bmsg.w { background: rgba(242,169,59,.08); border: 1px solid rgba(242,169,59,.3); color: #ffd59a; }
.bmsg.o { background: rgba(47,191,113,.08); border: 1px solid rgba(47,191,113,.3); color: #9be8bc; }
.bmsg > span { flex: 1; }
.bmsg button { height: 24px; font-size: 11px; flex: none; }
.bguide { margin: 0; padding-left: 18px; line-height: 1.7; color: var(--muted); }
.bguide b { color: var(--text); font-weight: 600; }
.bprog { display: flex; flex-direction: column; gap: 6px; }
.bprog pre { margin: 0; max-height: 150px; overflow: auto; font-size: 10.5px; line-height: 1.5; white-space: pre-wrap; font-family: ui-monospace, Consolas, monospace; color: #c9d1e0; background: #15171a; border: 1px solid var(--line); border-radius: 7px; padding: 6px 8px; }
@media (max-width: 760px) { .sheet { grid-template-columns: 1fr; grid-template-rows: 40% 1fr; } .tools { flex-direction: column; align-items: stretch; } }
`;

function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function load() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch (e) { return {}; } }
function save(v) { try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } }
function mb(n) { return (n / 1048576).toFixed(2) + ' MB'; }
function scoreCls(s) { return s >= 80 ? 'hi' : s >= 60 ? 'mid' : 'lo'; }
function ago(iso) {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (s < 60) return 'vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    return new Date(iso).toLocaleDateString();
}

module.exports = Editor.Panel.define({
    template,
    style,
    $: {
        root: '.board', game: '#game', proj: '#proj', runPill: '#runPill', refresh: '#refresh', web: '#web', shootMissing: '#shootMissing', shootAll: '#shootAll', trash: '#trash', factory: '#factory', batch: '#batch',
        tabs: '#tabs', q: '#q', job: '#job', round: '#round', fbuild: '#fbuild', selRound: '#selRound', selRoundGo: '#selRoundGo', sort: '#sort', size: '#size', zoom: '#zoom',
        selbar: '#selbar', selN: '#selN', selOk: '#selOk', selNo: '#selNo', selDone: '#selDone', selPending: '#selPending', selNotes: '#selNotes', selFixed: '#selFixed', selShoot: '#selShoot', selBatch: '#selBatch', selWebOn: '#selWebOn', selWebOff: '#selWebOff', webN: '#webN', webAll: '#webAll', webNone: '#webNone', selUnhide: '#selUnhide', selDel: '#selDel', selAll: '#selAll', selEvery: '#selEvery', selNone: '#selNone',
        bmodal: '#bmodal', bBody: '#bBody', bClose: '#bClose', bBuildPanel: '#bBuildPanel', bRecheck: '#bRecheck', bOpenOut: '#bOpenOut', bStop: '#bStop', bRun: '#bRun',
        task: '#task', taskFill: '#taskFill', taskTxt: '#taskTxt', err: '#err', grid: '#grid', empty: '#empty', pager: '#pager',
        qmodal: '#qmodal', qName: '#qName', qClose: '#qClose', qOn: '#qOn', qOff: '#qOff', qImg: '#qImg', qHost: '#qHost', qUrl: '#qUrl', qCopy: '#qCopy', qNote: '#qNote', qAuto: '#qAuto', qRenew: '#qRenew', qStop: '#qStop', dWeb: '#dWeb', dShare: '#dShare',
        modal: '#modal', dImg: '#dImg', dNoImg: '#dNoImg', dName: '#dName', dSub: '#dSub', dPrev: '#dPrev', dNext: '#dNext', dClose: '#dClose',
        dOk: '#dOk', dNo: '#dNo', dDone: '#dDone', dPlay: '#dPlay', dAuto: '#dAuto', addScene: '#addScene', dApply: '#dApply', dVariant: '#dVariant', dFile: '#dFile', dUnhide: '#dUnhide', dDel: '#dDel', dNote: '#dNote', dLabel: '#dLabel', dBody: '#dBody', toast: '#toast',
        dRevBox: '#dRevBox', dRev: '#dRev', dRevLogic: '#dRevLogic', dRevModel: '#dRevModel', dRevEffort: '#dRevEffort', dRevCancel: '#dRevCancel', dRevUndo: '#dRevUndo', dRevGo: '#dRevGo', dRevSt: '#dRevSt', dNotes: '#dNotes', dFixNote: '#dFixNote', dFixed: '#dFixed',
    },
    methods: {
        q() { return { project: this.project, status: this.status, q: this.$.q.value.trim(), job: this.$.job.value, round: this.$.round.value, build: this.$.fbuild.value, sort: this.$.sort.value, size: +this.$.size.value, page: this.page }; },
        persist() { save({ pattern: load().pattern || '', batchMode: load().batchMode || '', status: this.status, sort: this.$.sort.value, size: this.$.size.value, zoom: this.zoom, revModel: this.$.dRevModel.value, revEffort: this.$.dRevEffort.value }); },
        /** main.js báo: người duyệt vừa bấm Gửi cho dev trên Board web. */
        onWebReview(r) {
            if (!r) return;
            if (r.open) { this.reload(true); this.openDetail(r.open); return; }
            if (r.feedback) {
                this.reload(true);
                if (this.detailId === r.feedback.id) this.openDetail(this.detailId); // đang mở đúng creative: hiện góp ý mới ngay
                this.toast('💬 ' + r.feedback.by + ' góp ý ' + r.feedback.id + ': ' + (r.feedback.text.slice(0, 120) || '(gửi ảnh)'));
                return;
            }
            const id = this.detailId;
            this.reload(true).then(() => { if (id && this.detailId === id && [...r.approved, ...r.rejected, ...r.comments].includes(id)) this.openDetail(id); });
            this.toast('🌐 ' + r.by + ' gửi duyệt: ' + r.approved.length + ' duyệt, ' + r.rejected.length + ' loại, ' + r.comments.length + ' góp ý' + (r.mixed && r.mixed.length ? '. Ý kiến khác nhau: ' + r.mixed.join(', ') : ''));
        },
        toast(t) {
            const el = this.$.toast;
            el.textContent = t; el.classList.remove('cf-hidden');
            clearTimeout(this._toastT); this._toastT = setTimeout(() => el.classList.add('cf-hidden'), 2600);
        },
        async reload(keepPage) {
            const $ = this.$;
            try {
                const p = await req('get-project');
                this.project = p.project;
                if (!keepPage) this.page = this.page || 1;
                const r = await req('board-page', this.q());
                if (!r.ok) { $.err.textContent = r.error; $.grid.innerHTML = ''; return; }
                if (!r.rounds) { $.err.textContent = '⚠ Extension vừa được cập nhật nhưng Cocos còn chạy bản cũ: khởi động lại Cocos Creator.'; $.grid.innerHTML = ''; return; }
                $.err.textContent = r.warning ? '⚠ ' + r.warning : '';
                this.data = r;
                this.page = r.page;
                this.renderAll();
            } catch (e) { $.err.textContent = 'Lỗi: ' + (e && e.message || e); }
        },
        renderAll() {
            const $ = this.$, r = this.data;
            $.game.textContent = r.game + ' · Creative Board';
            $.proj.textContent = r.project + (r.editorOpen ? '  ·  đang mở trong editor' : '');
            $.runPill.classList.toggle('cf-hidden', !r.running);
            $.runPill.textContent = r.running ? '● Job ' + r.runningJob + ' đang chạy' : '';
            $.tabs.innerHTML = Object.entries(STATUS).filter(([k]) => !['hidden', 'todo'].includes(k) || r.counts[k] || this.status === k).map(([k, s]) => '<button data-s="' + k + '" class="' + (this.status === k ? 'on' : '') + (r.counts[k] ? ' has' : '') + '">' + s.label + ' <span class="c">' + (r.counts[k] || 0) + '</span></button>').join('');
            const jobs = ['<option value="">Mọi job</option>'].concat(r.jobs.map((j) => '<option' + ($.job.value === j ? ' selected' : '') + '>' + esc(j) + '</option>'));
            $.job.innerHTML = jobs.join('');
            const curRound = $.round.value;
            $.round.innerHTML = '<option value="">Mọi đợt</option>' + r.rounds.map((v) => '<option value="' + esc(v) + '">Đợt ' + esc(v) + '</option>').join('') + '<option value="-">Chưa xếp đợt</option>';
            $.round.value = curRound === '-' || r.rounds.includes(curRound) ? curRound : '';
            $.round.classList.toggle('cf-hidden', !r.rounds.length);
            if (curRound && !$.round.value) { this.page = 1; this.reload(); return; } // đợt đang lọc không còn: bỏ lọc
            $.trash.disabled = !r.counts.rejected;
            $.shootAll.disabled = $.shootMissing.disabled = !r.counts.all;
            $.webN.textContent = (r.counts.web || 0) + '/' + r.counts.all;
            $.webAll.disabled = r.counts.web === r.counts.all;
            $.webNone.disabled = !r.counts.web;
            $.batch.textContent = '📦 Build' + (r.need ? ' (' + r.need + ' bản mới)' : '…');
            this.renderGrid();
            this.renderPager();
            this.renderTask(r.task);
            this.onRevise(r.revise);
        },
        renderGrid() {
            const $ = this.$, r = this.data;
            const items = r.items;
            if (!items.length) {
                $.grid.innerHTML = '';
                $.empty.classList.remove('cf-hidden');
                $.empty.innerHTML = r.counts.all
                    ? '<div class="big">⌕</div>' + (this.status === 'mixed' && !r.counts.mixed ? 'Chưa có bản nào bị lệch ý. Khi có người duyệt và có người loại cùng một bản, bản đó hiện ở đây để bạn sửa hoặc chốt.' : 'Không có creative nào khớp bộ lọc.')
                    : '<div class="big">✦</div><b>Chưa có creative nào.</b><br>Mở <b>Creative Factory</b>, viết yêu cầu (ví dụ "6 level mới khó dần") rồi bấm Tạo creative.' + (r.hasContract ? '' : '<br><span class="cf-muted">Job đầu tiên sẽ data hoá game (hợp đồng JSON + creative gốc).</span>');
                return;
            }
            $.empty.classList.add('cf-hidden');
            const sel = this.sel;
            $.grid.innerHTML = items.map((it) => {
                const badges = ['<span class="pill ' + it.status + '">' + STATUS[it.status].label + '</span>'];
                if (it.hidden) badges.unshift('<span class="pill">Đã ẩn</span>');
                if (it.status === 'pending' && it.waiting.length) badges.push('<span class="pill info" title="' + esc('Đã sửa, chờ xem lại. Bấm Duyệt nếu muốn build luôn.\n' + it.waiting.map((v) => v.by + ' (bản trước: ' + SAID[v.status].toLowerCase() + (v.note ? ', ' + v.note : '') + ')').join('\n')) + '">Chờ ' + (it.waiting.length > 1 ? it.waiting.length + ' người' : esc(it.waiting[0].by)) + ' xem lại</span>');
                else if (it.again) badges.push('<span class="pill info" title="Đã sửa sau lượt duyệt trước, chờ người duyệt xem lại">Đã sửa, duyệt lại</span>');
                if (it.todo) badges.push('<span class="pill note-on" title="' + esc(it.history.filter((e) => e.open).concat(it.feedback.filter((f) => !f.done).map((f) => ({ by: f.by, note: f.text || '(chỉ gửi ảnh)' }))).map((e) => e.by + ': ' + e.note).join('\n')) + '">💬 ' + it.todo + '</span>');
                if (it.late.length) badges.push('<span class="pill mixed" title="' + esc(it.late.map((v) => v.by + ': ' + SAID[v.status] + (v.note ? ', ' + v.note : '')).join('\n')) + '">Có ý kiến mới</span>');
                if (it.build.state !== 'none') { const b = pick.buildLabel(it.build); badges.push('<span class="pill ' + it.build.state + '" title="' + esc(b.title) + '">' + (it.build.state === 'built' ? '📦 Đã build' : '📦 ' + esc(b.text)) + '</span>'); }
                if (it.baseline) badges.push('<span class="pill info">Gốc</span>');
                if (r.active === it.id) badges.push('<span class="pill info">Đang dùng</span>');
                if (it.scene) badges.push(it.scene.ok ? '<span class="pill info" title="Chạy thẳng theo scene đang làm, không dùng file build">Theo scene</span>' : '<span class="pill" title="' + esc(it.scene.error) + '">Khác nhánh</span>');
                if (it.feedback.length && !it.todo) badges.push('<span class="pill info" title="Đã sửa hết ' + it.feedback.length + ' góp ý">💬 ✓</span>');
                const rs = this.reviseOf(it.id);
                if (rs === 'running') badges.push('<span class="pill rev-on">✎ Đang sửa</span>');
                else if (rs === 'queued') badges.push('<span class="pill rev-q">✎ Chờ sửa</span>');
                else if (it.revisions) badges.push('<span class="pill" title="Đã sửa bằng prompt ' + it.revisions + ' lần">✎' + it.revisions + '</span>');
                const img = it.thumbUrl ? '<img loading="lazy" src="' + it.thumbUrl + '">' : '<div class="ph"><b>▦</b>' + (it.status === 'error' ? 'Lỗi, chưa có ảnh' : 'Chưa có thumbnail') + '</div>';
                return '<div class="card ' + it.status + (it.hidden ? ' hidden' : '') + (sel.has(it.id) ? ' sel' : '') + '" data-id="' + it.id + '">' +
                    '<div class="thumb" data-act="open">' + img +
                    '<div class="badge">' + badges.join('') + '</div>' +
                    (it.score != null ? '<div class="score ' + scoreCls(it.score) + '" title="Điểm người duyệt AI">' + it.score + '</div>' : '') +
                    '<div class="check" data-act="sel">' + (sel.has(it.id) ? '✓' : '') + '</div></div>' +
                    '<div class="meta"><div class="nm" title="' + esc(it.name) + '">' + esc(it.name) + '</div>' +
                    '<div class="id">' + it.id + (it.round ? ' · đợt ' + esc(it.round) : '') + (it.label ? ' · <span class="lbl" title="Tên khi build">' + esc(it.label) + '</span>' : '') + (it.job ? ' · ' + esc(it.job) : '') + ' · ' + ago(it.created) + '</div>' +
                    (it.tags.length ? '<div class="tags">' + it.tags.slice(0, 4).map((t) => '<span>' + esc(t) + '</span>').join('') + '</div>' : '') +
                    (it.votes.length ? '<div class="votes">' + votesHtml(it.votes) + '</div>' : '') +
                    (it.error ? '<div class="er" title="' + esc(it.error) + '">⚠ ' + esc(it.error) + '</div>' : '') + '</div>' +
                    '<div class="cweb">' + (it.hidden ? '<span></span>' : '<button class="wsw' + (it.webHidden ? '' : ' on') + '" role="switch" aria-checked="' + !it.webHidden + '" data-act="web" title="Bật: người mở Board web thấy creative này. Tắt: không thấy, không mở được."><i></i>Hiện trên web</button>') +
                    '<button' + (it.share === 'on' ? ' class="shared"' : '') + ' data-act="share" title="QR + link riêng: người nhận chỉ chơi được đúng creative này' + (it.share === 'on' ? ' (link đang chạy)' : '') + '">▦ QR</button>' +
                    (it.scene && it.scene.ok && !it.hidden ? '<button data-act="build" title="Build creative này ra đủ các mạng, chung một thư mục">📦 Build</button>' : '') + '</div>' +
                    (it.hidden
                        ? '<div class="cacts hid"><button data-act="unhide" title="Đưa trở lại board">↺ Hiện lại</button>'
                        : '<div class="cacts">' +
                        (it.status === 'approved' && !it.late.length
                            ? '<button class="ok" data-act="done" title="Đã build / giao xong: chuyển sang tab Xong">☑ Xong</button><button class="ghost" data-act="unapprove" title="Bỏ duyệt: về Chờ duyệt">↺ Bỏ duyệt</button>'
                            : it.status === 'done'
                            ? '<button class="ghost" data-act="approved" title="Mở lại: về Đã duyệt">↺ Mở lại</button>'
                            : '<button class="ok" data-act="approved" title="' + this.decideTip(it, 'Duyệt') + '">✔ ' + (it.status === 'approved' ? 'Giữ duyệt' : 'Duyệt') + '</button>') +
                        (it.status === 'approved' && !it.late.length ? '' : '<button class="bad" data-act="rejected" title="' + this.decideTip(it, 'Loại') + '"' + (it.status === 'rejected' && !it.late.length ? ' disabled' : '') + '>✖ ' + (it.status === 'rejected' && it.late.length ? 'Giữ loại' : 'Loại') + '</button>')) +
                    '<button class="play icon" data-act="play" title="Chơi thử">▶</button>' +
                    '<button class="play icon" data-act="auto" title="Tự chơi: máy tự chơi từ đầu tới bước ra store (chỉ máy dev)">🤖</button>' +
                    '<button class="del icon ghost" data-act="del" title="Xoá…">🗑</button></div></div>';
            }).join('');
            this.renderSel();
        },
        decideTip(it, word) { return it.status === 'mixed' || it.late.length || it.waiting.length ? word + ': dev quyết, vượt mọi ý kiến khác' : word; },
        renderPager() {
            const $ = this.$, r = this.data;
            if (r.pages <= 1) { $.pager.innerHTML = r.total ? '<span class="cf-muted info">' + r.total + ' creative</span>' : ''; return; }
            const p = r.page, n = r.pages, list = [];
            const add = (i) => list.push('<button data-p="' + i + '" class="' + (i === p ? 'on' : '') + '">' + i + '</button>');
            list.push('<button data-p="' + Math.max(1, p - 1) + '"' + (p === 1 ? ' disabled' : '') + '>‹</button>');
            const pages = new Set([1, n, p - 1, p, p + 1, p - 2, p + 2].filter((i) => i >= 1 && i <= n));
            let prev = 0;
            for (const i of [...pages].sort((a, b) => a - b)) { if (i - prev > 1) list.push('<span class="dots">…</span>'); add(i); prev = i; }
            list.push('<button data-p="' + Math.min(n, p + 1) + '"' + (p === n ? ' disabled' : '') + '>›</button>');
            list.push('<span class="cf-muted info">Trang ' + p + '/' + n + ' · ' + r.total + ' creative</span>');
            $.pager.innerHTML = list.join('');
        },
        renderSel() {
            const $ = this.$, n = this.sel.size;
            $.selbar.classList.toggle('cf-hidden', !n);
            $.root.classList.toggle('selecting', !!n);
            $.selN.textContent = 'Đã chọn ' + n;
            const ids = this.data.ids;
            $.selBatch.textContent = '📦 Build ' + n + ' bản đã chọn';
            $.selEvery.textContent = 'Chọn hết ' + ids.length;
            $.selEvery.classList.toggle('cf-hidden', ids.length <= this.data.items.length);
            $.selEvery.disabled = ids.every((id) => this.sel.has(id));
            const onHidden = this.status === 'hidden';
            $.selUnhide.classList.toggle('cf-hidden', !onHidden);
            for (const b of [$.selOk, $.selDone, $.selNo, $.selPending, $.selNotes, $.selFixed, $.selWebOn, $.selWebOff]) b.classList.toggle('cf-hidden', onHidden);
        },
        renderTask(t) {
            const $ = this.$;
            if (!t) { $.task.classList.add('cf-hidden'); return; }
            $.task.classList.toggle('cf-hidden', !t.running && Date.now() - (this._taskSeen || 0) > 6000);
            const pct = t.total ? Math.round(t.done / t.total * 100) : 0;
            $.taskFill.style.width = (t.running ? pct : 100) + '%';
            if (t.kind === 'batch') $.taskTxt.textContent = t.running ? 'Đang build hàng loạt ' + t.done + '/' + t.total + ' file' : 'Build hàng loạt: ' + t.ok + '/' + t.total + ' file' + (t.error ? ' · ' + t.error : '');
            else $.taskTxt.textContent = t.running ? 'Đang chụp thumbnail ' + t.done + '/' + t.total : 'Đã chụp ' + t.ok + '/' + t.total + (t.error ? ' · ' + t.error : '');
            if (t.kind === 'batch') this.renderBatchTask(t);
            if (t.running) { this._taskSeen = Date.now(); clearTimeout(this._taskT); this._taskT = setTimeout(() => this.pollTask(), 1200); }
        },
        async pollTask() {
            const t = await req('board-task');
            const wasRunning = this._taskRunning;
            this._taskRunning = !!(t && t.running);
            this.renderTask(t);
            if (wasRunning && !this._taskRunning) {
                this.reload(true);
                if (t && t.kind === 'batch' && this.bt && !this.$.bmodal.classList.contains('cf-hidden')) this.batchCheck(); // cột Tình trạng đổi theo sổ build
                if (t && t.kind === 'batch') this.toast(t.error ? '⚠ Build hàng loạt: ' + t.error : '📦 Xong ' + t.ok + ' file → ' + t.out);
            }
        },
        async setStatus(ids, status) {
            if (!ids.length) return;
            const r = await req('board-set', { project: this.project, ids, status });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.toast((status === 'approved' ? '✔ Đã duyệt ' : status === 'done' ? '☑ Đã chuyển sang Xong ' : status === 'rejected' ? '✖ Đã loại ' : '↺ Về chờ duyệt ') + ids.length + ' creative');
            await this.reload(true);
        },
        async markFixed(ids, note, seen) {
            const r = await req('board-fixed', { project: this.project, ids, note, seen });
            this.toast(r.ok ? '✓ Đã đưa ' + r.n + ' creative về Chờ duyệt để duyệt lại' : '⚠ ' + r.error);
            await this.reload(true);
            return r.ok;
        },
        async saveNote() {
            const $ = this.$, id = this.detailId, note = $.dNote.value.trim();
            if (!note) return;
            $.dNote.value = '';
            const r = await req('board-comment', { project: this.project, id, note });
            if (!r.ok) { this.toast('⚠ ' + r.error); if (this.detailId === id) $.dNote.value = note; return; }
            this.toast('💬 Đã lưu góp ý cho ' + id);
            await this.reload(true);
            if (this.detailId === id) this.openDetail(id);
        },
        async reviseNotes(ids) {
            const $ = this.$;
            const r = await req('board-revise', { project: this.project, ids, model: $.dRevModel.value, effort: $.dRevEffort.value });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.toast('✎ ' + (r.queued ? 'Đã xếp hàng sửa ' : 'Bắt đầu sửa ') + r.n + ' creative theo góp ý' + (r.n < ids.length ? ' · ' + (ids.length - r.n) + ' cái không có góp ý chờ sửa' : ''));
            this._revLastKey = this._revLastKey || '';
            this.onRevise(r.revise);
            this.renderGrid();
        },
        /**
         * Xoá creative: hỏi chỉ xoá khỏi board (file giữ nguyên, hiện lại được ở tab "Đã ẩn") hay xoá hẳn file.
         * Trả về true nếu đã xoá.
         */
        async removeCreatives(ids) {
            if (!ids.length) return false;
            const items = (this.data && this.data.items) || [];
            const d = this.detail;
            const info = (id) => items.find((x) => x.id === id) || (d && d.id === id ? { id, name: d.json.name, baseline: d.baseline, hidden: !!(d.board || {}).hidden } : { id });
            const list = ids.map(info);
            const who = ids.length === 1 ? ids[0] + (list[0].name && list[0].name !== ids[0] ? ' "' + list[0].name + '"' : '') : ids.length + ' creative';
            const allHidden = list.every((x) => x.hidden);
            const base = list.filter((x) => x.baseline).map((x) => x.id);
            const active = this.data && ids.includes(this.data.active) ? this.data.active : '';
            const HIDE = 'Chỉ xoá khỏi board', DEL = 'Xoá hoàn toàn';
            const buttons = allHidden ? [DEL, 'Huỷ'] : [HIDE, DEL, 'Huỷ'];
            const c = await Editor.Dialog.info('Xoá ' + who + '?', {
                title: 'Xoá creative',
                detail: (allHidden ? '' : '• ' + HIDE + ': ẩn khỏi Creative Board và Build hàng loạt, JSON + thumbnail vẫn nằm trong creatives/. Hiện lại ở tab "Đã ẩn". Link riêng (QR) đã gửi vẫn chạy tới khi bấm Tắt link.\n') +
                    '• ' + DEL + ': xoá hẳn creatives/levels/<id>.json và thumbnail, không hoàn tác được.' +
                    (base.length ? '\n\nCreative gốc (' + base.join(', ') + ') không xoá hoàn toàn được.' : '') +
                    (active ? '\n\n' + active + ' đang áp dụng trong scene: active.json giữ nguyên.' : ''),
                buttons, default: buttons.length - 1, cancel: buttons.length - 1,
            });
            const pick = c ? buttons[c.response] : '';
            if (pick === HIDE) {
                const r = await req('board-hide', { project: this.project, ids, hidden: true });
                if (!r.ok) { this.toast('⚠ ' + r.error); return false; }
                for (const id of ids) this.sel.delete(id);
                this.toast('Đã xoá ' + r.n + ' creative khỏi board (file giữ nguyên, xem ở tab "Đã ẩn")');
                await this.reload(true);
                return r.n > 0;
            }
            if (pick !== DEL) return false;
            const sure = await Editor.Dialog.warn('Xoá hẳn ' + who + '? Không hoàn tác được.', { title: DEL, buttons: ['Xoá hẳn', 'Huỷ'], default: 1, cancel: 1 });
            if (!sure || sure.response !== 0) return false;
            const r = await req('board-delete', { project: this.project, ids });
            if (!r.ok) { this.toast('⚠ ' + r.error); return false; }
            for (const id of r.deleted) this.sel.delete(id);
            this.toast('🗑 Đã xoá hẳn ' + r.deleted.length + ' creative' + (r.skipped.length ? ' · bỏ qua ' + r.skipped.map((x) => x.id + ' (' + x.reason + ')').join(', ') : ''));
            await this.reload(true);
            return r.deleted.length > 0;
        },
        async unhide(ids) {
            if (!ids.length) return;
            const r = await req('board-hide', { project: this.project, ids, hidden: false });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            for (const id of ids) this.sel.delete(id);
            this.toast('↺ Đã đưa ' + r.n + ' creative trở lại board');
            await this.reload(true);
        },
        // ------------------------------------------------ hiện trên web, link riêng (QR)
        /** ids = null → mọi creative của board. */
        async setWeb(ids, show) {
            let r;
            try { r = await req('board-web', { project: this.project, ids: ids || [], all: !ids, show }); } catch (e) { r = { ok: false, error: this.oldExt(e) }; }
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.toast(show ? '🌐 Đã hiện ' + r.n + ' creative trên Board web' : '⊘ Đã ẩn ' + r.n + ' creative khỏi Board web');
            await this.reload(true);
            if (this.detailId && this.detail && this.detail.board) {
                if (!ids || ids.includes(this.detailId)) this.detail.board.webShown = show ? '1' : '';
                this.renderWebSwitch();
            }
        },
        async setWebAll(show) {
            const n = this.data.counts.all;
            const c = await Editor.Dialog.info((show ? 'Hiện' : 'Ẩn') + ' tất cả ' + n + ' creative ' + (show ? 'trên' : 'khỏi') + ' Board web?', { title: 'Board web', detail: 'Áp dụng cho mọi creative của board, kể cả creative không nằm trong trang / bộ lọc đang xem. Lựa chọn bật / tắt từng cái trước đó bị thay.' + (show ? '' : '\nLink riêng (QR) đã gửi vẫn chạy.'), buttons: [show ? 'Hiện tất cả' : 'Ẩn tất cả', 'Huỷ'], default: 0, cancel: 1 });
            if (c && c.response === 0) this.setWeb(null, show);
        },
        renderWebSwitch() {
            const b = (this.detail && this.detail.board) || {};
            this.$.dWeb.classList.toggle('on', !!b.webShown);
            this.$.dWeb.setAttribute('aria-checked', String(!!b.webShown));
            this.$.dWeb.classList.toggle('cf-hidden', !!b.hidden);
        },
        /** Panel mới nhưng main.js của extension còn bản cũ. */
        oldExt(e) { return 'Extension chưa nạp bản mới: khởi động lại Cocos Creator. (' + (e && e.message || e) + ')'; },
        /** action: 'open' | 'renew' | 'off' */
        async share(id, action) {
            const $ = this.$;
            let r;
            try { r = await req('board-share', { project: this.project, id, action }); } catch (e) { r = { ok: false, error: this.oldExt(e) }; }
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.sh = r;
            $.qName.textContent = r.id + ' · ' + r.name;
            $.qOn.classList.toggle('cf-hidden', !r.on);
            $.qOff.classList.toggle('cf-hidden', r.on);
            $.qStop.classList.toggle('cf-hidden', !r.on);
            $.qRenew.textContent = r.on ? '↻ Tạo lại link' : '＋ Tạo link mới';
            const old = $.qHost.value;
            $.qHost.innerHTML = r.links.map((l) => '<option value="' + esc(l.host) + '">' + esc(l.host) + '</option>').join('');
            if (r.links.some((l) => l.host === old)) $.qHost.value = old;
            $.qHost.classList.toggle('cf-hidden', r.links.length < 2);
            $.qNote.textContent = r.lan
                ? 'Điện thoại phải dùng cùng mạng Wi-Fi / LAN với máy này, và máy này đang mở project.' + (r.links.length > 1 ? ' Không mở được thì chọn địa chỉ khác ở trên.' : '')
                : '⚠ Máy này chưa có mạng LAN: link chỉ mở được trên chính máy này.';
            $.qAuto.checked = !!r.auto;
            this.renderShare();
            $.qmodal.classList.remove('cf-hidden');
            $.qmodal.focus();
            const it = ((this.data && this.data.items) || []).find((x) => x.id === id);
            if (it && it.share !== (r.on ? 'on' : 'off')) { it.share = r.on ? 'on' : 'off'; this.renderGrid(); }
        },
        renderShare() {
            const $ = this.$, l = this.sh.links.find((x) => x.host === $.qHost.value) || this.sh.links[0];
            $.qImg.innerHTML = l ? l.qr : '';
            $.qUrl.value = l ? l.url : '';
        },
        closeShare() { this.$.qmodal.classList.add('cf-hidden'); if (this.detailId) this.$.modal.focus(); },
        async copyShare() {
            const el = this.$.qUrl;
            el.focus(); el.select();
            let ok = false;
            try { await navigator.clipboard.writeText(el.value); ok = true; } catch (e) { try { ok = document.execCommand('copy'); } catch (x) { /* bỏ qua */ } }
            this.toast(ok ? 'Đã chép link của ' + this.sh.id : 'Không chép được: bôi đen link rồi Ctrl+C');
        },
        async shareRenew() {
            if (this.sh.on) {
                const c = await Editor.Dialog.info('Tạo lại link của ' + this.sh.id + '?', { title: 'Link riêng', detail: 'Link và QR đã gửi trước đó sẽ không mở được nữa.', buttons: ['Tạo lại', 'Huỷ'], default: 0, cancel: 1 });
                if (!c || c.response !== 0) return;
            }
            this.share(this.sh.id, 'renew');
        },
        async shareOff() {
            const c = await Editor.Dialog.info('Tắt link của ' + this.sh.id + '?', { title: 'Link riêng', detail: 'Người đã nhận link / QR sẽ không mở được nữa. Muốn gửi lại thì tạo link mới.', buttons: ['Tắt link', 'Huỷ'], default: 0, cancel: 1 });
            if (c && c.response === 0) this.share(this.sh.id, 'off');
        },
        async shoot(which) {
            const r = await req('board-render', { project: this.project, which });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            if (!r.n) { this.toast('Không có creative cần chụp'); return; }
            this.toast('Đang chụp ' + r.n + ' thumbnail…');
            this._taskRunning = true;
            this.pollTask();
        },
        async addScene() {
            let r;
            try { r = await req('board-add-scene', { project: this.project }); } catch (e) { r = { ok: false, error: this.oldExt(e) }; }
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.toast(r.added ? '＋ Đã thêm ' + r.id + ' (chạy theo scene). Đang chụp ảnh…' : 'Scene của nhánh này đã có trên board: ' + r.id);
            await this.reload(true);
            if (r.added) this.shoot([r.id]);
        },
        async play(id, auto) {
            this.toast((auto ? 'Đang mở tự chơi ' : 'Đang mở ') + id + '…');
            const r = await req('board-play', { project: this.project, id, auto: !!auto });
            if (!r.ok) this.toast('⚠ ' + r.error);
        },
        // ------------------------------------------------ build hàng loạt
        /** ids = null → tích sẵn bản đã duyệt mà chưa build / đã sửa sau build; mảng → tích đúng các id đó. */
        async openBatch(ids) {
            this.bt = { ids: ids && ids.length ? ids : null, show: ids || [], round: '', from: '', out: '', off: new Set(), res: null, outTouched: false, pattern: load().pattern || '', mode: load().batchMode === 'groups' ? 'groups' : 'single' };
            this.$.bmodal.classList.remove('cf-hidden');
            this.$.bmodal.focus();
            this.$.bOpenOut.classList.add('cf-hidden');
            const t = await req('board-task');
            this._lastBatch = t && t.kind === 'batch' ? t : null;
            await this.batchCheck();
        },
        closeBatch() { this.$.bmodal.classList.add('cf-hidden'); },
        async batchCheck() {
            const bt = this.bt;
            const seq = bt.seq = (bt.seq || 0) + 1;
            this.$.bRun.disabled = true;
            const r = await req('board-batch-check', { project: this.project, from: bt.from, ids: bt.ids, show: bt.show, round: bt.round, out: bt.outTouched ? bt.out : '', pattern: bt.pattern, mode: bt.mode });
            if (this.bt !== bt || seq !== bt.seq) return; // đã tích thêm / mở lại hộp trong lúc kiểm
            bt.res = r;
            if (!bt.ids) bt.ids = (r.ids || []).slice();
            if (r.from) bt.from = r.from;
            if (!bt.outTouched && r.out) bt.out = r.out;
            this.renderBatch();
        },
        /** Đổi lựa chọn creative: vẽ ngay, kiểm lại sau một nhịp (tích liên tiếp chỉ kiểm một lần). */
        batchPick(ids) {
            this.bt.ids = ids;
            this.$.bRun.disabled = true;
            clearTimeout(this._pickT);
            this._pickT = setTimeout(() => this.batchCheck(), 250);
        },
        batchChannels() {
            const r = this.bt.res || {};
            return (r.channels || []).filter((c) => !this.bt.off.has(c));
        },
        renderBatch() {
            const $ = this.$, bt = this.bt, r = bt.res || { errors: [], warnings: [] };
            const secs = [];
            const sceneMode = r.mode === 'scene';
            const groupsMode = !sceneMode && bt.mode === 'groups';
            const sz = r.size || { channels: [], groups: [], over: [] };
            const limOf = (ch) => (sz.channels.find((c) => c.channel === ch) || {}).limit || 0;
            if (sceneMode) secs.push('<div class="cf-muted cf-small"><b>Build theo scene.</b> Tool tự build Cocos (bằng CLI, trên bản copy project, editor vẫn mở được) với cấu hình Build panel. Mỗi scene chỉ build một lần rồi xuất ra mọi ver của scene đó (Có intro / Không intro / ra store sớm). Mỗi scene khoảng vài phút. Nhớ <b>lưu scene</b> trước khi build.</div>');
            else secs.push('<div class="seg bmode" id="bMode"><button data-v="single" class="' + (groupsMode ? '' : 'on') + '">Một bản build có sẵn (nhanh)</button><button data-v="groups" class="' + (groupsMode ? 'on' : '') + '">Tự build theo nhóm asset (tối ưu dung lượng)</button></div>' +
                '<div class="cf-muted cf-small">' + (groupsMode
                    ? 'Tool tự build Cocos (bằng CLI, trên bản copy project, editor vẫn mở được) với cấu hình Build panel. Mỗi nhóm một bản build, kho CreativeAssets chỉ giữ asset các creative trong nhóm cần, nên file nhẹ hơn. Mỗi nhóm khoảng 1–2 phút.'
                    : 'Dùng bản build có sẵn trong build/playable (Build panel bấm tay). Mọi file mang cả kho asset của mọi creative: cùng dung lượng với bản gốc.') + '</div>');
            // 1. creative
            const ids = r.ids || [];
            secs.push('<div class="sec"><h4>1 · Chọn creative để build</h4>' +
                pick.html({ rows: r.rows, picked: bt.ids || [], names: r.names, namesChannel: r.namesChannel, labels: true }) +
                ((r.skipped || []).length ? '<div class="warn-t cf-small">Bỏ qua: ' + r.skipped.map((x) => esc(x.id) + ' (' + esc(x.reason) + ')').join(' · ') + '</div>' : '') + '</div>');
            // 2. bản build gốc
            const cands = r.candidates || [];
            const opts = cands.map((c) => '<option value="' + esc(c.dir) + '"' + (c.dir === r.from ? ' selected' : '') + '>' + esc(c.dir) + ' · ' + c.files + ' file · ' + new Date(c.builtAt).toLocaleString() + '</option>');
            if (r.from && !cands.some((c) => c.dir === r.from)) opts.unshift('<option value="' + esc(r.from) + '" selected>' + esc(r.from) + '</option>');
            const files = r.files || [];
            const sizeCell = (ch, size, est) => { const lim = limOf(ch); const over = lim && size > lim; return '<td class="sz' + (over ? ' bad-t' : size > lim * 0.9 ? ' warn-t' : '') + '" title="' + (lim ? 'Giới hạn ' + mb(lim) : '') + '">' + (est ? '~' : '') + mb(size) + (lim ? ' / ' + mb(lim) : '') + (over ? ' ✖' : '') + '</td>'; };
            if (sceneMode) {
                const cfg = r.config;
                secs.push('<div class="sec"><h4>2 · Cấu hình build (từ Build panel)' + (cfg ? ' · Name ' + esc(cfg.name) : '') + '</h4>' +
                    (cfg ? '<div class="cf-small ' + (cfg.store.apple && cfg.store.google ? 'cf-muted' : 'warn-t') + '">Store link: iOS ' + (cfg.store.apple ? '✔' : '✖ trống') + ' · Android ' + (cfg.store.google ? '✔' : '✖ trống') + ' (sửa ở Build panel → playable-ads-builder)</div>' : '') +
                    '<table class="btbl">' + sz.channels.map((c) => '<tr><td><label><input type="checkbox" data-ch="' + esc(c.channel) + '"' + (bt.off.has(c.channel) ? '' : ' checked') + '> <b>' + esc(c.channel) + '</b></label></td><td class="cf-muted">.' + esc(c.ext) + '</td><td class="sz">tối đa ' + mb(c.limit) + '</td></tr>').join('') + '</table>' +
                    '<table class="btbl">' + (r.scenes || []).map((s, i) => '<tr><td><b>Lần build ' + (i + 1) + '</b></td><td class="cf-muted">' + esc(s.scene.replace(/^.*\//, '')) + ' → ' + s.ids.map(esc).join(', ') + '</td></tr>').join('') + '</table></div>');
            } else if (groupsMode) {
                const cfg = r.config;
                const est = {};
                for (const g of sz.groups) for (const [ch, v] of Object.entries(g.est || {})) est[ch] = Math.max(est[ch] || 0, v);
                secs.push('<div class="sec"><h4>2 · Cấu hình build (từ Build panel)' + (cfg ? ' · Name ' + esc(cfg.name) : '') + '</h4>' +
                    (cfg ? '<div class="cf-small ' + (cfg.store.apple || cfg.store.google ? 'cf-muted' : 'warn-t') + '">Store link: iOS ' + (cfg.store.apple ? '✔' : '✖ trống') + ' · Android ' + (cfg.store.google ? '✔' : '✖ trống') + ' (sửa ở Build panel → playable-ads-builder)</div>' : '') +
                    (sz.channels.length ? '<table class="btbl">' + sz.channels.map((c) => '<tr><td><label><input type="checkbox" data-ch="' + esc(c.channel) + '"' + (bt.off.has(c.channel) ? '' : ' checked') + '> <b>' + esc(c.channel) + '</b></label></td><td class="cf-muted">.' + esc(c.ext) + (c.size ? ' · bản 1 build: ' + mb(c.size) : '') + '</td>' + (est[c.channel] ? sizeCell(c.channel, est[c.channel], true) : '<td class="sz"></td>') + '</tr>').join('') + '</table>' : '') +
                    '<div class="cf-small cf-muted" style="margin-top:4px">Kế hoạch: <b>' + sz.groups.length + ' nhóm</b> (kho có ' + (sz.khoAssets || 0) + ' asset)' + (sz.exact ? '' : ' · ước tính thô (chưa có bản build để đo)') + '</div>' +
                    '<table class="btbl">' + sz.groups.map((g, i) => '<tr><td><b>Nhóm ' + (i + 1) + '</b></td><td class="cf-muted">' + g.ids.map(esc).join(', ') + ' · ' + g.assets + ' asset</td><td class="sz' + (g.over.length ? ' bad-t' : '') + '">~' + mb(g.max) + (g.over.length ? ' ✖ vượt ' + esc(g.over.join(', ')) : '') + '</td></tr>').join('') + '</table>' +
                    '<div class="cf-muted cf-small">Ước tính theo bản build gần nhất, file thật lệch vài %. Asset không có trong kho (scene dùng trực tiếp) luôn vào build. Nhớ <b>chơi thử</b> vài file sau khi build (Tools → Ply Preview).</div></div>');
            } else
            secs.push('<div class="sec"><h4>2 · Bản build gốc' + (r.builtAt ? ' · build lúc ' + new Date(r.builtAt).toLocaleString() : '') + '</h4>' +
                '<div class="cf-row"><select id="bFrom" class="grow" style="min-width:0">' + (opts.length ? opts.join('') : '<option value="">(chưa có bản build nào trong build/playable)</option>') + '</select><button id="bPick">Chọn thư mục…</button></div>' +
                (files.length ? '<table class="btbl">' + files.map((f) => '<tr><td><label><input type="checkbox" data-ch="' + esc(f.channel) + '"' + (bt.off.has(f.channel) ? '' : ' checked') + '> <b>' + esc(f.channel) + '</b></label></td><td class="cf-muted fname">' + esc(f.name) + '</td>' + sizeCell(f.channel, f.size) + '</tr>').join('') + '</table>' : '') +
                (sz.over.length ? '<div class="bmsg e"><span>✖ ' + sz.over.length + ' mạng vượt giới hạn dung lượng.' + (sz.groupsHint ? ' Build theo nhóm asset ước tính còn ~' + mb(sz.groupsHint) + '.' : '') + '</span><button data-bact="groups">Chuyển sang build theo nhóm</button></div>' : (sz.groupsHint && files.length && sz.groupsHint < Math.min(...files.map((f) => f.size)) * 0.9 ? '<div class="cf-small cf-muted">Mẹo: build theo nhóm asset ước tính còn ~' + mb(sz.groupsHint) + ' (bỏ asset creative không dùng).</div>' : '')) +
                '<ol class="bguide"><li><b>Build panel → Web Mobile</b>: Name, store link iOS / Android, chọn các mạng (chip), MD5 Cache tắt → <b>Build</b> (một lần).</li>' +
                '<li>Quay lại đây, <b>Kiểm lại</b> rồi bấm <b>Build</b>: mỗi creative × mỗi mạng ra một file.</li></ol></div>');
            // 3. kiểm tra
            const msgs = [];
            for (const e of r.errors || []) {
                let act = '';
                if (e.code === 'runtime') act = '<button data-bact="runtime">⤒ Cập nhật runtime</button>';
                else if (e.code === 'rebuild' || e.code === 'nobuild' || e.code === 'config') act = '<button data-bact="build">⚙ Mở Build panel</button>';
                msgs.push('<div class="bmsg e"><span>✖ ' + esc(e.msg) + '</span>' + act + '</div>');
            }
            for (const w of r.warnings || []) msgs.push('<div class="bmsg w"><span>⚠ ' + esc(w) + '</span></div>');
            if (r.ok && !(r.warnings || []).length) msgs.push('<div class="bmsg o"><span>✔ Sẵn sàng: ' + (groupsMode || sceneMode ? 'cấu hình build đủ, creative hợp lệ.' : 'bản gốc có CreativeLoader v2, creative hợp lệ.') + '</span></div>');
            secs.push('<div class="sec"><h4>3 · Kiểm tra</h4>' + msgs.join('') + '</div>');
            // 4. kết quả
            const chs = this.batchChannels();
            const n = ids.length * chs.length;
            secs.push('<div class="sec"><h4>4 · Kết quả · ' + n + ' file</h4>' +
                (sceneMode ? '' : '<div class="cf-row"><label class="cf-muted cf-small" style="white-space:nowrap" for="bRound">Đợt</label><input id="bRound" list="bRounds" value="' + esc(bt.round || r.round || '') + '" maxlength="40" style="width:120px" title="Mỗi đợt một thư mục. Creative chưa có đợt sẽ được xếp vào đợt này sau khi build xong"><datalist id="bRounds">' + (r.rounds || []).map((v) => '<option value="' + esc(v) + '">').join('') + '</datalist><span class="cf-muted cf-small">Mỗi đợt một thư mục, đợt khác giữ nguyên.</span></div>') +
                (r.existing ? '<div class="bmsg w"><span>' + esc(pick.existingText(r.existing)) + '</span></div>' : '') +
                '<div class="cf-row"><label class="cf-muted cf-small" style="white-space:nowrap">Mẫu tên file</label><input id="bPattern" class="grow" value="' + esc(bt.pattern || r.pattern || '') + '" placeholder="{kenh}_{ten}_{nhan}" title="Biến: {kenh} mạng · {ten} Name ở Build panel · {nhan} Tên khi build (trống = id) · {id} · {game}"><button id="bPatternReset" class="ghost" title="Về mẫu mặc định {kenh}_{ten}_{nhan}">↺</button></div>' +
                '<div class="cf-muted cf-small">Biến: <code>{kenh}</code> mạng · <code>{ten}</code> Name ở Build panel · <code>{nhan}</code> Tên khi build (trống = id) · <code>{id}</code> · <code>{game}</code>. Tên trùng nhau tự thêm <code>_&lt;id&gt;</code>; ký tự lạ / dấu tiếng Việt bị bỏ.</div>' +
                '<div class="cf-row"><input id="bOut" class="grow" value="' + esc(bt.out) + '" title="Thư mục kết quả"><button id="bPickOut">Chọn…</button></div>' +
                (sceneMode ? '<div class="cf-muted cf-small">Mỗi creative một thư mục, đủ ' + chs.length + ' mạng:' + ids.map((id) => '<br><code>' + esc((r.folders || {})[id] || id) + '/</code>').join('') + '<br>Build lại chỉ thay file của creative và mạng đang chọn, thư mục khác giữ nguyên.</div>' :
                '<div class="cf-muted cf-small">Mỗi mạng một thư mục: <code>&lt;thư mục&gt;/&lt;Mạng&gt;/&lt;tên theo mẫu&gt;.html | .zip</code>, kèm <code>pcf-batch.json</code> (danh sách creative, dung lượng).</div>') +
                '<div class="bprog cf-hidden" id="bProg"><div class="bar"><div class="fill" id="bFill"></div><span id="bTxt"></span></div><pre id="bLog"></pre></div></div>');
            const act = $.bBody.contains($.bBody.getRootNode().activeElement) ? $.bBody.getRootNode().activeElement : null;
            const focusSel = act && act.dataset ? (act.dataset.pick ? '[data-pick="' + act.dataset.pick + '"]' : act.dataset.quick !== undefined ? '[data-quick="' + act.dataset.quick + '"]' : '') : '';
            const keep = [$.bBody.scrollTop, ($.bBody.querySelector('.pk-wrap') || {}).scrollTop || 0];
            $.bBody.innerHTML = secs.join('');
            const wrap = $.bBody.querySelector('.pk-wrap');
            if (wrap) wrap.scrollTop = keep[1];
            $.bBody.scrollTop = keep[0];
            const back = focusSel && $.bBody.querySelector(focusSel);
            if (back) back.focus({ preventScroll: true });
            $.bRun.textContent = n ? (sceneMode ? 'Build ' + r.scenes.length + ' scene → ' : groupsMode ? 'Build ' + sz.groups.length + ' nhóm → ' : 'Build ') + ids.length + ' creative × ' + chs.length + ' mạng' : 'Build';
            $.bRun.disabled = !r.ok || !n || !!(this._lastBatch && this._lastBatch.running);
            if (this._lastBatch) this.renderBatchTask(this._lastBatch);
        },
        renderBatchTask(t) {
            this._lastBatch = t;
            const $ = this.$;
            if ($.bmodal.classList.contains('cf-hidden')) return;
            const box = $.bBody.querySelector('#bProg');
            if (!box) return;
            box.classList.remove('cf-hidden');
            const pct = t.total ? Math.round(t.done / t.total * 100) : 0;
            box.querySelector('#bFill').style.width = (t.running ? pct : 100) + '%';
            const el = t.startedAt ? ' · ' + Math.round((Date.now() - t.startedAt) / 1000) + ' s' : '';
            box.querySelector('#bTxt').textContent = t.running ? (t.phase ? t.phase + ' · ' : '') + t.done + '/' + t.total + ' file' + el : (t.error ? '⚠ ' + t.error : '✔ Xong ' + t.ok + '/' + t.total + ' file' + el);
            box.querySelector('#bLog').textContent = (t.log || []).join('\n');
            $.bStop.classList.toggle('cf-hidden', !t.running);
            $.bOpenOut.classList.toggle('cf-hidden', !!t.running || !t.out);
            const r = this.bt && this.bt.res;
            $.bRun.disabled = !!t.running || !(r && r.ok && r.ids.length && this.batchChannels().length);
        },
        async batchRun() {
            const bt = this.bt;
            const r = await req('board-batch-run', { project: this.project, from: bt.from, ids: bt.ids, round: bt.round || (bt.res && bt.res.round) || '', channels: this.batchChannels(), out: bt.outTouched ? bt.out : '', pattern: bt.pattern, mode: bt.mode });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.renderBatchTask({ kind: 'batch', running: true, total: r.total, done: 0, ok: 0, out: r.out, log: [] });
            const box = this.$.bBody.querySelector('#bProg');
            if (box) box.scrollIntoView({ block: 'nearest' });
            this._taskRunning = true;
            this.pollTask();
        },
        // ------------------------------------------------ sửa bằng prompt
        /** 'running' | 'queued' | '' */
        reviseOf(id) {
            const rv = (this.data && this.data.revise) || {};
            if (rv.running && rv.running.ids.includes(id)) return 'running';
            if ((rv.queue || []).some((x) => x.id === id)) return 'queued';
            return '';
        },
        /** Nhận trạng thái sửa mới (từ board-page hoặc board-revise-state): vẽ lại, poll tiếp, tải lại khi một job sửa xong. */
        onRevise(rv) {
            rv = rv || { queue: [], running: null, last: null };
            const prevBusy = !!this._revBusy;
            const busy = !!(rv.running || (rv.queue || []).length);
            const lastKey = rv.last ? rv.last.job + ':' + rv.last.endedAt : '';
            const finished = this._revLastKey !== undefined && lastKey && lastKey !== this._revLastKey;
            this._revLastKey = lastKey;
            this._revBusy = busy;
            if (this.data) this.data.revise = rv;
            if (this.detailId) this.renderRevise();
            clearTimeout(this._revT);
            if (busy) this._revT = setTimeout(async () => { try { const x = await req('board-revise-state', { project: this.project }); const before = JSON.stringify(((this.data || {}).revise || {}).queue || []) + !!(((this.data || {}).revise || {}).running); this.onRevise(x); const after = JSON.stringify(x.queue || []) + !!x.running; if (before !== after && !finished) this.renderGrid(); } catch (e) { /* bỏ qua */ } }, 2000);
            if (finished) {
                const l = rv.last;
                const res = l.results || {};
                const by = (o) => l.ids.filter((id) => (res[id] || { outcome: 'done' }).outcome === o);
                const msg = [];
                if (by('done').length) msg.push('✎ Đã sửa ' + by('done').join(', '));
                if (by('partial').length) msg.push('◐ Sửa một phần ' + by('partial').join(', '));
                if (by('none').length) msg.push('✖ Không sửa được ' + by('none').join(', ') + ' (giữ bản cũ)');
                this.toast(l.status === 'done' ? msg.join(' · ') + (l.ids.some((id) => (res[id] || {}).need_logic) ? ' · cần "Cho sửa logic": mở creative để chạy lại' : '') : '⚠ Sửa ' + l.ids.join(', ') + ' ' + (l.status === 'stopped' ? 'đã dừng' : 'lỗi: ' + (l.error || '')));
                const id = this.detailId;
                this.reload(true).then(() => { if (id && this.detailId === id) this.openDetail(id); });
            } else if (prevBusy !== busy && this.data) this.renderGrid();
        },
        renderRevise() {
            const $ = this.$, id = this.detailId, rv = (this.data && this.data.revise) || {};
            const b = (this.detail && this.detail.board) || {};
            const st = this.reviseOf(id);
            const q = (rv.queue || []).find((x) => x.id === id);
            $.dRevCancel.classList.toggle('cf-hidden', st !== 'queued');
            const real = (b.revisions || []).filter((x) => !x.reverted);
            $.dRevUndo.disabled = !real.length || st === 'running';
            $.dRevUndo.textContent = '↶ Hoàn tác' + (real.length ? ' (' + real.length + ')' : '');
            const notes = (this.detail && this.detail.id === id && this.detail.notes) || [];
            $.dRevGo.textContent = st === 'queued' ? '✎ Cập nhật yêu cầu' : st === 'running' ? '✎ Sửa tiếp sau lần này' : notes.length && !$.dRev.value.trim() ? '✎ Sửa theo góp ý (' + notes.length + ')' : '✎ Sửa';
            $.dNotes.classList.toggle('cf-hidden', !notes.length);
            $.dNotes.innerHTML = notes.length ? '<b class="warn-t">Góp ý chưa xử lý, AI sẽ nhận cùng yêu cầu bên dưới:</b>' + notes.map((n) => '<div>• <b>' + esc(n.by) + '</b> (' + SAID[n.status].toLowerCase() + '): ' + esc(n.note) + '</div>').join('') : '';
            $.dFixed.disabled = st === 'running';
            const lines = [];
            if (st === 'running') {
                const r = rv.running;
                lines.push('<div class="bar"><div class="fill" style="width:' + Math.round(r.percent || 0) + '%"></div><span>' + esc('Job ' + r.job + ' · ' + (r.phase || '') + (r.message ? ' · ' + r.message : '')) + '</span></div>');
                if ((r.log || []).length) lines.push('<div class="cf-muted" style="font-family:ui-monospace,Consolas,monospace;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(r.log[r.log.length - 1]) + '</div>');
            } else if (st === 'queued') {
                lines.push('<span class="warn-t">⏳ Đang chờ ' + (rv.busyOther || rv.running ? '(job khác đang chạy)' : '') + ': </span>' + esc(q.prompt));
            }
            // kết quả lần sửa gần nhất (AI báo): đã sửa / một phần / không sửa được, có cần logic không
            const lr = (b.revisions || [])[(b.revisions || []).length - 1];
            if (!st && lr && lr.outcome) {
                const lbl = { done: '✔ Đã sửa', partial: '◐ Sửa một phần', none: '✖ Không sửa được (đã giữ bản cũ)' }[lr.outcome] || lr.outcome;
                lines.push('<div class="revres ' + esc(lr.outcome) + '"><b>' + lbl + '</b> <span class="cf-muted">· ' + esc(new Date(lr.at).toLocaleString()) + '</span>' +
                    (lr.summary ? '<div>' + esc(lr.summary) + '</div>' : '') +
                    (lr.missing ? '<div class="cf-muted">Còn thiếu: ' + esc(lr.missing) + '</div>' : '') +
                    (lr.need_logic ? '<button class="primary" data-rev-logic="1" title="Gửi lại đúng yêu cầu này, cho AI sửa script gameplay (sau cờ feature, creative khác không đổi)">✎ Chạy lại với "Cho sửa logic"</button>' : '') + '</div>');
            }
            const others = (rv.queue || []).filter((x) => x.id !== id).map((x) => x.id);
            if (rv.running && !rv.running.ids.includes(id)) others.unshift(...rv.running.ids.map((x) => x + ' (đang sửa)'));
            if (others.length) lines.push('<span class="cf-muted">Hàng đợi sửa: ' + esc(others.join(', ')) + '</span>');
            $.dRevSt.innerHTML = lines.join('');
            $.dRevSt.classList.toggle('cf-hidden', !lines.length);
        },
        async reviseGo() {
            const $ = this.$, id = this.detailId;
            const prompt = $.dRev.value.trim();
            if (!prompt && !((this.detail && this.detail.notes) || []).length) { this.toast('Viết yêu cầu sửa trước'); $.dRev.focus(); return; }
            const r = await req('board-revise', { project: this.project, id, prompt, scope: $.dRevLogic.checked ? 'logic' : 'data', model: $.dRevModel.value, effort: $.dRevEffort.value });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            $.dRev.value = '';
            const drafts = this._revDraft || (this._revDraft = {}); delete drafts[id];
            this.toast(r.again ? '✎ ' + id + ' đang sửa: yêu cầu mới sẽ chạy ngay sau' : r.queued ? '✎ Đã xếp hàng sửa ' + id + ' (chạy khi job hiện tại xong)' : '✎ Bắt đầu sửa ' + id + '…');
            this._revLastKey = this._revLastKey || '';
            this.onRevise(r.revise);
            this.renderGrid();
        },
        async reviseUndo() {
            const id = this.detailId;
            const revs = ((this.detail && this.detail.board) || {}).revisions || [];
            const last = revs[revs.length - 1];
            if (!last) return;
            const c = await Editor.Dialog.info('Hoàn tác lần sửa gần nhất của ' + id + '?', { title: 'Hoàn tác', detail: 'Yêu cầu: ' + String(last.prompt || '').slice(0, 300) + '\n\nJSON, thumbnail và trạng thái duyệt trở về như trước lần sửa này.', buttons: ['Hoàn tác', 'Huỷ'], default: 0, cancel: 1 });
            if (!c || c.response !== 0) return;
            const r = await req('board-revise-undo', { project: this.project, id });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.toast('↶ Đã trả ' + id + ' về bản trước lần sửa');
            await this.reload(true);
            this.openDetail(id);
        },
        // ------------------------------------------------ chi tiết
        async openDetail(id) {
            const $ = this.$;
            // giữ bản nháp prompt sửa của từng creative khi chuyển qua lại
            const drafts = this._revDraft || (this._revDraft = {});
            if (this.detailId && this.detailId !== id) drafts[this.detailId] = $.dRev.value;
            if (this.detailId !== id) { $.dRev.value = drafts[id] || ''; $.dNote.value = ''; $.dFixNote.value = ''; }
            this.detailId = id;
            const r = await req('board-creative', { project: this.project, id });
            if (this.detailId !== id) return;
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.detail = r;
            const wasOpen = !$.modal.classList.contains('cf-hidden');
            $.modal.classList.remove('cf-hidden');
            if (!wasOpen || !$.modal.contains(document.activeElement)) $.modal.focus();
            $.dImg.src = r.thumbUrl || '';
            $.dImg.classList.toggle('cf-hidden', !r.thumbUrl);
            $.dNoImg.classList.toggle('cf-hidden', !!r.thumbUrl);
            const c = r.json, b = r.board || {}, st = r.status, op = r.opinions, mixed = st === 'mixed' || op.late.length > 0;
            $.dName.innerHTML = esc(c.name || id) + ' <span class="pill ' + st + '">' + STATUS[st].label + '</span>' + (r.baseline ? ' <span class="pill info">Gốc</span>' : '') + (r.active ? ' <span class="pill info">Đang dùng</span>' : '');
            $.dSub.textContent = id + (c.base ? ' · dựa trên ' + c.base : '') + ((c.source && c.source.job) ? ' · ' + c.source.job : '') + (c.created ? ' · ' + new Date(c.created).toLocaleString() : '');
            // đã duyệt → nút thành "Bỏ duyệt" (về Chờ duyệt)
            const undo = st === 'approved' && !op.late.length;
            $.dOk.innerHTML = (undo ? '↺ Bỏ duyệt' : st === 'done' ? '↺ Mở lại' : st === 'approved' ? '✔ Giữ duyệt' : mixed ? '✔ Chốt duyệt' : '✔ Duyệt') + ' <span class="k">A</span>';
            $.dOk.classList.toggle('ok', !undo && st !== 'done');
            $.dOk.classList.toggle('ghost', undo || st === 'done');
            $.dNo.innerHTML = (st === 'rejected' && op.late.length ? '✖ Giữ loại' : mixed ? '✖ Chốt loại' : '✖ Loại') + ' <span class="k">R</span>';
            $.dNo.disabled = st === 'rejected' && !op.late.length;
            $.dDone.disabled = st === 'done';
            $.dLabel.value = b.label || '';
            $.dUnhide.classList.toggle('cf-hidden', !b.hidden);
            this.renderWebSwitch();
            const rv = b.review || {};
            const secs = [];
            const fb = Array.isArray(b.feedback) ? b.feedback : [];
            if (fb.length) {
                const left = fb.filter((f) => !f.done).length;
                const fbDir = encodeURI('file:///' + r.file.replace(/\\/g, '/').replace(/levels\/[^/]+$/, 'feedback/' + id + '/')).replace(/#/g, '%23');
                // việc chưa sửa lên trước, mới nhất lên trước
                const rows = fb.map((f, i) => ({ f, i })).sort((x, y) => (!!x.f.done - !!y.f.done) || (y.i - x.i));
                secs.push('<div class="sec"><h4>💬 Feedback từ người xem · ' + (left ? '<span class="warn-t">' + left + ' chưa sửa</span>' : '<span class="ok-t">đã sửa hết</span>') + ' / ' + fb.length + '</h4>' + rows.map(({ f, i }) =>
                    '<div style="display:flex;gap:10px;align-items:flex-start;margin-top:8px;padding-top:8px;border-top:1px solid var(--line)"><div style="flex:1;min-width:0' + (f.done ? ';opacity:.6' : '') + '"><b>' + esc(f.by) + '</b> <span class="cf-muted">' + esc(new Date(f.at).toLocaleString()) + '</span>' +
                    (f.done ? ' <span class="ok-t">✓ Đã sửa ' + esc(new Date(f.done).toLocaleString()) + '</span>' : '') + '<div style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(f.text) + '</div>' +
                    ((f.images || []).length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' + f.images.map((n) => '<img data-fbimg title="Bấm để phóng to / thu nhỏ" style="height:120px;max-width:100%;border-radius:6px;cursor:zoom-in" src="' + esc(fbDir + encodeURIComponent(n)) + '">').join('') + '</div>' : '') + '</div>' +
                    '<button data-fbdone="' + i + '" class="' + (f.done ? 'ghost' : 'ok') + '" title="' + (f.done ? 'Chưa ổn: đưa về chưa sửa' : 'Đánh dấu góp ý này đã sửa xong') + '">' + (f.done ? '↺ Mở lại' : '✓ Sửa xong') + '</button></div>').join('') + '</div>');
            }
            const wait = op.decision ? [] : op.waiting, no = op.votes.filter((v) => v.status === 'rejected').map((v) => v.by).join(', ');
            if (op.votes.length || wait.length) secs.push('<div class="sec"><h4>Ý kiến người duyệt · ' + (op.votes.length + wait.length) + '</h4><ul>' + op.votes.map((v) => '<li><b class="' + SAID_TONE[v.status] + '">' + (v.status === 'approved' ? '✓ ' : '✕ ') + esc(v.by) + '</b>' + (op.late.some((x) => x.by === v.by) ? ' <span class="warn-t">· gửi sau khi bạn quyết</span>' : '') + (v.note ? ': ' + esc(v.note) : '') + '</li>').join('') +
                wait.map((v) => '<li><b class="warn-t">↻ ' + esc(v.by) + '</b> cần xem lại' + ' <span class="cf-muted">(bản trước: ' + SAID[v.status].toLowerCase() + (v.note ? ', ' + esc(v.note) : '') + ')</span>' + '</li>').join('') + '</ul>' +
                (st === 'mixed' ? '<div class="warn-t">Còn ' + esc(no) + ' loại nên chưa build được. Sửa theo góp ý, hoặc bấm Chốt duyệt / Chốt loại để quyết luôn.</div>' : wait.length && st === 'pending' ? '<div class="warn-t">Đã sửa, đang chờ mọi người xem lại. Ai quên thì bạn bấm Duyệt để build luôn.</div>' : op.late.length ? '<div class="warn-t">Có người chọn khác sau khi bạn quyết. Bản này vẫn theo bạn. Bấm Giữ để tắt nhắc, hoặc đổi.</div>' : '') + '</div>');
            if (r.history.length) secs.push('<div class="sec his"><h4>Lịch sử góp ý · ' + r.history.length + '</h4><ul>' + r.history.slice().reverse().map((e) => '<li>' + esc(new Date(e.at).toLocaleString()) + ' · <b>' + esc(e.by) + '</b> · <b class="' + (SAID_TONE[e.status] || '') + '">' + esc(SAID[e.status] || e.status) + '</b>' + (e.old ? ' <span class="cf-muted">· bản cũ</span>' : '') + (e.open ? ' <span class="warn-t">· chưa xử lý</span>' : '') + (e.note ? '<div class="n">' + esc(e.note) + '</div>' : '') + '</li>').join('') + '</ul></div>');
            if (b.score != null || rv.summary) {
                secs.push('<div class="sec"><h4>Đánh giá AI' + (b.score != null ? ' · <span class="' + (b.score >= 80 ? 'ok-t' : b.score >= 60 ? 'warn-t' : 'bad-t') + '">' + b.score + '/100</span>' : '') + (rv.verdict ? ' · ' + (rv.verdict === 'pass' ? '<span class="ok-t">đạt</span>' : '<span class="bad-t">chưa đạt</span>') : '') + '</h4>' +
                    '<div class="kv">' + (rv.prompt_match != null ? '<span>Khớp yêu cầu</span><span>' + rv.prompt_match + '%</span>' : '') + (rv.rules_ok != null ? '<span>Giữ luật cốt lõi</span><span>' + (rv.rules_ok ? '<span class="ok-t">có</span>' : '<span class="bad-t">không</span>') + '</span>' : '') + (rv.playable != null ? '<span>Chơi được</span><span>' + (rv.playable ? '<span class="ok-t">có</span>' : '<span class="bad-t">không</span>') + '</span>' : '') + '</div>' +
                    (rv.summary ? '<div>' + esc(rv.summary) + '</div>' : '') +
                    ((rv.issues || []).length ? '<ul>' + rv.issues.map((i) => '<li class="sev-' + esc(i.severity) + '">[' + esc(i.severity) + '] ' + esc(i.description) + (i.fix_hint ? ' <span class="cf-muted">→ ' + esc(i.fix_hint) + '</span>' : '') + '</li>').join('') + '</ul>' : '') + '</div>');
            }
            const v = r.validation || { errors: [], warnings: [] };
            if (b.error || v.errors.length || v.warnings.length) {
                secs.push('<div class="sec"><h4>Kiểm tra JSON / chạy thử</h4>' + (b.error ? '<div class="warn-t">⚠ ' + esc(b.error) + '</div>' : '') +
                    (v.errors.length ? '<ul>' + v.errors.map((e) => '<li class="bad-t">' + esc(e) + '</li>').join('') + '</ul>' : '') +
                    (v.warnings.length ? '<ul>' + v.warnings.map((e) => '<li class="cf-muted">' + esc(e) + '</li>').join('') + '</ul>' : '') + '</div>');
            }
            const sum = [];
            if (c.tags && c.tags.length) sum.push('<span>Tag</span><span>' + c.tags.map(esc).join(', ') + '</span>');
            if (c.params) sum.push('<span>Tham số</span><span>' + Object.entries(c.params).map(([k, o]) => esc(k) + ': ' + Object.entries(o || {}).map(([a, x]) => esc(a) + '=' + esc(JSON.stringify(x))).join(', ')).join(' · ') + '</span>');
            if (c.skin) sum.push('<span>Skin</span><span>' + Object.entries(c.skin).map(([k, o]) => esc(k) + ' → ' + esc(Object.entries(o || {}).map(([a, x]) => a + ' ' + (typeof x === 'string' ? x : JSON.stringify(x))).join(', '))).join(' · ') + '</span>');
            if (c.features) sum.push('<span>Feature</span><span>' + Object.entries(c.features).map(([k, x]) => esc(k) + '=' + esc(JSON.stringify(x))).join(', ') + '</span>');
            if (c.palette) sum.push('<span>Màu</span><span>' + Object.entries(c.palette).map(([k, x]) => '<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:' + esc(x) + ';vertical-align:middle"></span> ' + esc(k)).join('&nbsp; ') + '</span>');
            if (sum.length) secs.push('<div class="sec"><h4>Thay đổi so với gốc</h4><div class="kv">' + sum.join('') + '</div></div>');
            const revs = b.revisions || [];
            if (revs.length) secs.push('<div class="sec"><h4>Lịch sử sửa bằng prompt · ' + revs.length + '</h4><ul>' + revs.slice().reverse().map((x) => '<li>' + esc(new Date(x.at).toLocaleString()) + ' · ' + esc(x.job || '') + (x.outcome ? ' · <b class="' + (x.outcome === 'done' ? 'ok-t' : x.outcome === 'partial' ? 'warn-t' : 'bad-t') + '">' + ({ done: 'đã sửa', partial: 'một phần', none: 'không đổi' }[x.outcome] || esc(x.outcome)) + '</b>' : '') + ': <span style="white-space:pre-wrap">' + esc(x.prompt || '') + '</span>' + (x.summary ? '<div class="cf-muted">→ ' + esc(x.summary) + '</div>' : '') + '</li>').join('') + '</ul></div>');
            if (c.notes) secs.push('<div class="sec"><h4>Ghi chú của AI</h4><div>' + esc(c.notes) + '</div></div>');
            if (c.source && c.source.prompt) secs.push('<div class="sec"><h4>Yêu cầu của job</h4><div style="white-space:pre-wrap">' + esc(c.source.prompt) + '</div></div>');
            secs.push('<div class="sec"><details><summary>JSON</summary><pre style="margin-top:6px">' + esc(JSON.stringify(c, null, 2)) + '</pre></details></div>');
            $.dBody.innerHTML = secs.join('');
            $.dBody.scrollTop = 0;
            this.renderRevise();
        },
        closeDetail() {
            const drafts = this._revDraft || (this._revDraft = {});
            if (this.detailId) drafts[this.detailId] = this.$.dRev.value;
            this.$.modal.classList.add('cf-hidden'); this.detailId = '';
        },
        stepDetail(d) {
            const items = this.data.items, i = items.findIndex((x) => x.id === this.detailId);
            const n = items[i + d];
            if (n) this.openDetail(n.id);
        },
        async detailRemove() {
            const id = this.detailId;
            const items = this.data.items, i = items.findIndex((x) => x.id === id);
            const next = (items[i + 1] || items[i - 1] || {}).id;
            if (!(await this.removeCreatives([id]))) return;
            if (next && this.data.items.some((x) => x.id === next)) this.openDetail(next);
            else this.closeDetail();
        },
        async toggleApprove() {
            const d = this.detail || {}, st = d.status || 'pending';
            if (st !== 'approved' || d.opinions.late.length) return this.detailStatus('approved');
            // bỏ duyệt: ở lại creative này, không nhảy sang cái kế tiếp
            const id = this.detailId;
            await this.setStatus([id], 'pending');
            if (this.data.items.some((x) => x.id === id)) this.openDetail(id); else this.closeDetail();
        },
        async detailStatus(status) {
            const id = this.detailId;
            const items = this.data.items, i = items.findIndex((x) => x.id === id);
            const next = (items[i + 1] || items[i - 1] || {}).id;
            await this.setStatus([id], status);
            // duyệt nhanh: sang creative kế tiếp của trang
            const still = this.data.items.some((x) => x.id === id);
            if (next && this.data.items.some((x) => x.id === next)) this.openDetail(next);
            else if (still) this.openDetail(id);
            else this.closeDetail();
        },
    },
    ready() {
        const $ = this.$;
        const v = load();
        this.status = v.status || 'all';
        this.zoom = v.zoom || 'm';
        if (v.sort) $.sort.value = v.sort;
        if (v.size) $.size.value = v.size;
        this.sel = new Set();
        this.page = 1;
        const setZoom = (z) => { this.zoom = z; $.grid.className = 'grid z' + z; for (const b of $.zoom.querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === z); };
        setZoom(this.zoom);

        $.tabs.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; this.status = b.dataset.s; this.page = 1; this.sel.clear(); this.persist(); this.reload(); });
        $.q.addEventListener('input', () => { clearTimeout(this._qT); this._qT = setTimeout(() => { this.page = 1; this.reload(); }, 250); });
        for (const k of ['job', 'round', 'fbuild', 'sort', 'size']) $[k].addEventListener('change', () => { this.page = 1; this.persist(); this.reload(); });
        $.zoom.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { setZoom(b.dataset.v); this.persist(); } });
        $.pager.addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (!b || b.disabled) return; this.page = +b.dataset.p; this.reload(true); $.grid.scrollIntoView(); });
        $.grid.addEventListener('click', (e) => {
            const card = e.target.closest('.card'); if (!card) return;
            const id = card.dataset.id;
            const actEl = e.target.closest('[data-act]');
            const act = actEl ? actEl.dataset.act : '';
            if (act === 'sel' || (e.ctrlKey || e.metaKey || e.shiftKey)) {
                // Shift: cả dãy từ thẻ bấm lần trước tới thẻ này, kể cả khi hai thẻ ở hai trang khác nhau
                const order = this.data.ids, on = !this.sel.has(id), a = order.indexOf(this._lastSel), b = order.indexOf(id);
                for (const x of e.shiftKey && a >= 0 && b >= 0 ? order.slice(Math.min(a, b), Math.max(a, b) + 1) : [id]) { if (on) this.sel.add(x); else this.sel.delete(x); }
                this._lastSel = id;
                for (const c of $.grid.querySelectorAll('.card')) { const s = this.sel.has(c.dataset.id); c.classList.toggle('sel', s); c.querySelector('.check').textContent = s ? '✓' : ''; }
                this.renderSel();
                return;
            }
            if (act === 'approved' || act === 'rejected' || act === 'done') this.setStatus([id], act);
            else if (act === 'unapprove') this.setStatus([id], 'pending');
            else if (act === 'web') this.setWeb([id], actEl.getAttribute('aria-checked') !== 'true');
            else if (act === 'build') this.openBatch([id]);
            else if (act === 'share') this.share(id, 'open');
            else if (act === 'play') this.play(id);
            else if (act === 'auto') this.play(id, true);
            else if (act === 'del') this.removeCreatives([id]);
            else if (act === 'unhide') this.unhide([id]);
            else if (act === 'open') this.openDetail(id);
        });
        $.selOk.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.setStatus(ids, 'approved'); });
        $.selDone.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.setStatus(ids, 'done'); });
        $.selNo.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.setStatus(ids, 'rejected'); });
        $.selPending.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.setStatus(ids, 'pending'); });
        $.selNotes.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.reviseNotes(ids); });
        $.selFixed.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.markFixed(ids, '', this.data.now); });
        $.selShoot.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.renderGrid(); this.shoot(ids); });
        $.selBatch.addEventListener('click', () => this.openBatch([...this.sel]));
        const doRound = async () => {
            const ids = [...this.sel];
            const r = await req('board-round', { project: this.project, ids, round: $.selRound.value.trim() });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            this.toast(r.round ? 'Đã xếp ' + ids.length + ' creative vào đợt ' + r.round : 'Đã bỏ đợt của ' + ids.length + ' creative');
            this.sel.clear(); $.selRound.value = '';
            this.reload(true);
        };
        $.selRoundGo.addEventListener('click', doRound);
        $.selRound.addEventListener('keydown', (e) => { if (e.key === 'Enter') doRound(); });
        $.selDel.addEventListener('click', () => this.removeCreatives([...this.sel]));
        $.selUnhide.addEventListener('click', () => this.unhide([...this.sel]));
        $.batch.addEventListener('click', () => this.openBatch(null));
        // hiện trên web, link riêng (QR)
        $.selWebOn.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.setWeb(ids, true); });
        $.selWebOff.addEventListener('click', () => { const ids = [...this.sel]; this.sel.clear(); this.setWeb(ids, false); });
        $.webAll.addEventListener('click', () => this.setWebAll(true));
        $.webNone.addEventListener('click', () => this.setWebAll(false));
        $.dWeb.addEventListener('click', () => this.setWeb([this.detailId], !((this.detail && this.detail.board) || {}).webShown));
        $.dShare.addEventListener('click', () => this.share(this.detailId, 'open'));
        $.qClose.addEventListener('click', () => this.closeShare());
        $.qmodal.addEventListener('click', (e) => { if (e.target === $.qmodal) this.closeShare(); });
        $.qmodal.tabIndex = -1;
        $.qmodal.addEventListener('keydown', (e) => { if (e.key === 'Escape') { this.closeShare(); e.preventDefault(); } });
        $.qHost.addEventListener('change', () => this.renderShare());
        $.qCopy.addEventListener('click', () => this.copyShare());
        $.qAuto.addEventListener('change', () => { if (this.sh) this.share(this.sh.id, $.qAuto.checked ? 'auto-on' : 'auto-off'); });
        $.qRenew.addEventListener('click', () => this.shareRenew());
        $.qStop.addEventListener('click', () => this.shareOff());
        // build hàng loạt
        $.bClose.addEventListener('click', () => this.closeBatch());
        $.bmodal.addEventListener('click', (e) => { if (e.target === $.bmodal) this.closeBatch(); });
        $.bmodal.tabIndex = -1;
        $.bmodal.addEventListener('keydown', (e) => { if (e.key === 'Escape') { this.closeBatch(); e.preventDefault(); } });
        $.bRecheck.addEventListener('click', () => this.batchCheck());
        $.bBuildPanel.addEventListener('click', () => req('open-build-panel'));
        $.bRun.addEventListener('click', () => this.batchRun());
        $.bStop.addEventListener('click', () => req('board-batch-stop'));
        $.bOpenOut.addEventListener('click', () => { const o = (this._lastBatch && this._lastBatch.out) || (this.bt && this.bt.out); if (o) req('open-path', o); });
        $.bBody.addEventListener('change', (e) => {
            const el = e.target;
            if (el.id === 'bFrom') { this.bt.from = el.value; this.batchCheck(); }
            else if (el.id === 'bPattern') { this.bt.pattern = el.value.trim(); save(Object.assign(load(), { pattern: this.bt.pattern })); this.batchCheck(); }
            else if (el.dataset && el.dataset.label) {
                req('board-label', { project: this.project, id: el.dataset.label, label: el.value }).then((r) => {
                    if (!r.ok) { this.toast('⚠ ' + r.error); return; }
                    const it = ((this.data && this.data.items) || []).find((x) => x.id === el.dataset.label); if (it) it.label = r.label;
                    this.batchCheck(); this.renderGrid();
                });
            }
            else if (el.dataset && el.dataset.pick) {
                const id = el.dataset.pick, ids = pick.toggle(this.bt.res.rows, this.bt.ids || [], id, el.checked, this._shift ? this.bt.last : '');
                this.bt.last = id;
                for (const x of $.bBody.querySelectorAll('[data-pick]')) { x.checked = ids.includes(x.dataset.pick); x.closest('tr').classList.toggle('on', x.checked); }
                this.batchPick(ids);
            }
            else if (el.id === 'bRound') { this.bt.round = el.value.trim(); this.batchCheck(); }
            else if (el.id === 'bOut') { this.bt.out = el.value.trim(); this.bt.outTouched = !!this.bt.out; this.batchCheck(); }
            else if (el.dataset && el.dataset.ch) { if (el.checked) this.bt.off.delete(el.dataset.ch); else this.bt.off.add(el.dataset.ch); this.renderBatch(); }
        });
        $.bBody.addEventListener('click', async (e) => {
            if (e.target.dataset && e.target.dataset.pick) { this._shift = e.shiftKey; return; } // sự kiện change (không có shiftKey) chạy ngay sau
            const b = e.target.closest('button'); if (!b) return;
            const setMode = (m) => { this.bt.mode = m; save(Object.assign(load(), { batchMode: m })); this.batchCheck(); };
            if (b.closest('#bMode') && b.dataset.v) { setMode(b.dataset.v); return; }
            if (b.dataset.bact === 'groups') { setMode('groups'); return; }
            if (b.dataset.quick !== undefined) {
                const q = pick.quick(this.bt.res.rows).find((x) => x.key === b.dataset.quick);
                if (q) { this.bt.ids = q.ids; this.batchCheck(); }
                return;
            }
            if (b.dataset.mark) {
                const on = b.dataset.mark === 'on', round = this.bt.round || this.bt.res.round;
                const r = await req('board-mark-built', { project: this.project, ids: this.bt.ids, on, round });
                this.toast(r.ok ? (on ? '📦 Đã đánh dấu ' + r.n + ' creative là đã build' + (round ? ' (đợt ' + round + ')' : '') : 'Đã bỏ đánh dấu ' + r.n + ' creative') : '⚠ ' + r.error);
                if (r.ok) { this.bt.ids = null; this.bt.round = ''; await this.batchCheck(); this.reload(true); }
                return;
            }
            if (b.id === 'bPatternReset') { this.bt.pattern = ''; save(Object.assign(load(), { pattern: '' })); this.batchCheck(); return; }
            if (b.id === 'bPick' || b.id === 'bPickOut') {
                const isFrom = b.id === 'bPick';
                const r = await Editor.Dialog.select({ title: isFrom ? 'Thư mục bản build playable (có <Kênh>_<Tên>.html / .zip)' : 'Thư mục kết quả', path: (isFrom ? this.bt.from : this.bt.out) || this.project, type: 'directory' });
                const f = r && !r.canceled && r.filePaths && r.filePaths[0];
                if (!f) return;
                if (isFrom) this.bt.from = f; else { this.bt.out = f; this.bt.outTouched = true; }
                this.batchCheck();
            } else if (b.dataset.bact === 'runtime') {
                const c = await Editor.Dialog.info('Chép runtime Creative mới (CreativeLoader v2: nhận JSON creative ở bản release) vào assets/7.Scripts/Creative?\nScene và creative không đổi. Sau đó cần Build lại một lần ở Build panel.', { buttons: ['Cập nhật', 'Huỷ'], default: 0, cancel: 1 });
                if (!c || c.response !== 0) return;
                const r = await req('board-update-runtime', { project: this.project });
                this.toast(r.ok ? (r.written.length ? '⤒ Đã cập nhật ' + r.written.length + ' file runtime: Build lại một lần ở Build panel' : 'Runtime đã mới nhất') : '⚠ ' + r.error);
                this.batchCheck();
            } else if (b.dataset.bact === 'build') req('open-build-panel');
        });
        $.selAll.addEventListener('click', () => { for (const it of this.data.items) this.sel.add(it.id); this.renderGrid(); });
        $.selEvery.addEventListener('click', () => { for (const id of this.data.ids) this.sel.add(id); this.renderGrid(); });
        $.selNone.addEventListener('click', () => { this.sel.clear(); this.renderGrid(); });
        $.refresh.addEventListener('click', () => this.reload(true));
        $.web.addEventListener('click', () => Editor.Message.request(PKG, 'open-web-board'));
        $.shootMissing.addEventListener('click', () => this.shoot('missing'));
        $.shootAll.addEventListener('click', () => this.shoot('all'));
        $.factory.addEventListener('click', () => Editor.Message.send(PKG, 'open-panel'));
        $.trash.addEventListener('click', async () => {
            const n = this.data.counts.rejected;
            const c = await Editor.Dialog.info('Chuyển ' + n + ' creative bị loại (JSON + thumbnail) vào creatives/_trash/?\nVẫn khôi phục được bằng cách chép ngược lại.', { buttons: ['Dọn', 'Huỷ'], default: 0, cancel: 1 });
            if (!c || c.response !== 0) return;
            const r = await req('board-trash', { project: this.project });
            this.toast(r.ok ? 'Đã dọn ' + r.moved + ' creative' : '⚠ ' + r.error);
            this.reload();
        });
        // chi tiết
        $.dClose.addEventListener('click', () => this.closeDetail());
        $.modal.addEventListener('click', (e) => { if (e.target === $.modal) this.closeDetail(); });
        $.dPrev.addEventListener('click', () => this.stepDetail(-1));
        $.dNext.addEventListener('click', () => this.stepDetail(1));
        $.dOk.addEventListener('click', () => this.toggleApprove());
        $.dDone.addEventListener('click', () => this.detailStatus('done'));
        $.dNo.addEventListener('click', () => this.detailStatus('rejected'));
        $.dPlay.addEventListener('click', () => this.play(this.detailId));
        $.dAuto.addEventListener('click', () => this.play(this.detailId, true));
        $.addScene.addEventListener('click', () => this.addScene());
        $.dApply.addEventListener('click', async () => {
            const r = await req('board-apply', { project: this.project, id: this.detailId });
            this.toast(r.ok ? '⤓ Đã áp dụng ' + this.detailId + ' vào active.json: Build như thường để xuất playable' : '⚠ ' + r.error);
            if (r.ok) this.reload(true).then(() => this.openDetail(this.detailId));
        });
        $.dVariant.addEventListener('click', async () => {
            await req('set-prefill', { baseOn: this.detailId });
            Editor.Message.send(PKG, 'open-panel');
            this.toast('Creative Factory: "Dựa trên" = ' + this.detailId + '. Viết yêu cầu biến thể rồi bấm Tạo.');
        });
        $.dDel.addEventListener('click', () => this.detailRemove());
        // sửa bằng prompt
        $.dRevModel.innerHTML = [['', 'Model như job trước'], ['claude-sonnet-5-5', 'Sonnet 5.5'], ['claude-opus-5-5', 'Opus 5.5'], ['claude-fable-5-2', 'Fable 5.2'], ['claude-haiku-5-5', 'Haiku 5.5']].map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('');
        $.dRevEffort.innerHTML = [['', 'Effort như job trước'], ['low', 'low'], ['medium', 'medium'], ['high', 'high'], ['xhigh', 'xhigh'], ['max', 'max']].map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('');
        if (v.revModel != null) $.dRevModel.value = v.revModel;
        if (v.revEffort != null) $.dRevEffort.value = v.revEffort;
        for (const k of ['dRevModel', 'dRevEffort']) $[k].addEventListener('change', () => this.persist());
        $.dRevGo.addEventListener('click', () => this.reviseGo());
        $.dRevUndo.addEventListener('click', () => this.reviseUndo());
        $.dRevCancel.addEventListener('click', async () => { const r = await req('board-revise-cancel', { project: this.project, id: this.detailId }); this.onRevise(r.revise); this.renderGrid(); this.toast('Đã bỏ ' + this.detailId + ' khỏi hàng đợi sửa'); });
        $.dRev.addEventListener('input', () => this.renderRevise());
        $.dFixed.addEventListener('click', async () => {
            const id = this.detailId;
            if (!(await this.markFixed([id], $.dFixNote.value.trim(), this.detail && this.detail.now)) || this.detailId !== id) return;
            $.dFixNote.value = '';
            this.openDetail(id);
        });
        $.dRevSt.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-rev-logic]'); if (!btn) return;
            const revs = ((this.detail && this.detail.board) || {}).revisions || [];
            const lr = revs[revs.length - 1];
            if (!lr) return;
            $.dRev.value = lr.prompt || '';
            $.dRevLogic.checked = true;
            await this.reviseGo();
        });
        $.dRev.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.reviseGo(); } });
        $.dUnhide.addEventListener('click', async () => { const id = this.detailId; await this.unhide([id]); this.openDetail(id); });
        $.dFile.addEventListener('click', () => this.detail && req('open-path', this.detail.file));
        $.dLabel.addEventListener('change', async () => {
            const id = this.detailId;
            const r = await req('board-label', { project: this.project, id, label: $.dLabel.value });
            if (!r.ok) { this.toast('⚠ ' + r.error); return; }
            $.dLabel.value = r.label;
            if (this.detail && this.detail.board) this.detail.board.label = r.label;
            const it = ((this.data && this.data.items) || []).find((x) => x.id === id); if (it) it.label = r.label;
            this.renderGrid();
            this.toast(r.label ? 'Tên khi build của ' + id + ': ' + r.label : 'Đã xoá tên khi build của ' + id + ' (dùng id)');
        });
        $.dBody.addEventListener('click', async (e) => {
            const im = e.target.closest('[data-fbimg]');
            if (im) { const big = im.style.height === 'auto'; im.style.height = big ? '120px' : 'auto'; im.style.cursor = big ? 'zoom-in' : 'zoom-out'; return; }
            const el = e.target.closest('[data-fbdone]');
            if (!el || !this.detail) return;
            const id = this.detailId, f = ((this.detail.board || {}).feedback || [])[+el.dataset.fbdone];
            if (!f) return;
            el.disabled = true;
            const r = await req('board-feedback-done', { project: this.project, id, at: f.at, by: f.by, done: !f.done });
            if (!r || !r.ok) { this.toast((r && r.error) || 'Không lưu được'); el.disabled = false; return; }
            this.toast(f.done ? '↺ Đã đưa góp ý về chưa sửa' : '✓ Đã đánh dấu sửa xong');
            this.reload(true);
            if (this.detailId === id) this.openDetail(id);
        });
        $.dNote.addEventListener('change', () => this.saveNote());
        $.modal.tabIndex = -1;
        $.modal.addEventListener('keydown', (e) => {
            if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
            if (e.key === 'Escape') this.closeDetail();
            else if (e.key === 'ArrowLeft') this.stepDetail(-1);
            else if (e.key === 'ArrowRight') this.stepDetail(1);
            else if (e.key === 'a' || e.key === 'A') this.toggleApprove();
            else if (e.key === 'r' || e.key === 'R') this.detailStatus('rejected');
            else if (e.key === 'd' || e.key === 'D') { if (!$.dDone.disabled) this.detailStatus('done'); }
            else if (e.key === 'Delete') this.detailRemove();
            else return;
            e.preventDefault();
        });
        this.reload();
        // tự làm mới khi job AI đang chạy (creative mới xuất hiện dần)
        this._auto = setInterval(() => { if (this.data && this.data.running && $.modal.classList.contains('cf-hidden')) this.reload(true); }, 8000);
        this.pollTask();
    },
    close() {
        clearInterval(this._auto);
        clearTimeout(this._taskT);
        clearTimeout(this._qT);
        clearTimeout(this._revT);
    },
});
