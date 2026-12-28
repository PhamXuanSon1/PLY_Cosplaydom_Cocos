'use strict';
/*
 * Tạo mã QR (SVG) ngay trên máy, không gọi dịch vụ ngoài.
 * Dùng bản browser của thư viện qrcode 1.5.0 (MIT) ở core/vendor/qrcode.js, chép từ extension ply-preview, chạy trong vm.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let lib = null;
/** @returns {Promise<string>} chuỗi <svg …> nền trắng, có viền trống 4 ô đúng chuẩn QR */
function svg(text) {
    if (!lib) {
        const ctx = {};
        vm.createContext(ctx);
        vm.runInContext(fs.readFileSync(path.join(__dirname, 'vendor', 'qrcode.js'), 'utf8') + ';this.QRCode=QRCode;', ctx);
        lib = ctx.QRCode;
    }
    return new Promise((resolve, reject) => {
        lib.toString(String(text), { type: 'svg', margin: 4, errorCorrectionLevel: 'M' }, (err, s) => (err ? reject(err) : resolve(s)));
    });
}

module.exports = { svg };
