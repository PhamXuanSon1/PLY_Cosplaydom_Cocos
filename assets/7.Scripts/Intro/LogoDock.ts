import { _decorator, CCFloat, Component, easing, Node, Vec3 } from 'cc';
const { ccclass, property } = _decorator;

/**
 * Gắn vào node logo. Đang ở màn intro thì logo nằm GIỮA bề ngang màn hình, vào màn chơi thì trượt về chỗ đặt trong scene.
 * Tính lại mỗi frame nên xoay ngang / dọc vẫn đúng giữa. IntroLogo bay tới đúng chỗ logo đang đứng.
 */
@ccclass('LogoDock')
export class LogoDock extends Component {
    @property({ type: Node, displayName: 'Intro Node', tooltip: 'Node màn intro. Node này đang bật = đang ở intro.' })
    public introNode: Node | null = null;

    @property({ type: Node, displayName: 'Screen Center', tooltip: 'Node nằm giữa màn hình (Canvas).' })
    public screenCenter: Node | null = null;

    @property({ type: CCFloat, min: 0, displayName: 'Slide Duration', tooltip: 'Thời gian trượt từ giữa về chỗ của logo khi vào màn chơi (giây).' })
    public slideDuration: number = 0.5;

    private readonly home = new Vec3();
    private readonly p = new Vec3();
    private k = 0; // 1 = giữa màn hình, 0 = chỗ đặt trong scene
    private age = 0;

    protected onLoad(): void {
        this.home.set(this.node.position);
    }

    protected lateUpdate(dt: number): void {
        const inIntro = !!this.introNode && this.introNode.activeInHierarchy;
        this.age += dt;
        // Lúc mới mở GameManager còn đang chọn màn: đặt thẳng, không trượt
        if (inIntro || this.age < 0.3 || this.slideDuration <= 0) this.k = inIntro ? 1 : 0;
        else this.k = Math.max(0, this.k - dt / this.slideDuration);

        let x = this.home.x;
        const parent = this.node.parent;
        if (this.k > 0 && this.screenCenter && parent) {
            parent.inverseTransformPoint(this.p, this.screenCenter.worldPosition);
            x += (this.p.x - x) * easing.cubicInOut(this.k);
        }
        const now = this.node.position;
        if (Math.abs(now.x - x) > 0.01) this.node.setPosition(x, now.y, now.z);
    }
}
