/*
 * Dùng chung cho Board web và trang link riêng: tạm dừng game, và ảnh đính kèm góp ý (chụp màn game, chọn ảnh, dán ảnh, khoanh đỏ chỗ sai).
 * Khung chơi phải là trang /play/ (có __pcfKit, xem playkit.js).
 */
(function () {
    'use strict';
    var css = document.createElement('style');
    css.textContent =
        '.pt-over{position:absolute;inset:0;z-index:1;border:0;padding:0;background:transparent;cursor:pointer;display:flex;align-items:flex-end;justify-content:center;font:600 15px system-ui,sans-serif;color:#fff}' +
        '.pt-over[hidden]{display:none}.pt-over span{margin-bottom:16%;padding:9px 18px;border-radius:99px;background:rgba(20,22,28,.85);box-shadow:0 2px 12px rgba(0,0,0,.4)}' +
        '.pt-acts{display:flex;gap:8px;margin-top:8px}.pt-acts button{flex:1;font:inherit;font-size:13px;color:inherit;cursor:pointer;background:#242832;border:1px solid #313744;border-radius:8px;padding:8px 6px}.pt-acts button:disabled{opacity:.45;cursor:default}' +
        '.pt-list{display:flex;gap:8px;flex-wrap:wrap}.pt-list>div{position:relative;margin-top:8px}.pt-list img{display:block;height:92px;max-width:150px;object-fit:cover;border-radius:8px;border:1px solid #313744;cursor:pointer}' +
        '.pt-list button{position:absolute;top:-7px;right:-7px;width:24px;height:24px;padding:0;border-radius:50%;border:1px solid #313744;background:#14161b;color:#fff;font-size:12px;line-height:1;cursor:pointer}' +
        'dialog.pt-draw{border:1px solid #313744;border-radius:14px;background:#1c1f26;color:#e8eaf0;padding:12px;width:auto;max-width:calc(100vw - 20px);max-height:calc(100dvh - 20px);overflow:hidden}dialog.pt-draw::backdrop{background:rgba(0,0,0,.75)}' +
        '.pt-draw canvas{display:block;margin:0 auto;border-radius:8px;touch-action:none;cursor:crosshair}.pt-draw .pt-bar{display:flex;gap:8px;align-items:center;margin-top:10px;font:13px system-ui,sans-serif}.pt-draw .pt-bar span{flex:1;color:#9aa3b5}' +
        '.pt-draw .pt-bar button{font:inherit;color:inherit;cursor:pointer;background:#242832;border:1px solid #313744;border-radius:8px;padding:9px 14px}.pt-draw .pt-bar .ok{background:#5b8cff;border-color:#5b8cff;color:#fff;font-weight:600}';
    document.head.appendChild(css);
    /** Cửa sổ của game trong khung chơi. Khung đang mở ply-preview (Board web trên máy tính) thì game nằm ở khung con của nó. */
    window.PcfGameWin = function (frame) {
        var w = frame.contentWindow;
        try { if (/^\/ply\/(index\.html)?$/.test(w.location.pathname)) { var f = w.document.querySelector('iframe'); if (f) return f.contentWindow; } } catch (e) { /* trang khác nguồn */ }
        return w;
    };
    function kit(frame) { var k = null; try { k = window.PcfGameWin(frame).__pcfKit; } catch (e) { /* trang khác nguồn */ } if (!k) throw new Error('Game chưa tải xong.'); return k; }

    /** Tạm dừng. o: { frame, host: khung chứa iframe (position khác static), onChange(paused), onError(chữ) } */
    window.PcfPause = function (o) {
        var on = false, over = document.createElement('button');
        over.className = 'pt-over'; over.type = 'button'; over.hidden = true; over.title = 'Bấm để chơi tiếp'; over.innerHTML = '<span>▶ Chơi tiếp</span>';
        o.host.appendChild(over);
        function show(v) { on = v; over.hidden = !v; if (o.onChange) o.onChange(v); }
        async function set(v) { try { show(await kit(o.frame).pause(v)); } catch (e) { if (v && o.onError) o.onError(e.message); } return on; }
        over.onclick = function () { set(false); };
        o.frame.addEventListener('load', function () { if (on) show(false); }); // tải lại game: chạy từ đầu
        return { set: set, toggle: function () { return set(!on); }, get: function () { return on; }, reset: function () { if (on) show(false); } };
    };

    var MAX = 3, SIDE = 1600;
    function load(src) { return new Promise(function (ok, bad) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { bad(new Error('Không đọc được ảnh này.')); }; i.src = src; }); }
    async function shrink(src) {
        var i = await load(src), k = Math.min(1, SIDE / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', .85);
    }
    /** Mở ảnh lên để khoanh đỏ. Trả về ảnh đã vẽ, hoặc ảnh cũ nếu bấm Huỷ. */
    async function draw(src) {
        var img = await load(src), d = document.createElement('dialog'); d.className = 'pt-draw';
        d.innerHTML = '<canvas></canvas><div class="pt-bar"><span>Khoanh đỏ chỗ sai</span><button type="button" class="undo">↶ Bỏ nét</button><button type="button" class="no">Không vẽ</button><button type="button" class="ok">Xong</button></div>';
        document.body.appendChild(d);
        var c = d.querySelector('canvas'), x = c.getContext('2d'), lines = [], cur = null;
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        function fit() { var k = Math.min((innerWidth - 50) / c.width, (innerHeight - 110) / c.height); c.style.width = Math.round(c.width * k) + 'px'; c.style.height = Math.round(c.height * k) + 'px'; }
        function paint() {
            x.drawImage(img, 0, 0); x.lineCap = x.lineJoin = 'round';
            var w = Math.max(4, c.width / 110);
            [['#fff', w * 1.7], ['#ff2d2d', w]].forEach(function (s) {
                x.strokeStyle = s[0]; x.lineWidth = s[1];
                lines.forEach(function (l) { x.beginPath(); x.moveTo(l[0][0], l[0][1]); l.forEach(function (p) { x.lineTo(p[0], p[1]); }); x.stroke(); });
            });
        }
        function at(e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }
        c.onpointerdown = function (e) { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (e2) { /* bỏ qua */ } cur = [at(e)]; lines.push(cur); paint(); };
        c.onpointermove = function (e) { if (cur) { cur.push(at(e)); paint(); } };
        c.onpointerup = c.onpointercancel = function () { cur = null; };
        d.querySelector('.undo').onclick = function () { lines.pop(); paint(); };
        window.addEventListener('resize', fit); fit(); paint(); d.showModal();
        return new Promise(function (ok) {
            var out = src;
            d.querySelector('.ok').onclick = function () { if (lines.length) out = c.toDataURL('image/jpeg', .85); d.close(); };
            d.querySelector('.no').onclick = function () { d.close(); };
            d.addEventListener('close', function () { window.removeEventListener('resize', fit); d.remove(); ok(out); });
        });
    }

    /** Ảnh đính kèm. o: { box: chỗ đặt nút và ảnh nhỏ, frame, paste: ô chữ nhận Ctrl+V, onError(chữ) } */
    window.PcfShots = function (o) {
        var imgs = [];
        o.box.innerHTML = '<div class="pt-list"></div><div class="pt-acts"><button type="button" class="cam" title="Chụp đúng hình game đang hiện, rồi khoanh chỗ sai">📷 Chụp màn game</button><button type="button" class="pick" title="Chọn ảnh có sẵn. Cũng dán được bằng Ctrl+V vào ô góp ý">🖼 Thêm ảnh</button></div><input type="file" accept="image/*" multiple style="display:none!important">';
        var list = o.box.querySelector('.pt-list'), cam = o.box.querySelector('.cam'), pick = o.box.querySelector('.pick'), file = o.box.querySelector('input');
        function fail(e) { if (o.onError) o.onError(e && e.message || String(e)); }
        function render() {
            list.innerHTML = '';
            imgs.forEach(function (src, i) {
                var d = document.createElement('div'), m = document.createElement('img'), b = document.createElement('button');
                m.src = src; m.alt = 'Ảnh ' + (i + 1); m.title = 'Bấm để khoanh chỗ sai';
                m.onclick = async function () { try { imgs[i] = await draw(src); render(); } catch (e) { fail(e); } };
                b.type = 'button'; b.textContent = '✕'; b.title = 'Bỏ ảnh này'; b.onclick = function () { imgs.splice(i, 1); render(); };
                d.appendChild(m); d.appendChild(b); list.appendChild(d);
            });
            cam.disabled = pick.disabled = imgs.length >= MAX;
        }
        async function add(src) { if (imgs.length >= MAX) { fail('Tối đa ' + MAX + ' ảnh mỗi góp ý.'); return; } imgs.push(src); render(); }
        async function files(fs) {
            for (var i = 0; i < fs.length; i++) {
                if (!/^image\//.test(fs[i].type)) continue;
                var u = URL.createObjectURL(fs[i]);
                try { await add(await shrink(u)); } catch (e) { fail(e); } finally { URL.revokeObjectURL(u); }
            }
        }
        cam.onclick = async function () {
            cam.disabled = true;
            try { var s = await shrink(await kit(o.frame).shot()); await add(await draw(s)); } catch (e) { fail(e); }
            render();
        };
        pick.onclick = function () { file.click(); };
        file.onchange = async function () { var f = [].slice.call(file.files); file.value = ''; await files(f); };
        if (o.paste) o.paste.addEventListener('paste', function (e) { var f = [].slice.call((e.clipboardData && e.clipboardData.files) || []); if (f.length) { e.preventDefault(); files(f); } });
        render();
        return { get: function () { return imgs.slice(); }, set: function (a) { imgs = (a || []).slice(0, MAX); render(); } };
    };
})();
