"""So bản dựng với video gameplay: hàng trên là frame video, hàng dưới là ảnh autotest của mình.

Dùng:
  python -I compare-video.py --video "<video.mp4>" --start 221 --end 233 \
      --shots .pcf/characters/<ver>/playtest/map1 --out .pcf/characters/<ver>/work/cmp_map1.jpg [--n 8]

- --start/--end: đoạn video của màn đó (giây). Lấy đều --n frame (mặc định = số ảnh autotest, tối đa 10).
- --shots: thư mục --out của autotest (lấy các ảnh NNN_*.png, bỏ sheet.png), đọc theo thứ tự tên.
- --video có thể là thư mục frames đã tách sẵn (f_NNNN.jpg, 0.5 fps như .pcf/.../video/<id>/frames).
Đọc một ảnh kết quả rồi so từng cặp: thứ tự món, món nằm đâu, món cầm lên / rơi ra trông thế nào,
biến đổi trên người (slot bật / tắt), bố cục màn (cỡ nhân vật, bàn, nền). Ghi chỗ lệch vào báo cáo.
"""
import argparse, glob, os, subprocess, tempfile
from PIL import Image, ImageDraw

ap = argparse.ArgumentParser()
ap.add_argument('--video', required=True); ap.add_argument('--start', type=float, required=True)
ap.add_argument('--end', type=float, required=True); ap.add_argument('--shots', required=True)
ap.add_argument('--out', required=True); ap.add_argument('--n', type=int, default=0); ap.add_argument('--h', type=int, default=420)
a = ap.parse_args()

shots = sorted(f for f in glob.glob(os.path.join(a.shots, '[0-9][0-9][0-9]_*.png')))
n = a.n or max(2, min(10, len(shots)))
times = [a.start + (a.end - a.start) * i / max(1, n - 1) for i in range(n)]

vid = []
if os.path.isdir(a.video):  # frames 0.5 fps: f_NNNN ↔ (NNNN-1)*2 giây
    for t in times:
        p = os.path.join(a.video, 'f_%04d.jpg' % (int(round(t / 2)) + 1))
        if os.path.exists(p): vid.append((t, Image.open(p).convert('RGB')))
else:
    tmp = tempfile.mkdtemp()
    for i, t in enumerate(times):
        p = os.path.join(tmp, 'v%02d.jpg' % i)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(t), '-i', a.video, '-frames:v', '1', p], check=True)
        vid.append((t, Image.open(p).convert('RGB')))

def crop_game(im):
    """Ảnh autotest chụp cả trang preview (thanh công cụ, viền tối): cắt lấy vùng canvas game."""
    g = im.convert('L').point(lambda v: 255 if v > 70 else 0)
    w, h = im.size; top = int(h * 0.06); bot = int(h * 0.94)
    box = g.crop((0, top, w, bot)).getbbox()
    if not box: return im
    x0, y0, x1, y1 = box
    return im.crop((x0, y0 + top, x1, y1 + top)) if (x1 - x0) > w * 0.3 else im

def fit(im, h):
    w = round(im.width * h / im.height); return im.resize((w, h), Image.LANCZOS)

rows = [[(f'video {t:.1f}s', fit(im, a.h)) for t, im in vid],
        [(os.path.basename(p)[4:-4][:22], fit(crop_game(Image.open(p).convert('RGB')), a.h)) for p in shots[:max(n, len(shots))]]]
W = max(sum(im.width + 6 for _, im in r) for r in rows if r) or 100
out = Image.new('RGB', (W, (a.h + 22) * 2), (34, 34, 34)); d = ImageDraw.Draw(out)
for ri, r in enumerate(rows):
    x = 0; y = ri * (a.h + 22)
    for label, im in r:
        d.text((x + 2, y + 4), label, fill=(255, 255, 255)); out.paste(im, (x, y + 20)); x += im.width + 6
os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True); out.save(a.out, quality=88)
print(a.out, f'{len(vid)} video frames, {len(shots)} autotest shots')
