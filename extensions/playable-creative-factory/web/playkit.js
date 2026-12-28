/*
 * Chèn thẳng vào đầu trang chơi thử (scene lẫn bản build), chạy TRƯỚC game. Trang bao ngoài (Board web, link riêng) gọi:
 *   __pcfKit.pause(true / false)   dừng / chạy lại game, cả âm thanh và Tự chơi. Trả về Promise<boolean>: đang dừng hay không
 *   __pcfKit.shot()                Promise<dataURL jpeg>: hình game đang hiện (đang dừng cũng chụp được)
 */
(function () {
    'use strict';
    var ctxs = [], media = [], hushed = null, paused = false, auto = false;
    ['AudioContext', 'webkitAudioContext'].forEach(function (k) {
        var O = window[k]; if (!O || typeof Proxy === 'undefined') return;
        window[k] = new Proxy(O, { construct: function (T, a) { var c = Reflect.construct(T, a); ctxs.push(c); return c; } });
    });
    var play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () { if (media.indexOf(this) < 0) media.push(this); return play.apply(this, arguments); };

    /** Chỉ hỏi System khi trang tải xong: gọi sớm hơn thì System nhớ lỗi và game hỏng luôn. */
    async function engine() {
        var C = window.cc;
        if (!(C && C.game && C.director) && document.readyState === 'complete' && window.System && document.querySelector('canvas')) C = await window.System.import('cc');
        if (!C || !C.director || !C.director.getScene || !C.director.getScene()) throw new Error('Game chưa tải xong.');
        return C;
    }
    function sound(off) {
        if (off) {
            hushed = { c: ctxs.filter(function (c) { return c.state === 'running'; }), m: media.filter(function (m) { return !m.paused; }) };
            hushed.c.forEach(function (c) { c.suspend(); }); hushed.m.forEach(function (m) { m.pause(); });
        } else if (hushed) {
            hushed.c.forEach(function (c) { c.resume(); }); hushed.m.forEach(function (m) { var p = play.call(m); if (p && p.catch) p.catch(function () { /* trình duyệt chặn */ }); });
            hushed = null;
        }
    }
    window.__pcfKit = {
        pause: async function (on) {
            var C = await engine(); on = !!on;
            if (on === paused) return paused;
            var ap = window.__plyAutoPlay;
            if (on) { auto = !!(ap && ap.get()); if (auto) ap.set(false); C.game.pause(); sound(true); }
            else { C.game.resume(); sound(false); if (auto && ap) ap.set(true); auto = false; }
            paused = on;
            return paused;
        },
        shot: async function () {
            var C = await engine();
            return new Promise(function (ok, bad) {
                var t = setTimeout(function () { bad(new Error('Không chụp được, thử lại nhé.')); }, 3000);
                // WebGL xoá hình sau mỗi lần hiện: phải đọc ngay lúc vừa vẽ xong
                C.director.once(C.Director.EVENT_AFTER_DRAW, function () {
                    clearTimeout(t);
                    try { ok(C.game.canvas.toDataURL('image/jpeg', .9)); } catch (e) { bad(e); }
                });
                if (paused) C.game.step();
            });
        },
    };
})();
