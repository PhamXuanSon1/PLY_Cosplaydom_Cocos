import { _decorator, Component, Node, Vec3 } from 'cc';

const { ccclass, property } = _decorator;

/**
 * Giữ node này luôn ở đúng vị trí của node khác mà không cần làm con của nó.
 * VD: fx tóc rơi nằm dưới nhân vật (đúng lớp, đúng tỉ lệ) nhưng phát hạt ở mũi kéo.
 * Với ParticleSystem2D: đặt Position Type = RELATIVE để hạt đã rơi không bị lôi theo.
 */
@ccclass('FollowNode')
export class FollowNode extends Component {

    @property({ type: Node, tooltip: "Node cần bám theo (VD: TipPoint của kéo)." })
    public target: Node | null = null;

    private readonly pos: Vec3 = new Vec3();

    protected onEnable(): void {
        this.follow();
    }

    protected lateUpdate(): void {
        this.follow();
    }

    private follow(): void {
        if (!this.target || !this.target.isValid) return;
        this.target.getWorldPosition(this.pos);
        this.pos.z = this.node.worldPosition.z;
        this.node.setWorldPosition(this.pos);
    }
}
