import { _decorator, Component, Node, CCFloat, EventTouch, input, Input, Label, UITransform, view, Vec2, Vec3 } from 'cc';
import { DrawInputManager } from '../Manager/DrawInputManager';
import { HandHintManager } from '../Manager/HandHintManager';
import { WorldSpaceScrollbar } from '../Utils/WorldSpaceScrollbar';
import { DrawItemController } from './DrawItemController';
import { DrawItemMovement } from './DrawItemMovement';
const { ccclass, property } = _decorator;

/**
 * Khay đồ ngang ở cạnh dưới: các món xếp hàng từ trái sang, dùng xong món nào thì các món sau trượt lên lấp chỗ.
 * Khay dài hơn màn hình thì vuốt trên khay hoặc kéo thanh cuộn. Món đang cầm được giữ chỗ để thả hụt thì bay về đúng chỗ.
 * Căn cạnh dưới màn hình: thêm node khay vào Bindings (type Bottom) của UI.ts.
 */
@ccclass('ItemTray')
export class ItemTray extends Component {
    @property({ type: [Node], tooltip: 'Các món theo thứ tự trên khay (là con của node này)' })
    public items: Node[] = [];

    @property({ type: CCFloat, tooltip: 'Bề rộng 1 ô trên khay (px)' })
    public cellWidth: number = 245;

    @property({ type: CCFloat, tooltip: 'Chừa lề 2 bên (px)' })
    public padding: number = 50;

    @property({ type: CCFloat, tooltip: 'Tốc độ trượt lấp chỗ' })
    public slideSpeed: number = 12;

    @property({ type: WorldSpaceScrollbar, tooltip: 'Thanh cuộn (tuỳ chọn), tự ẩn khi mọi món đã nằm gọn trong màn hình' })
    public scrollbar: WorldSpaceScrollbar | null = null;

    @property({ type: Node, tooltip: 'Vùng vuốt ngang để cuộn (tuỳ chọn), VD mặt khay' })
    public swipeArea: Node | null = null;

    @property({ type: Label, tooltip: 'Chữ đếm "đã xong/tổng" (tuỳ chọn)' })
    public counter: Label | null = null;

    private isLaidOut: boolean = false;
    private scroll: number = 0;
    private barValue: number = 0;
    private shownDone: number = -1;

    protected onEnable(): void {
        this.isLaidOut = false;
        // Nghe input toàn cục: nếu gắn touch vào node mặt khay thì Cocos nuốt sự kiện, DrawInputManager không cầm được đồ
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    }

    protected onDisable(): void {
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    }

    private isSwiping: boolean = false;

    private onTouchStart(event: EventTouch): void {
        const ui = this.swipeArea ? this.swipeArea.getComponent(UITransform) : null;
        const p = event.getUILocation();
        this.isSwiping = !!ui && ui.getBoundingBoxToWorld().contains(new Vec2(p.x, p.y));
    }

    private onTouchMove(event: EventTouch): void {
        if (!this.isSwiping || (DrawInputManager.Instance != null && DrawInputManager.Instance.currentDrawItem != null)) return;
        this.scroll -= event.getUIDelta().x / (Math.abs(this.node.worldScale.x) || 1);
    }

    protected update(dt: number): void {
        const left = this.items.filter(n => n && n.isValid && !this.isDone(n));
        this.updateCounter(this.items.length - left.length);

        const width = view.getVisibleSize().width / (Math.abs(this.node.worldScale.x) || 1);
        const total = left.length * this.cellWidth;
        const maxScroll = Math.max(0, total - (width - this.padding * 2));
        this.updateScroll(maxScroll);

        const start = (maxScroll > 0 ? -width * 0.5 + this.padding : -total * 0.5) + this.cellWidth * 0.5 - this.scroll;
        const k = this.isLaidOut ? Math.min(1, dt * this.slideSpeed) : 1;
        left.forEach((n, i) => {
            const x = start + i * this.cellWidth;
            const move = n.getComponent(DrawItemMovement);
            // Món đang cầm / đang bay về nằm ở node khác: chỉ cập nhật chỗ để quay về
            if (move) move.SpawnLocalPos = new Vec3(x, move.SpawnLocalPos.y, move.SpawnLocalPos.z);
            if (n.parent !== this.node) return;
            const p = n.position;
            const nx = Math.abs(x - p.x) < 0.5 ? x : p.x + (x - p.x) * k;
            if (nx !== p.x) n.setPosition(nx, p.y, p.z);
        });
        this.isLaidOut = true;
    }

    private updateScroll(maxScroll: number): void {
        const bar = this.scrollbar;
        if (bar && bar.node.active !== maxScroll > 0) bar.node.active = maxScroll > 0;
        const before = this.scroll;
        // Người chơi vừa kéo thanh cuộn -> khay theo thanh; ngược lại thanh theo khay
        if (bar && maxScroll > 0 && Math.abs(bar.normalizedValue - this.barValue) > 0.0001) this.scroll = bar.normalizedValue * maxScroll;
        this.scroll = Math.max(0, Math.min(maxScroll, this.scroll));
        if (bar && maxScroll > 0) {
            bar.SetNormalizedValue(this.scroll / maxScroll);
            this.barValue = bar.normalizedValue;
        }
        if (Math.abs(before - this.scroll) > 1 && HandHintManager.Instance != null) HandHintManager.Instance.ShowHintWithDelay();
    }

    private updateCounter(done: number): void {
        if (!this.counter || done === this.shownDone) return;
        this.shownDone = done;
        this.counter.string = `${done}/${this.items.length}`;
    }

    private isDone(n: Node): boolean {
        const c = n.getComponent(DrawItemController);
        return !!c && c.isCompleted;
    }
}
