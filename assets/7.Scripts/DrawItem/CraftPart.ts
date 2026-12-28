import { _decorator, Component, Node, CCFloat, Tween, tween, UIOpacity, Vec2, Vec3 } from 'cc';
import { HandHintManager } from '../Manager/HandHintManager';
const { ccclass, property } = _decorator;

/**
 * 1 bộ phận thú bông: cắt xong thì vải thừa rơi xuống, các miếng vải chập lại rồi mới tới bước sau (nhồi bông / khâu).
 * Gọi onCut từ On Applied Event của target cắt, onStuffed từ On Complete Event của cục bông.
 */
@ccclass('CraftPart')
export class CraftPart extends Component {
    @property({ type: Node, tooltip: 'Tấm vải + nét vẽ + nét cắt, tắt đi khi cắt xong' })
    public fabric: Node | null = null;

    @property({ type: Node, tooltip: 'Vải thừa bị khoét lỗ, rơi xuống rồi biến mất' })
    public leftover: Node | null = null;

    @property({ type: [Node], tooltip: 'Các miếng vải vừa cắt ra' })
    public pieces: Node[] = [];

    @property({ type: [Vec2], tooltip: 'Chỗ mỗi miếng bay tới để chập lại, cùng thứ tự với Pieces' })
    public pieceGoals: Vec2[] = [];

    @property({ type: [Node], tooltip: 'Bật sau khi cắt xong và các miếng đã chập (VD cục bông, hoặc vùng khâu nếu không cần nhồi bông)' })
    public afterCut: Node[] = [];

    @property({ type: [Node], tooltip: 'Bật sau khi nhồi bông (VD vùng khâu)' })
    public afterStuffed: Node[] = [];

    @property({ type: [Node], tooltip: 'Các bộ phận sau khi khâu xong, phồng lên khi vừa hiện' })
    public results: Node[] = [];

    @property({ type: CCFloat, tooltip: 'Vải thừa rơi xuống bao xa (px)' })
    public fallDistance: number = 1300;

    public onCut(): void {
        if (this.fabric) this.fabric.active = false;
        const rest = this.leftover;
        if (rest) {
            rest.active = true;
            const op = rest.getComponent(UIOpacity) || rest.addComponent(UIOpacity);
            Tween.stopAllByTarget(rest);
            tween(rest).delay(0.2).by(0.8, { position: new Vec3(0, -this.fallDistance, 0) }, { easing: 'quadIn' }).call(() => { rest.active = false; }).start();
            tween(op).delay(0.7).to(0.3, { opacity: 0 }).start();
        }
        this.pieces.forEach((n, i) => {
            if (!n) return;
            n.active = true;
            const goal = this.pieceGoals[i];
            if (goal) tween(n).delay(0.2).to(0.35, { position: new Vec3(goal.x, goal.y, 0) }, { easing: 'cubicInOut' }).start();
        });
        this.scheduleOnce(() => this.turnOn(this.afterCut), 0.55);
    }

    public onStuffed(): void {
        for (const n of this.pieces) if (n) this.puff(n);
        this.turnOn(this.afterStuffed);
    }

    /** Gọi từ On Applied Event của vùng khâu. */
    public onSewn(): void {
        for (const n of this.results) {
            if (!n || !n.active || this.puffed.indexOf(n) !== -1) continue;
            this.puffed.push(n);
            this.puff(n);
        }
    }
    private puffed: Node[] = [];

    private puff(n: Node): void {
        const s = n.scale.clone();
        n.setScale(s.x * 0.8, s.y * 0.8, 1);
        tween(n).to(0.3, { scale: s }, { easing: 'backOut' }).start();
    }

    private turnOn(list: Node[]): void {
        for (const n of list) if (n) n.active = true;
        if (HandHintManager.Instance != null) HandHintManager.Instance.ShowHintWithDelay();
    }
}
