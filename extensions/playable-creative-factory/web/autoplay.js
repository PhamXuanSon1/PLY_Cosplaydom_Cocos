/*
 * Thanh Tự chơi cho dev trong khung chơi thử: 🤖 Tự chơi / ⏸ Dừng tự chơi (phím A), tốc độ, số món đã xong.
 * Dừng lúc nào cũng được, chơi tay tiếp được, bấm lại thì máy chơi tiếp từ chỗ đang dở.
 * Server chỉ đưa file này cho máy dev, và cho link riêng được dev bật Tự chơi (web/server.js). window.__pcfAutoStart = true: vào game là tự chơi luôn.
 * Chạm/kéo thật lên canvas như người chơi, đọc trạng thái game để biết món nào làm tiếp:
 *   DrawItemManager (map hiện tại, vùng cần tô), HandHintManager (thứ tự gợi ý), DrawInputManager (đang cầm gì, đã tới bước ra store chưa).
 * Dừng trước khi game mở store.
 */
(function () {
    'use strict';
    if (window.__plyAutoPlay) return;

    var CLICK = 0, DRAW = 1, DIP = 2, SNAP = 3, AWAY = 4; // DrawItemType
    var C = null, cv = null, cam = null, token = 0, touch = false, grabbed = false;
    var cur = [0, 0], isDown = false, cover = null, dot = null;

    var speed = 1, running = false, note = '', over = false, ready = false;
    function sleep(ms) { return new Promise(function (r) { setTimeout(r, Math.max(4, ms / speed)); }); }
    function say(text, kind) { note = text; over = kind === 'done' || kind === 'stuck'; if (over) console.log('[Tự chơi] ' + text); refresh(); }
    function comp(name) { var s = C.director.getScene(); return s ? s.getComponentInChildren(name) : null; }
    function DI() { return comp('DrawInputManager'); }
    function DM() { return comp('DrawItemManager'); }
    function ok(n) { return !!n && n.isValid !== false; }

    // ---------- chuột / chạm ----------
    function send(type) {
        dot.style.transform = 'translate(' + cur[0] + 'px,' + cur[1] + 'px) scale(' + (isDown ? 0.8 : 1) + ')';
        dot.style.opacity = isDown ? 0.95 : 0.5;
        if (touch) {
            var t = new Touch({ identifier: 1, target: cv, clientX: cur[0], clientY: cur[1] });
            var on = type === 'up' ? [] : [t];
            cv.dispatchEvent(new TouchEvent({ down: 'touchstart', move: 'touchmove', up: 'touchend' }[type], { bubbles: true, cancelable: true, touches: on, targetTouches: on, changedTouches: [t] }));
        } else {
            cv.dispatchEvent(new MouseEvent('mouse' + type, { bubbles: true, cancelable: true, clientX: cur[0], clientY: cur[1], button: 0, buttons: type === 'up' ? 0 : 1 }));
        }
    }
    function down(p) { cur = p.slice(); isDown = true; send('down'); }
    function up() { if (isDown) { isDown = false; send('up'); } }
    async function moveTo(p, ms) {
        var a = cur.slice(), n = Math.max(1, Math.round((ms || 200) / 16 / speed));
        for (var i = 1; i <= n; i++) {
            if (!isDown) return;
            var t = i / n;
            cur = [a[0] + (p[0] - a[0]) * t, a[1] + (p[1] - a[1]) * t];
            send('move');
            await new Promise(function (r) { setTimeout(r, 16); });
        }
    }

    // ---------- toạ độ ----------
    function toClient(w) {
        var o = new C.Vec3();
        cam.worldToScreen(w, o);
        var r = cv.getBoundingClientRect();
        return [r.left + o.x * r.width / cv.width, r.top + r.height - o.y * r.height / cv.height];
    }
    function onScreen(p, m) { var r = cv.getBoundingClientRect(); m = m || 4; return p[0] > r.left + m && p[0] < r.right - m && p[1] > r.top + m && p[1] < r.bottom - m; }
    function local(node, x, y) { var v = new C.Vec3(x, y, 0); C.Vec3.transformMat4(v, v, node.worldMatrix); return toClient(v); }
    /** Khung bao [x0, y0, x1, y1] (client) của một khối chạm. */
    function colBox(c) {
        var pts = [], o = c.offset || { x: 0, y: 0 };
        if (c.size) [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (k) { pts.push(local(c.node, o.x + k[0] * c.size.width / 2, o.y + k[1] * c.size.height / 2)); });
        else if (c.points) c.points.forEach(function (q) { pts.push(local(c.node, o.x + q.x, o.y + q.y)); });
        else if (c.radius) [[-1, 0], [1, 0], [0, 1], [0, -1]].forEach(function (k) { pts.push(local(c.node, o.x + k[0] * c.radius, o.y + k[1] * c.radius)); });
        return pts.length ? bounds(pts) : null;
    }
    /** Khung bao [x0, y0, x1, y1] (client) của mọi vùng chạm trên node. */
    function boxOf(node) {
        var pts = [];
        node.getComponentsInChildren(C.Collider2D).forEach(function (c) { var b = colBox(c); if (b) pts.push([b[0], b[1]], [b[2], b[3]]); });
        if (!pts.length) return uiBox(node.getComponent(C.UITransform)) || toClient(node.worldPosition).concat(toClient(node.worldPosition));
        return bounds(pts);
    }
    /** Các điểm để cầm món: lấy theo từng khối chạm, chỉ tính phần nằm trong màn (VD ống vòi sen dài ra ngoài mép trên). Khối lộ ra nhiều nhất thử trước. */
    function grabPoints(node) {
        var r = cv.getBoundingClientRect(), m = 6, pts = [];
        var boxes = node.getComponentsInChildren(C.Collider2D).filter(function (c) { return c.enabled && c.node.activeInHierarchy; }).map(colBox).filter(Boolean);
        if (!boxes.length) boxes = [boxOf(node)];
        boxes = boxes.map(function (b) { return [Math.max(b[0], r.left + m), Math.max(b[1], r.top + m), Math.min(b[2], r.right - m), Math.min(b[3], r.bottom - m)]; })
            .filter(function (b) { return b[2] >= b[0] && b[3] >= b[1]; })
            .sort(function (a, b) { return (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]); });
        [[.5, .5], [.3, .5], [.7, .5], [.5, .25], [.5, .75], [.2, .2], [.8, .8]].forEach(function (k) {
            boxes.forEach(function (b) { pts.push([b[0] + (b[2] - b[0]) * k[0], b[1] + (b[3] - b[1]) * k[1]]); });
        });
        return pts.slice(0, 14);
    }
    function uiBox(ui) { if (!ui) return null; var b = ui.getBoundingBoxToWorld(); return bounds([toClient(new C.Vec3(b.x, b.y, 0)), toClient(new C.Vec3(b.xMax, b.yMax, 0))]); }
    function bounds(p) { var x = p.map(function (q) { return q[0]; }), y = p.map(function (q) { return q[1]; }); return [Math.min.apply(0, x), Math.min.apply(0, y), Math.max.apply(0, x), Math.max.apply(0, y)]; }

    // ---------- chọn món ----------
    function matches(it, id) { return it.matchesMakeupID ? it.matchesMakeupID(id) : it.makeupID === id; }
    function targetsOf(it) {
        var dm = DM(), cfg = dm.mapConfigs[dm.currentMapIndex];
        return !cfg ? [] : cfg.targetsInMap.filter(function (t) { return t && ok(t.node) && t.node.activeInHierarchy && !t.isApplied && matches(it, t.requiredMakeupID); });
    }
    function isDraw(it) { return it.itemType === DRAW || it.itemType === DIP; }
    function pending(it) { return isDraw(it) ? targetsOf(it).length > 0 : !it.isCompleted; }
    function pick(skip) {
        var dm = DM(), hm = comp('HandHintManager'), i = dm.currentMapIndex;
        var hint = hm && hm.getMapConfig ? hm.getMapConfig(i) : null, cfg = dm.mapConfigs[i];
        var list = ((hint && hint.orderedHintItems) || []).concat((cfg && cfg.itemsInMap) || []);
        return list.find(function (it) {
            return it && ok(it.node) && it.node.activeInHierarchy && !(skip.get(it) > Date.now()) && it.isUnlocked() && pending(it) && onScreen(toClient(it.node.worldPosition), -30);
        }) || null;
    }

    // ---------- thao tác ----------
    async function settle(node) { // chờ món đứng yên (đang trượt / bay vào)
        var a = toClient(node.worldPosition);
        for (var i = 0; i < 12; i++) {
            await sleep(110);
            if (!ok(node)) return;
            var b = toClient(node.worldPosition);
            if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1) return;
            a = b;
        }
    }
    function holding(it) { var d = DI(); return !!d && d.currentDrawItemController === it; }
    async function grab(it) {
        var pts = grabPoints(it.node);
        for (var i = 0; i < pts.length; i++) {
            var p = pts[i];
            if (DI().isGoToStoreOnClickEnabled) return false;
            down(p);
            await sleep(60);
            if (it.itemType === CLICK) { up(); await sleep(120); if (it.isCompleted) { grabbed = true; return true; } } else if (holding(it)) { grabbed = true; return true; }
            up();
            await sleep(330);
        }
        if (!grabbed) touch = !touch; // trang này nhận chạm chứ không nhận chuột (hoặc ngược lại)
        return false;
    }
    /** Kéo cho điểm at() (toạ độ client, đọc lại mỗi vòng vì món trượt theo tay có độ trễ) tới đúng goal(). */
    async function bring(it, at, goal, ms) {
        for (var k = 0; k < 4 && holding(it); k++) {
            var a = at(), g = goal(), dx = g[0] - a[0], dy = g[1] - a[1];
            if (k && Math.abs(dx) + Math.abs(dy) < 3) return;
            await moveTo([cur[0] + dx, cur[1] + dy], k ? 90 : ms);
            await sleep(k ? 90 : 150);
        }
    }
    async function drawAll(it, tok) {
        var end = Date.now() + 40000, before = targetsOf(it).length;
        var tip = function () { return ok(it.tipPoint) ? toClient(it.tipPoint.worldPosition) : cur.slice(); };
        var at = function () { return it.hitAtTipPoint && ok(it.tipPoint) ? tip() : cur.slice(); };
        await moveTo([cur[0] + 3, cur[1]], 50);
        while (tok === token && holding(it) && Date.now() < end) {
            var t = targetsOf(it)[0];
            if (!t) break;
            if (ok(it.dipTarget) && !it.hasDipped && (it.itemType === DIP || (it.needsDip && it.needsDip(t.requiredMakeupID)))) {
                await bring(it, tip, function () { return toClient(it.dipTarget.worldPosition); }, 380);
                for (var d = 0; d < 12 && !it.hasDipped; d++) await sleep(60);
                if (!it.hasDipped) break;
            }
            await paint(it, t, at, tok);
        }
        up();
        await sleep(520);
        return targetsOf(it).length < before;
    }
    async function paint(it, t, at, tok) {
        var live = function () { return tok === token && holding(it) && ok(t.node) && t.node.activeInHierarchy && !t.isApplied; };
        var mid = function () { return toClient(t.node.worldPosition); }, i, k;
        var shower = it.hitParticles && it.hitParticles.length > 0;
        if (shower || it.progressWhenStill) { // vòi sen, máy sấy, kéo: đưa tới nơi rồi giữ
            if (shower && ok(it.hintDragTarget)) await bring(it, function () { return toClient(it.node.worldPosition); }, function () { return toClient(it.hintDragTarget.worldPosition); }, 420);
            else if (shower) await bring(it, function () { return toClient(it.node.worldPosition); }, function () { var m = mid(); return [m[0], m[1] - cv.getBoundingClientRect().height * .12]; }, 420);
            else await bring(it, at, mid, 420);
            for (i = 0; i < 160 && live(); i++) {
                if (i && i % 60 === 0) { var m = mid(), w = boxOf(t.node); await bring(it, at, function () { return [m[0] + (w[2] - w[0]) * .25 * (i % 120 ? 1 : -1), m[1]]; }, 200); } // chưa trúng: dịch sang chỗ khác
                await moveTo([cur[0] + (i % 2 ? 2 : -2), cur[1]], 32);
                await sleep(18);
            }
            return;
        }
        if (t.outline && t.outline.getHintPath) { // vẽ / cắt theo nét
            for (k = 0; k < 12 && live(); k++) {
                var path = t.outline.getHintPath(48).map(toClient);
                if (!path.length) return;
                await bring(it, at, function () { return path[0]; }, 260);
                for (i = 1; i < path.length && live(); i++) { var a = at(); await moveTo([cur[0] + path[i][0] - a[0], cur[1] + path[i][1] - a[1]], 32); }
                await sleep(80);
            }
            return;
        }
        // tô: quét ngang từng hàng. Vùng đếm số lần quẹt thì phải ra hẳn ngoài rồi quẹt lại.
        var zones = t.spineReveal && t.revealZones ? t.revealZones.filter(function (z) { return z && ok(z.node); }).map(uiBox) : [];
        if (!zones.length) zones = [boxOf(t.node)];
        var out = t.continuousMode || t.spineReveal || t.maskReveal || t.spineMaskReveal ? -.12 : .35;
        for (k = 0; k < 10 && live(); k++) {
            for (var z = 0; z < zones.length && live(); z++) {
                var b = zones[z], w2 = (b[2] - b[0]), h2 = (b[3] - b[1]), rows = Math.max(3, Math.min(12, Math.round(h2 / 16)));
                for (i = 0; i < rows && live(); i++) {
                    var y = b[1] + h2 * (i + .5) / rows, x0 = b[0] - w2 * out, x1 = b[2] + w2 * out;
                    if (i % 2) { var s = x0; x0 = x1; x1 = s; }
                    if (i === 0) await bring(it, at, function () { return [x0, y]; }, 300);
                    else { var p = at(); await moveTo([cur[0] + x0 - p[0], cur[1] + y - p[1]], 48); }
                    var q = at();
                    await moveTo([cur[0] + x1 - q[0], cur[1] + y - q[1]], Math.max(110, Math.abs(x1 - x0) * 1.3));
                }
            }
        }
    }
    async function act(it, tok) {
        await settle(it.node);
        if (tok !== token || !ok(it.node) || !it.node.activeInHierarchy || !pending(it)) return true;
        if (!await grab(it)) return false;
        if (it.itemType === CLICK) { await sleep(350); return true; }
        if (isDraw(it)) return drawAll(it, tok);
        if (it.itemType === SNAP) {
            if (!ok(it.snapTarget)) { up(); return false; }
            await bring(it, function () { return toClient(it.node.worldPosition); }, function () { return toClient(it.snapTarget.worldPosition); }, 420);
        } else {
            var r = cv.getBoundingClientRect(), side = cur[0] < r.left + r.width * .6 ? 1 : -1;
            await moveTo([cur[0] + side * r.width * .3, Math.min(r.bottom - 10, cur[1] + r.height * .06)], 300);
            await sleep(60);
        }
        up();
        await sleep(650);
        return !!it.isCompleted;
    }

    // ---------- vòng chơi ----------
    async function loop(tok) {
        var alive = function () { return tok === token; };
        say('Đang vào game…');
        for (var i = 0; i < 300 && alive(); i++) {
            try { if (window.System && !C) C = await window.System.import('cc'); } catch (e) { /* chưa sẵn sàng */ }
            if (C && C.director && C.director.getScene() && DI() && DM()) break;
            await sleep(150);
        }
        if (!alive()) return;
        if (!C || !C.director || !C.director.getScene() || !DI() || !DM()) { finish('Ver này không có kiểu chơi mà Tự chơi hỗ trợ.', 'stuck'); return; }
        cv = C.game.canvas || document.querySelector('canvas');
        cam = DI().cam || C.director.getScene().getComponentInChildren(C.Camera);
        await sleep(900);
        var skip = new Map(), idle = Date.now(), fails = 0;
        while (alive()) {
            var di = DI(), dm = DM(), logo = comp('IntroLogo');
            if (!di || !dm) { await sleep(300); continue; }
            var total = dm.mapConfigs.length;
            if (di.isGoToStoreOnClickEnabled) { finish('Xong: đã tới bước ra store (dừng, không mở store).', 'done'); return; }
            if (di.isPlayingIntro || di.isDropping || di.currentDrawItem || dm.isSwitchingMap || (logo && logo.IsPlaying)) { await sleep(120); if (Date.now() - idle > 20000) { finish('Kẹt: game không nhận thao tác tiếp.', 'stuck'); return; } continue; }
            var gm = comp('GameManager');
            if (!di.isClickFirst && !(gm && gm.hasMapIntro === false)) { // màn mở đầu "Tap to cosplay"
                say('Bấm qua màn mở đầu');
                var r = cv.getBoundingClientRect();
                down([r.left + r.width / 2, r.top + r.height * .55]); await sleep(60); up(); await sleep(1100);
                if (!DI().isClickFirst && ++fails > 2) { touch = !touch; if (fails > 8) { finish('Kẹt ở màn mở đầu.', 'stuck'); return; } }
                continue;
            }
            var it = pick(skip), wait = Date.now() - idle;
            if (!it) {
                if (dm.currentMapIndex >= total && wait > 5000) { finish('Xong: đã chơi hết ' + total + ' map.', 'done'); return; }
                if (wait > 15000) { finish('Kẹt ở map ' + (dm.currentMapIndex + 1) + '/' + total + ': không còn món nào làm được.', 'stuck'); return; }
                await sleep(200); continue;
            }
            say('Map ' + (dm.currentMapIndex + 1) + '/' + total + ' · ' + it.node.name);
            var good = false;
            try { good = await act(it, tok); } catch (e) { up(); console.warn('[Tự chơi]', it.node && it.node.name, e); }
            if (!alive()) return;
            idle = Date.now();
            if (good) { fails = 0; skip.clear(); } else {
                skip.set(it, Date.now() + 2500); // thử món khác trước
                if (++fails >= 10) { finish('Kẹt ở map ' + (dm.currentMapIndex + 1) + '/' + total + ': không làm được "' + it.node.name + '".', 'stuck'); return; }
            }
            await sleep(120);
        }
    }

    function finish(text, kind) { token++; running = false; up(); hide(); say(text, kind); }
    function show() {
        if (cover) return;
        cover = document.createElement('div'); // chặn chuột thật chen ngang lúc đang tự chơi
        cover.style.cssText = 'position:fixed;inset:0;z-index:2147483646;touch-action:none';
        dot = document.createElement('div');
        dot.style.cssText = 'position:fixed;left:-17px;top:-17px;width:34px;height:34px;border-radius:50%;box-sizing:border-box;background:rgba(79,140,255,.45);border:3px solid #fff;box-shadow:0 1px 6px rgba(0,0,0,.45);pointer-events:none;opacity:.5;transform:translate(-99px,-99px)';
        cover.appendChild(dot);
        document.body.appendChild(cover);
    }
    function hide() { if (cover) { cover.remove(); cover = null; } }

    function setOn(on) {
        on = !!on;
        if (on && over) { // đã chơi xong / kẹt: tải lại rồi tự chơi từ đầu
            try { sessionStorage.setItem('pcfAutoStart', '1'); } catch (e) { /* bỏ qua */ }
            location.reload();
            return;
        }
        if (on === running) return;
        token++; running = on; up();
        if (!on) { hide(); say('Đã dừng, bấm để chơi tiếp'); return; }
        show();
        var tok = token;
        loop(tok).catch(function (e) { if (tok === token) finish('Tự chơi lỗi: ' + (e && e.message || e), 'stuck'); });
    }
    /** Nhân thời gian mỗi frame của game: tween, animation, vật lý, đếm giờ đều nhanh / chậm theo. */
    function setSpeed(k) {
        speed = Math.min(5, Math.max(.25, Number(k) || 1));
        var g = C && C.game;
        if (!g || typeof g._calculateDT !== 'function') return;
        if (!g.__plyCalc) {
            g.__plyCalc = g._calculateDT;
            g._calculateDT = function (fixed) {
                var dt = g.__plyCalc.call(this, fixed);
                if (fixed || speed === 1) return dt;
                this._deltaTime = dt * speed;
                return this._deltaTime;
            };
        }
    }
    /** Số món đã xong / tổng số món của mọi map (đồ dùng chung nhiều map tính lại ở từng map). */
    function progress() {
        var dm = DM(); if (!dm || !dm.mapConfigs) return null;
        var done = 0, total = 0;
        dm.mapConfigs.forEach(function (m, i) {
            m.itemsInMap.forEach(function (it) { if (!it) return; total++; if (i < dm.currentMapIndex || (i === dm.currentMapIndex && !pending(it) && (!isDraw(it) || it.isCompleted))) done++; });
        });
        return { done: done, total: total, map: Math.min(dm.currentMapIndex + 1, dm.mapConfigs.length), maps: dm.mapConfigs.length };
    }

    // ---------- thanh nút ----------
    var bar = null, btn, sel, info, st;
    function build() {
        bar = document.createElement('div');
        bar.id = 'pcf-play-bar';
        bar.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:2147483647;max-width:96vw;padding:6px 8px;border-radius:10px;background:rgba(20,22,28,.9);color:#dfe3ea;font:12px/1.3 system-ui,sans-serif;white-space:nowrap;box-shadow:0 2px 12px rgba(0,0,0,.4);box-sizing:border-box';
        var row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:8px;align-items:center;justify-content:center';
        btn = document.createElement('button');
        btn.title = 'Máy tự chơi từng món theo thứ tự gợi ý (phím A). Bấm lần nữa để dừng, bấm tiếp để chơi tiếp.';
        btn.style.cssText = 'height:28px;padding:0 12px;border:0;border-radius:7px;color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer';
        btn.onclick = function () { btn.blur(); setOn(!running); };
        sel = document.createElement('select');
        sel.title = 'Tốc độ chơi';
        sel.style.cssText = 'height:28px;border:1px solid #465063;border-radius:7px;background:#2a2e38;color:#dfe3ea;font:12px system-ui,sans-serif';
        [.5, 1, 2, 3].forEach(function (k) { sel.add(new Option('x' + k, String(k), k === 1, k === 1)); });
        sel.onchange = function () { setSpeed(sel.value); sel.blur(); };
        info = document.createElement('span');
        st = document.createElement('div');
        st.id = 'pcf-auto-st';
        st.style.cssText = 'margin-top:4px;text-align:center;font-size:11px;color:#9aa3b5;overflow:hidden;text-overflow:ellipsis';
        row.appendChild(btn); row.appendChild(sel); row.appendChild(info);
        bar.appendChild(row); bar.appendChild(st);
        // bấm trên thanh không lọt xuống game
        ['mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup', 'touchstart', 'touchend', 'keydown'].forEach(function (t) { bar.addEventListener(t, function (e) { e.stopPropagation(); }); });
        document.body.appendChild(bar);
    }
    function refresh() {
        if (!ready || window.__pcfNoBar) return; // trang link riêng có nút riêng, không cần thanh trong game
        if (!bar) build();
        var p = progress();
        btn.textContent = running ? '⏸ Dừng tự chơi' : over ? '🤖 Chơi lại từ đầu' : note ? '▶ Chơi tiếp' : '🤖 Tự chơi';
        btn.style.background = running ? '#e0554f' : '#4f5fe8';
        info.textContent = p ? p.done + '/' + p.total + ' món' : '';
        st.textContent = note; st.style.display = note ? '' : 'none';
        st.style.color = /^Kẹt|lỗi/.test(note) ? '#ffb37a' : over ? '#7fe0a8' : '#9aa3b5';
    }
    window.addEventListener('keydown', function (e) {
        if (e.code !== 'KeyA' || e.repeat || e.ctrlKey || e.altKey || e.metaKey || !ready || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) return;
        setOn(!running);
    });

    window.__plyAutoPlay = { get: function () { return running; }, set: function (on) { setOn(on); return running; }, state: function () { return { ready: ready, running: running, over: over, note: note }; } };
    window.__plySpeed = { get: function () { return speed; }, set: function (k) { setSpeed(k); return speed; } };
    window.__plyProgress = { get: progress };

    // Chờ game vào xong mới hiện thanh; ver không có kiểu chơi này thì không hiện
    (async function () {
        for (var i = 0; i < 800; i++) {
            try { if (window.System && !C) C = await window.System.import('cc'); if (C && C.director && C.director.getScene() && DI() && DM()) { ready = true; break; } } catch (e) { /* chưa sẵn sàng */ }
            await new Promise(function (r) { setTimeout(r, 150); });
        }
        if (!ready) return;
        refresh();
        setInterval(refresh, 400);
        var go = !!window.__pcfAutoStart;
        try { if (sessionStorage.getItem('pcfAutoStart')) { go = true; sessionStorage.removeItem('pcfAutoStart'); } } catch (e) { /* bỏ qua */ }
        if (go) setOn(true);
    })();
})();
