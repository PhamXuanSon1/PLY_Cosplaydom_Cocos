import { _decorator, Component, sp, Texture2D, Material, EffectAsset, UITransform, Vec3, Vec4, Rect, CCFloat, CCInteger } from 'cc';
const { ccclass, property, requireComponent } = _decorator;

/**
 * Cọ đi tới đâu, hình trên Spine hiện tới đó.
 *
 * Gắn lên node sp.Skeleton. MakeupTarget nào gán "Spine Reveal" thì các slot nó bật sẽ hiện theo vệt cọ:
 * slot đang vẽ được đánh dấu bằng kênh xanh dương của màu slot (mắt thường không thấy), shader đọc dấu đó
 * để biết slot dùng kênh mask nào. Vẽ xong slot trở lại bình thường và kênh được dùng lại cho lớp sau,
 * nên không giới hạn số lớp, chỉ cần không vẽ quá 4 lớp CÙNG LÚC.
 */
@ccclass('SpineMaskReveal')
@requireComponent(sp.Skeleton)
export class SpineMaskReveal extends Component {
    @property({ type: EffectAsset, displayName: 'Reveal Effect', tooltip: 'Kéo file 8.Models/Shaders/SpineMaskReveal.effect vào đây' })
    public revealEffect: EffectAsset | null = null;

    @property({ type: UITransform, displayName: 'Mask Area', tooltip: 'Vùng phủ mask. Nên là node con của nhân vật để mask đi theo khi scale/di chuyển.' })
    public maskArea: UITransform | null = null;

    @property({ type: CCInteger, displayName: 'Mask Width', tooltip: 'Độ phân giải mask theo chiều ngang.' })
    public maskWidth: number = 192;

    @property({ type: CCFloat, displayName: 'Brush Softness', tooltip: '0 = mép cứng, 1 = mép mềm hết cỡ', range: [0, 1, 0.05], slide: true })
    public brushSoftness: number = 0.45;

    /** Mã màu xanh dương (0..255) của từng kênh mask, phải khớp với shader. */
    private static readonly CODES = [251, 247, 243, 239];

    private skeleton: sp.Skeleton | null = null;
    private material: Material | null = null;
    private maskTex: Texture2D | null = null;
    private buffer: Uint8Array | null = null;
    private texW = 0;
    private texH = 0;
    private dirty = false;
    private area = new Rect();
    private areaKey = '';
    private version = 0;
    private applied = new WeakMap<object, number>();
    private used: boolean[] = [false, false, false, false];

    protected onLoad(): void {
        this.skeleton = this.getComponent(sp.Skeleton);
        const ui = this.areaUI();
        const size = ui ? ui.contentSize : null;
        this.texW = Math.max(16, Math.floor(this.maskWidth));
        this.texH = Math.max(16, Math.round(this.texW * (size && size.width > 0 ? size.height / size.width : 1)));
        this.buffer = new Uint8Array(this.texW * this.texH * 4);
        this.maskTex = new Texture2D();
        this.maskTex.reset({ width: this.texW, height: this.texH, format: Texture2D.PixelFormat.RGBA8888 });
        this.maskTex.setFilters(Texture2D.Filter.LINEAR, Texture2D.Filter.LINEAR);
        this.maskTex.setWrapMode(Texture2D.WrapMode.CLAMP_TO_EDGE, Texture2D.WrapMode.CLAMP_TO_EDGE);
        this.maskTex.uploadData(this.buffer);
        if (!this.revealEffect || !this.skeleton) {
            console.warn(`[SpineMaskReveal] ${this.node.name}: chưa gán Reveal Effect -> hình hiện nguyên, không có hiệu ứng vẽ.`);
            return;
        }
        this.material = new Material();
        this.material.initialize({ effectAsset: this.revealEffect });
        this.skeleton.customMaterial = this.material;
    }

    private areaUI(): UITransform | null {
        return this.maskArea || this.getComponent(UITransform);
    }

    /** Lấy 1 kênh mask trống (đã xoá sạch). -1 = hết kênh. */
    public acquire(): number {
        const c = this.used.indexOf(false);
        if (c < 0) return -1;
        this.used[c] = true;
        this.clearChannel(c);
        return c;
    }

    public release(channel: number): void {
        if (channel < 0 || channel > 3) return;
        this.used[channel] = false;
    }

    /** Mã xanh dương cho slot ẨN dần theo vệt cọ (chỗ đã tô thì mất), phải khớp với shader. */
    private static readonly HIDE_CODES = [235, 231, 227, 223];

    /** Đánh dấu slot vẽ theo kênh mask (channel >= 0) hoặc trả về hiện bình thường (channel < 0). */
    public static markSlot(slot: any, channel: number): void {
        if (!slot || !slot.color) return;
        slot.color.b = channel >= 0 ? SpineMaskReveal.CODES[channel] / 255 : 1;
    }

