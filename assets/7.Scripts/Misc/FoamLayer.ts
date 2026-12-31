import { _decorator, Component, Node, ParticleSystem2D, Vec3, CCFloat } from 'cc';
const { ccclass, property } = _decorator;

/**
 * Bọt trên mặt, chép theo game gốc (Level39 `Phase_1/VFX_Face/SoapBubbleZone*`):
 * các node con là "zone" bọt cố định trên mặt, mỗi zone một ParticleSystem2D (tốc độ 0, sống 2–3 s,
 * hiện mờ → đặc rồi teo lại, tối đa ~20 hạt). Zone tắt sẵn (emissionRate = 0 lúc đầu).
 * - Dụng cụ chà tới zone nào thì zone đó bắt đầu phát bọt (FoamStamp gọi `stamp(worldPos)` mỗi frame khi đang chà).
 * - Bước tạo bọt xong (`fill()` từ OnAppliedEvent của target) → bật mọi zone, bọt phủ kín mặt.
 * - `rinseTarget` (bước xả nước): từng zone ngừng phát theo tiến độ xả, hạt còn lại tự tan → bọt thưa dần; xả xong thì ngừng hết.
 */
@ccclass('FoamLayer')
export class FoamLayer extends Component {
    @property({ type: Node, tooltip: 'Node có MakeupTarget của bước xả bọt (vòi sen lần 2).' })
    public rinseTarget: Node | null = null;

    @property({ type: CCFloat, tooltip: 'Bán kính kích hoạt mỗi zone (px world): đầu dụng cụ vào trong bán kính này thì zone phát bọt.' })
    public zoneRadius: number = 120;

    @property({ type: CCFloat, tooltip: 'Số hạt / giây của mỗi zone khi đang phát.' })
    public rate: number = 8;

    private zones: { ps: ParticleSystem2D, on: boolean, cut: number, stopped: boolean }[] = [];
    private rinsed = false;

    protected onLoad(): void {
        this.zones = this.node.children
            .map(c => c.getComponent(ParticleSystem2D))
            .filter(p => !!p)
            .map(p => ({ ps: p!, on: false, cut: Math.random() * 0.85, stopped: false }));
        for (const z of this.zones) { z.ps.emissionRate = 0; z.ps.stopSystem(); }
    }

    private startZone(z: { ps: ParticleSystem2D, on: boolean }): void {
        if (z.on || this.rinsed) return;
        z.on = true;
        z.ps.emissionRate = this.rate;
        z.ps.resetSystem();
    }

    /** Đầu dụng cụ đang chà tại vị trí world: bật các zone ở gần. */
    public stamp(world: Vec3): void {
        const r2 = this.zoneRadius * this.zoneRadius;
        for (const z of this.zones) {
            if (z.on) continue;
            const p = z.ps.node.worldPosition;
            const dx = p.x - world.x, dy = p.y - world.y;
            if (dx * dx + dy * dy <= r2) this.startZone(z);
        }
    }

    /** Bước tạo bọt xong: bọt phủ kín mặt. */
    public fill(): void {
        for (const z of this.zones) this.startZone(z);
    }

    protected update(): void {
        if (this.rinsed || this.zones.length === 0) return;
        const t: any = this.rinseTarget ? this.rinseTarget.getComponent('MakeupTarget') : null;
        if (!t) return;
        const max = t.continuousMode ? t.continuousRequiredSeconds : t.requiredDrawTimes;
        const p = t.isApplied ? 1 : (max > 0 ? Math.min(1, Math.max(0, (t.CurrentDrawTimes || 0) / max)) : 0);
        if (p <= 0) return;
        // xả nước: từng zone ngừng phát, hạt còn lại tự tan (2–3 s) → bọt thưa dần
        for (const z of this.zones) {
            if (z.stopped || p < z.cut) continue;
            z.stopped = true;
            z.ps.emissionRate = 0;
            z.ps.stopSystem();
        }
        if (t.isApplied) this.rinsed = true;
    }
}
