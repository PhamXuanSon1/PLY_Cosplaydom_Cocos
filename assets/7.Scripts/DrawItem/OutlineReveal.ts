import { _decorator, Component, Graphics, Mask, Node, UITransform, Vec3, CCFloat } from 'cc';
const { ccclass, property, requireComponent } = _decorator;

/**
 * Đường viền hiện dần theo đầu bút / đầu dao (VD vẽ rập trên vải, cắt theo nét vẽ).
 *
 * Gắn lên node Mask kiểu GRAPHICS_STENCIL, ảnh cần hiện là các node con trong `content`.
 * Đường viền khai báo bằng list điểm; đầu bút đi qua điểm nào thì mở vùng quanh điểm đó,
 * nên nét vẽ luôn trùng khít đường viền và không bị đứt dù kéo nhanh.
 */
@ccclass('OutlineReveal')
@requireComponent(Mask)
export class OutlineReveal extends Component {
    @property({ type: Node, tooltip: 'Node cha của các ảnh cần hiện dần' })
    public content: Node | null = null;

    @property({ multiline: true, tooltip: 'Các điểm trên đường viền (toạ độ local), đi theo thứ tự nét vẽ, dạng "x,y;x,y;...". Nhiều nét rời nhau thì ngăn bằng dấu |' })
    public points: string = '';

    @property({ type: CCFloat, tooltip: 'Bán kính vùng được mở quanh mỗi điểm (px). Nên lớn hơn khoảng cách giữa 2 điểm.' })
    public dotRadius: number = 16;

    private pts: { x: number, y: number, hit: boolean, line: number }[] = [];
    private hits: number = 0;
    private graphics: Graphics | null = null;

    protected onLoad(): void {
        this.parse();
        if (this.content && this.hits === 0) this.content.active = false;
    }

    private parse(): void {
        if (this.pts.length > 0) return;
        this.points.split('|').forEach((group, line) => {
            for (const s of group.split(';')) {
                const [x, y] = s.split(',').map(Number);
                if (!isNaN(x) && !isNaN(y)) this.pts.push({ x, y, hit: false, line });
            }
        });
    }

    /** Phần đường viền đã đi qua (0..1). */
    public get progress(): number {
        return this.pts.length > 0 ? this.hits / this.pts.length : 1;
    }

    /** Đầu bút đi từ `from` tới `to` (world). Trả về true nếu mở thêm được đoạn viền mới. */
    public paint(from: Vec3 | null, to: Vec3, radius: number): boolean {
        this.parse();
        const ui = this.getComponent(UITransform)!;
        const b = ui.convertToNodeSpaceAR(to);
        const a = from ? ui.convertToNodeSpaceAR(from) : b;
        const r = radius / (Math.abs(this.node.worldScale.x) || 1);
        const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy;
        let changed = false;
        for (const p of this.pts) {
            if (p.hit) continue;
            const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
            const ex = p.x - (a.x + dx * t), ey = p.y - (a.y + dy * t);
            if (ex * ex + ey * ey > r * r) continue;
            this.open(p);
            changed = true;
        }
        if (changed) this.flush();
        return changed;
    }

    /** Đường cho bàn tay gợi ý: nét đầu tiên còn dở, chỉ lấy các đoạn chưa vẽ (world). */
    public getHintPath(maxPoints: number = 16): Vec3[] {
        this.parse();
        const first = this.pts.find(p => !p.hit);
        if (!first) return [];
        const rest = this.pts.filter(p => !p.hit && p.line === first.line);
        const step = Math.max(1, Math.ceil(rest.length / maxPoints));
        const ui = this.getComponent(UITransform)!;
        return rest.filter((_, i) => i % step === 0 || i === rest.length - 1).map(p => ui.convertToWorldSpaceAR(new Vec3(p.x, p.y, 0)));
    }

    /** Hiện nốt phần còn lại. */
    public fillAll(): void {
        this.parse();
        for (const p of this.pts) if (!p.hit) this.open(p);
        this.flush();
    }

    private open(p: { x: number, y: number, hit: boolean }): void {
        p.hit = true;
        this.hits++;
        if (!this.graphics) this.graphics = this.getComponent(Graphics);
        if (this.graphics) this.graphics.circle(p.x, p.y, this.dotRadius);
    }

    private flush(): void {
        if (this.graphics) this.graphics.fill();
        if (this.content) this.content.active = true;
    }
}