    /** Đánh dấu slot sẽ mất dần ở chỗ cọ đi qua (VD tông đơ cạo tóc, khăn lau bọt). channel < 0 = trả về bình thường. */
    public static markSlotHide(slot: any, channel: number): void {
        if (!slot || !slot.color) return;
        slot.color.b = channel >= 0 ? SpineMaskReveal.HIDE_CODES[channel] / 255 : 1;
    }

    private clearChannel(c: number): void {
        if (!this.buffer) return;
        for (let i = c; i < this.buffer.length; i += 4) this.buffer[i] = 0;
        this.dirty = true;
    }

    private updateArea(): void {
        const ui = this.areaUI();
        if (!ui) return;
        const b = ui.getBoundingBoxToWorld();
        const key = `${b.x.toFixed(1)},${b.y.toFixed(1)},${b.width.toFixed(1)},${b.height.toFixed(1)}`;
        if (key === this.areaKey) return;
        this.areaKey = key;
        this.area.set(b);
        this.version++;
    }

    /** Vẽ nét từ `from` tới `to` (world). Trả về true nếu có pixel mới. */
    public stroke(from: Vec3 | null, to: Vec3, radius: number, channel: number): boolean {
        if (!from) return this.dot(to, radius, channel);
        const n = Math.min(64, Math.max(1, Math.ceil(Vec3.distance(from, to) / Math.max(1, radius * 0.35))));
        const p = new Vec3();
        let changed = false;
        for (let i = 1; i <= n; i++) {
            Vec3.lerp(p, from, to, i / n);
            if (this.dot(p, radius, channel)) changed = true;
        }
        return changed;
    }

    private dot(pos: Vec3, r: number, channel: number): boolean {
        if (!this.buffer || channel < 0) return false;
        this.updateArea();
        const a = this.area;
        if (a.width <= 0 || a.height <= 0) return false;
        const px = (pos.x - a.x) / a.width * this.texW, py = (pos.y - a.y) / a.height * this.texH;
        const rx = r / a.width * this.texW, ry = r / a.height * this.texH;
        if (rx <= 0 || ry <= 0) return false;
        const x0 = Math.max(0, Math.floor(px - rx)), x1 = Math.min(this.texW - 1, Math.ceil(px + rx));
        const y0 = Math.max(0, Math.floor(py - ry)), y1 = Math.min(this.texH - 1, Math.ceil(py + ry));
        const hard = 1 - Math.min(1, Math.max(0, this.brushSoftness));
        let changed = false;
        for (let y = y0; y <= y1; y++) {
            const dy = (y + 0.5 - py) / ry;
            for (let x = x0; x <= x1; x++) {
                const dx = (x + 0.5 - px) / rx;
                const d = Math.sqrt(dx * dx + dy * dy);
                if (d >= 1) continue;
                const v = Math.round((d <= hard ? 1 : 1 - (d - hard) / (1 - hard)) * 255);
                const i = (y * this.texW + x) * 4 + channel;
                if (v <= this.buffer[i]) continue;
                this.buffer[i] = v;
                changed = true;
            }
        }
        if (changed) this.dirty = true;
        return changed;
    }

    /** Tỉ lệ 0..1 đã tô bên trong 1 node vùng (UITransform). */
    public coverage(zone: UITransform, channel: number): number {
        if (!this.buffer || channel < 0) return 0;
        this.updateArea();
        const a = this.area, r = zone.getBoundingBoxToWorld();
        if (a.width <= 0 || a.height <= 0) return 0;
        const x0 = Math.max(0, Math.floor((r.x - a.x) / a.width * this.texW)), x1 = Math.min(this.texW - 1, Math.ceil((r.xMax - a.x) / a.width * this.texW));
        const y0 = Math.max(0, Math.floor((r.y - a.y) / a.height * this.texH)), y1 = Math.min(this.texH - 1, Math.ceil((r.yMax - a.y) / a.height * this.texH));
        let hit = 0, total = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            total++;
            if (this.buffer[(y * this.texW + x) * 4 + channel] >= 128) hit++;
        }
        return total > 0 ? hit / total : 0;
    }

    private applyProps(mat: any): void {
        if (!mat || typeof mat.setProperty !== 'function' || this.applied.get(mat) === this.version) return;
        this.applied.set(mat, this.version);
        mat.setProperty('maskTexture', this.maskTex);
        mat.setProperty('maskRect', new Vec4(this.area.x, this.area.y, Math.max(1, this.area.width), Math.max(1, this.area.height)));
    }

    protected lateUpdate(): void {
        if (!this.material || !this.skeleton) return;
        this.updateArea();
        if (this.dirty && this.maskTex && this.buffer) {
            this.maskTex.uploadData(this.buffer);
            this.dirty = false;
        }
        // sp.Skeleton sinh material instance riêng theo blend mode từ customMaterial -> set cho tất cả
        this.applyProps(this.material);
        const cache = (this.skeleton as any)._materialCache;
        if (cache) for (const k in cache) this.applyProps(cache[k]);
    }

    protected onDestroy(): void {
        if (this.maskTex) this.maskTex.destroy();
        this.maskTex = null;
    }
}
