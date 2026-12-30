'use strict';
/** Xử lý ảnh brief trong panel: nhận từ clipboard / kéo thả, lưu lại, cắt nhỏ để chữ còn đọc được. */

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];
const IMAGE_RE = /\.(png|jpe?g|webp)$/i;
/** Cạnh dài tối đa của mỗi hình gửi đi; lớn hơn sẽ bị thu nhỏ làm mờ chữ. */
const TILE = 1500;
const OVERLAP = 120;
const MAX_TILES = 12;

const fileUrl = (file) => pathToFileURL(file).href;

function fromTransfer(transfer) {
    if (!transfer) return null;
    const files = [...(transfer.files || [])];
    const named = files.find((f) => f.path && IMAGE_RE.test(f.path));
    if (named) return named.path;
    return files.find((f) => !f.path && /^image\/(png|jpeg|webp)$/.test(f.type)) || null;
}

async function saveBlob(blob, dir) {
    fs.mkdirSync(dir, { recursive: true });
    const ext = blob.type.split('/')[1].replace('jpeg', 'jpg');
    const file = path.join(dir, `brief_${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}.${ext}`);
    fs.writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
    return file;
}

function crop(img, x, y, w, h, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; // JPEG không có trong suốt
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
    return { mediaType: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.92).split(',')[1] };
}

/** Các vị trí cắt phủ hết `size`, mép chồng nhau OVERLAP. */
function cuts(size, tile) {
    if (size <= tile) return [0];
    const count = Math.ceil((size - OVERLAP) / (tile - OVERLAP));
    return Array.from({ length: count }, (_, i) => Math.round((size - tile) * i / (count - 1)));
}

/** Hình đầu là toàn cảnh, sau đó là các phần phóng to: ảnh lớn giữ đúng cỡ gốc, ảnh nhỏ phóng gấp đôi để thấy rõ món đồ. */
async function prepare(file) {
    const img = new Image();
    img.src = fileUrl(file);
    try { await img.decode(); } catch (e) { throw new Error(`Không mở được ảnh: ${file}`); }
    const { naturalWidth: w, naturalHeight: h } = img;
    const out = [crop(img, 0, 0, w, h, Math.min(1, TILE / Math.max(w, h)))];
    // Ảnh quá lớn: mỗi ô lấy vùng rộng hơn để không vượt MAX_TILES
    let tile = Math.max(w, h) <= TILE ? TILE / 2 : TILE;
    while (cuts(w, tile).length * cuts(h, tile).length > MAX_TILES) tile *= 1.15;
    for (const y of cuts(h, tile)) {
        for (const x of cuts(w, tile)) out.push(crop(img, x, y, Math.min(tile, w), Math.min(tile, h), TILE / tile));
    }
    return out;
}

module.exports = { EXTENSIONS, fileUrl, fromTransfer, saveBlob, prepare, cuts };
