import { _decorator, Component, Node, UITransform, Vec2, Vec3 } from 'cc';
import { FoamLayer } from './FoamLayer';
const { ccclass, property } = _decorator;

/**
 * Gắn lên node bám đầu dụng cụ tạo bọt (node làm Draw Face Effect, chỉ bật khi đang chà đúng chỗ):
 * mỗi frame báo vị trí cho FoamLayer để đặt bọt đúng chỗ vừa chạm.
 */
@ccclass('FoamStamp')
export class FoamStamp extends Component {
    @property({ type: Node, tooltip: 'Node Foam_Face (có FoamLayer).' })
    public layer: Node | null = null;

    @property({ type: UITransform, tooltip: 'Chỉ đặt bọt trong vùng này (VD target mặt). Để trống = mọi chỗ.' })
    public area: UITransform | null = null;

    private readonly tmp = new Vec3();

    protected update(): void {
        if (!this.layer) return;
        const fl = this.layer.getComponent(FoamLayer);
        if (!fl) return;
        this.node.getWorldPosition(this.tmp);
        if (this.area && !this.area.getBoundingBoxToWorld().contains(new Vec2(this.tmp.x, this.tmp.y))) return;
        fl.stamp(this.tmp);
    }
}
