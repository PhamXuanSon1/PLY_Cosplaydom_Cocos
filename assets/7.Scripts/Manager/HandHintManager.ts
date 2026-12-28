import { _decorator, Component, Node, CCFloat, Animation, tween, Tween, Vec3, AnimationClip, Camera, view, director, Graphics, Color, UITransform } from 'cc';
import { DrawItemManager } from './DrawItemManager';
import { DrawInputManager } from './DrawInputManager';
import { DrawItemController, DrawItemType } from '../DrawItem/DrawItemController';
import { MakeupTarget } from '../DrawItem/MakeupTarget';
import { IntroLogo } from '../Intro/IntroLogo';

const { ccclass, property, executeInEditMode } = _decorator;

/**
 * Cấu hình thứ tự gợi ý cho từng Map (port từ HandHintManager.MapHintConfig).
 */
@ccclass('MapHintConfig')
export class MapHintConfig {
    @property({ displayName: 'Map Name' })
    public mapName: string = 'New Map';

    @property({
        type: CCFloat,
        displayName: 'Custom Delay 1st Item Of Map',
        tooltip: 'Thời gian chờ (giây) trước khi gợi ý MÓN ĐẦU TIÊN của Map này (lúc chưa món nào trong map hoàn thành). Từ món thứ 2 trở đi dùng Delay Before Hint chung. Nếu <= 0 (mặc định -1) thì món đầu tiên cũng dùng Delay Before Hint chung.'
    })
    // Giữ tên biến cũ để không mất dữ liệu đã lưu trong scene
    public customDelayBeforeHint: number = -1;

    @property({
        type: [DrawItemController],
        displayName: 'Ordered Hint Items',
        tooltip: 'Danh sách DrawItemController theo đúng thứ tự muốn hiện bàn tay gợi ý.'
    })
    public orderedHintItems: DrawItemController[] = [];

    @property({
        displayName: 'Sort Left To Right',
        tooltip: 'BẬT: Bàn tay sẽ ưu tiên gợi ý món đồ ĐANG CHƯA HOÀN THÀNH nằm ở vị trí TRÁI NHẤT trên màn hình (dựa theo toạ độ X).\nTẮT: Gợi ý sẽ chạy đúng theo thứ tự trong mảng Ordered Hint Items ở trên.'
    })
    public sortLeftToRight: boolean = false;
}

/**
 * HandHintManager - port từ HandHintManager.cs (Unity).
 * - DOTween -> cocos `tween`. Animator trigger -> Animation.play(clipName).
 * - static Instance + đăng ký globalThis để khớp các caller cũ (DrawInputManager, MakeupTarget).
 *
 * LƯU Ý: circleRadius / dragAwayHintDistance là khoảng cách theo world-space. Unity dùng "unit",
 * còn Cocos 2D dùng "pixel" nên các giá trị này cần chỉnh lại (to hơn) trong Inspector cho hợp màn hình.
 */
@ccclass('HandHintManager')
@executeInEditMode
export class HandHintManager extends Component {

    public static Instance: HandHintManager | null = null;

    @property({
        type: Node,
        group: { name: '1. UI Objects', id: 'uiObjects' },
        displayName: 'Hand Icon',
        tooltip: 'Node icon bàn tay gợi ý'
    })
    public handIcon: Node | null = null;

    @property({
        type: Node,
        group: { name: '1. UI Objects', id: 'uiObjects' },
        displayName: 'Hand Animator',
        tooltip: 'Node chứa Animation của bàn tay'
    })
    public handAnimator: Node | null = null;

    @property({
        type: AnimationClip,
        group: { name: '1. UI Objects', id: 'uiObjects' },
        displayName: 'Click Anim Clip',
        tooltip: 'Clip animation nhấp ngón tay (Nhớ set Wrap Mode là Loop)'
    })
    public clickAnimationClip: AnimationClip | null = null;

    @property({ type: CCFloat, group: { name: '2. Hint Settings', id: 'hintSettings' }, displayName: 'Delay Before Hint' })
    public delayBeforeHint: number = 2.5;

    @property({
        type: CCFloat, group: { name: '2. Hint Settings', id: 'hintSettings' },
        displayName: 'Circle Radius',
        tooltip: 'Bán kính vòng xoay chà xát (world-space, cần chỉnh to cho Cocos pixel)'
    })
    public circleRadius: number = 100;

    @property({
        type: CCFloat, group: { name: '2. Hint Settings', id: 'hintSettings' },
        displayName: 'Circle Duration',
        tooltip: 'Thời gian hoàn thành 1 vòng xoay (càng lớn thì xoay càng chậm)'
    })
    public circleDuration: number = 1.5;

    @property({
        type: CCFloat, group: { name: '2. Hint Settings', id: 'hintSettings' },
        displayName: 'Drag Duration',
        tooltip: 'Thời gian di chuyển tay từ đồ vật đến đích (càng lớn kéo càng chậm)'
    })
    public dragDuration: number = 1.5;

    @property({
        type: CCFloat, group: { name: '2. Hint Settings', id: 'hintSettings' },
        displayName: 'Drag Away Hint Distance',
        tooltip: 'Khoảng cách kéo tay cho item loại DragAwayToFade (world-space pixel)'
    })
    public dragAwayHintDistance: number = 200;

    @property({
        group: { name: '2. Hint Settings', id: 'hintSettings' },
        displayName: 'Show Hint Path',
        tooltip: 'Bật ô này để hiển thị toàn bộ đường bay/quỹ đạo kéo và vòng xoay gợi ý của Map hiện tại trên Editor/Game.'
    })
    public showHintPath: boolean = false;

    @property({
        type: [MapHintConfig],
        group: { name: '3. Hints Per Map', id: 'hintsPerMap' },
        displayName: 'Map Hints',
        tooltip: 'Thứ tự gợi ý của từng map, cùng thứ tự với list Maps của GameManager.'
    })
    public mapHints: MapHintConfig[] = [];

    private currentStatus: string = 'Đang rảnh (Idle)';
    private idleTime: number = 0;
    private isCounting: boolean = false;
    /** Tư thế gốc của các node con trong bàn tay (clip Click animate position/eulerAngles của Hand_Drag). */
    private handRestPose: { node: Node, pos: Vec3, euler: Vec3, scale: Vec3 }[] = [];

    protected onLoad(): void {
        HandHintManager.Instance = this;
        (globalThis as any).HandHintManager = HandHintManager;

        if (this.handIcon != null) this.handIcon.active = false;

        const root = this.handAnimator || this.handIcon;
        if (root != null) {
            const collect = (n: Node) => {
                this.handRestPose.push({ node: n, pos: n.position.clone(), euler: n.eulerAngles.clone(), scale: n.scale.clone() });
                n.children.forEach(collect);
            };
            root.children.forEach(collect);
        }
    }

    /** Dừng anim của tay và trả các node con về tư thế gốc, tránh tay bị nghiêng/lệch khi clip Click bị cắt ngang. */
    private playClickAnim = (): void => {
        const handAnim = this.handAnimator ? this.handAnimator.getComponent(Animation) : null;
        if (handAnim && this.clickAnimationClip) {
            if (!handAnim.getState(this.clickAnimationClip.name)) {
                handAnim.createState(this.clickAnimationClip, this.clickAnimationClip.name);
            }
            handAnim.play(this.clickAnimationClip.name);
        }
    };

    private resetHandPose(): void {
        this.unschedule(this.playClickAnim);
        const handAnim = this.handAnimator ? this.handAnimator.getComponent(Animation) : null;
        if (handAnim) handAnim.stop();
        for (const p of this.handRestPose) {
            if (!p.node || !p.node.isValid) continue;
            p.node.setPosition(p.pos);
            p.node.setRotationFromEuler(p.euler);
            p.node.setScale(p.scale);
        }
    }

    private getDrawItemMgr(): DrawItemManager | null {
        return DrawItemManager.Instance || (globalThis as any).DrawItemManager?.Instance || (window as any).DrawItemManager?.Instance || null;
    }

    public getMapConfig(mapIndex: number): MapHintConfig | null {
        return this.mapHints[mapIndex] || null;
    }

    public getCurrentMapDelay(): number {
        const drawItemMgr = this.getDrawItemMgr();
        const mapIndex = drawItemMgr ? drawItemMgr.currentMapIndex : 0;
        const config = this.getMapConfig(mapIndex);
        // Custom delay chỉ áp cho món đầu tiên của map, các món sau dùng delay chung
        if (config && config.customDelayBeforeHint > 0 && this.isFirstItemOfMap(mapIndex)) {
            return config.customDelayBeforeHint;
        }
        return this.delayBeforeHint;
    }

    /** true khi map chưa có món nào hoàn thành (item xong hoặc vùng tô xong) -> đang gợi ý món đầu tiên. */
    private isFirstItemOfMap(mapIndex: number): boolean {
        const drawItemMgr = this.getDrawItemMgr();
        if (!drawItemMgr || mapIndex >= drawItemMgr.mapConfigs.length) return true;
        const cfg = drawItemMgr.mapConfigs[mapIndex];
        for (const item of cfg.itemsInMap) {
            if (item && item.isCompleted) return false;
        }
        for (const target of cfg.targetsInMap) {
            if (target && target.isApplied) return false;
        }
        return true;
    }

    private introLogo: IntroLogo | null | undefined = undefined;

    protected update(dt: number): void {
        if (this.showHintPath) {
            this.updateHintPathDebug();
        } else {
            this.removeHintPathDebug();
        }

        // Chặn đếm giờ nếu người chơi đang cầm/kéo đồ vật
        const inputMgr = DrawInputManager.Instance || (globalThis as any).DrawInputManager?.Instance || (window as any).DrawInputManager?.Instance;
        if (inputMgr != null && inputMgr.currentDrawItem != null) {
            this.stopAllHintLogic();
            if (this.handIcon != null) this.handIcon.active = false;
            return;
        }

        if (this.isCounting) {
            // Logo còn đang bay vào chỗ thì chưa đếm, tránh tay hiện đè lên logo
            if (this.introLogo === undefined) this.introLogo = this.node.scene ? this.node.scene.getComponentInChildren(IntroLogo) : null;
            if (this.introLogo && this.introLogo.isValid && this.introLogo.IsPlaying) return;
            this.idleTime += dt;
            const targetDelay = this.getCurrentMapDelay();
            this.currentStatus = `Đang chờ... ${this.idleTime.toFixed(1)}s / ${targetDelay}s`;

            if (this.idleTime >= targetDelay) {
                this.isCounting = false;
                this.showHint();
            }
        }
    }

    protected onDisable(): void {
        this.removeHintPathDebug();
    }

    protected onDestroy(): void {
        this.removeHintPathDebug();
    }

    public ShowHintImmediately(): void {
        this.stopAllHintLogic();
        // Tương đương WaitForEndOfFrame rồi ShowHint
        this.scheduleOnce(this.doShowHintDelayed, 0);
    }

    private doShowHintDelayed = (): void => {
        this.showHint();
    };

    public HideHintTemporarily(): void {
        this.stopAllHintLogic();
        if (this.handIcon != null) this.handIcon.active = false;
    }

    public ShowHintWithDelay(): void {
        this.stopAllHintLogic();
        this.isCounting = true;
        this.idleTime = 0;
        this.currentStatus = 'Bắt đầu đếm thời gian: 0s';
    }

    public CheckAndAdvanceHint(): void {
        this.ShowHintWithDelay();
    }

    private stopAllHintLogic(): void {
        this.isCounting = false;
        this.unschedule(this.doShowHintDelayed);
        if (this.handIcon != null) Tween.stopAllByTarget(this.handIcon);
        this.idleTime = 0;
        this.currentStatus = 'Đã dừng (đang cầm đồ hoặc ẩn)';
    }

    public isItemVisibleOnScreen(item: DrawItemController): boolean {
        if (!item || !item.node || !item.node.activeInHierarchy) return false;

        const drawInputMgr = DrawInputManager.Instance || (globalThis as any).DrawInputManager?.Instance || (window as any).DrawInputManager?.Instance;
        const cam: Camera | null = (drawInputMgr && drawInputMgr.cam) ? drawInputMgr.cam : (director.getScene() ? director.getScene()!.getComponentInChildren(Camera) : null);

        if (cam) {
            const screenPos = new Vec3();
            cam.worldToScreen(item.node.worldPosition, screenPos);
            const visibleSize = view.getVisibleSize();
            const viewport = view.getViewportRect();

            const minX = viewport ? viewport.x : 0;
            const maxX = viewport ? (viewport.x + viewport.width) : visibleSize.width;
            const minY = viewport ? viewport.y : 0;
            const maxY = viewport ? (viewport.y + viewport.height) : visibleSize.height;

            const margin = 20;
            return screenPos.x >= (minX + margin) && screenPos.x <= (maxX - margin) &&
                   screenPos.y >= (minY + margin) && screenPos.y <= (maxY - margin);
        }

        return true;
    }

    private showHint(): void {
        this.isCounting = false;
        this.idleTime = 0;

        const drawItemMgr = this.getDrawItemMgr();
        if (drawItemMgr == null) { this.currentStatus = 'LỖI: Không có DrawItemManager!'; return; }
        if (this.handIcon == null) { this.currentStatus = 'LỖI: Chưa gán Hand Icon!'; return; }

        const mapIndex = drawItemMgr.currentMapIndex;
        const config = this.getMapConfig(mapIndex);

        if (config == null) { this.currentStatus = `Bỏ qua: không có cài đặt cho Map ${mapIndex}`; return; }

        let nextItem: DrawItemController | null = null;
        let uncompletedItems: DrawItemController[] = [];
        let hasHiddenItem = false;

        for (const item of config.orderedHintItems) {
            if (item == null) continue;
            // Item chưa hiện (VD map mới đang đợi Complete Delay của map trước mới bật lên) -> chưa chỉ, thử lại sau
            if (!item.node || !item.node.activeInHierarchy) {
                if (!item.isCompleted) hasHiddenItem = true; // item đã xong rồi bị ẩn (VD snap xong) thì bỏ qua hẳn
                continue;
            }
            // Item còn khoá (chưa xong item yêu cầu) thì chưa chỉ tay vào
            if (!item.isUnlocked()) continue;

            let isUncompleted = false;
            if (item.itemType === DrawItemType.ClickOnly ||
                item.itemType === DrawItemType.SnapToTarget ||
                item.itemType === DrawItemType.DragAwayToFade) {
                if (!item.isCompleted) {
                    isUncompleted = true;
                }
            } else { // DirectDraw, DipAndDraw
                const target = this.findTargetFor(item, mapIndex);
                if (target != null && !target.isApplied) {
                    isUncompleted = true;
                }
            }

            if (isUncompleted) {
                uncompletedItems.push(item);
            }
        }

        if (uncompletedItems.length > 0) {
            // Lọc ra các item ĐANG HIỂN THỊ TRÊN MÀN HÌNH
            const visibleUncompleted = uncompletedItems.filter(item => this.isItemVisibleOnScreen(item));

            if (visibleUncompleted.length > 0) {
                if (config.sortLeftToRight) {
                    visibleUncompleted.sort((a, b) => a.node.worldPosition.x - b.node.worldPosition.x);
                }
                nextItem = visibleUncompleted[0];
            } else {
                // Nếu không có item nào trên màn hình, chọn item đầu tiên trong danh sách chưa hoàn thành
                if (config.sortLeftToRight) {
                    uncompletedItems.sort((a, b) => a.node.worldPosition.x - b.node.worldPosition.x);
                }
                nextItem = uncompletedItems[0];
            }
        }

        if (nextItem == null && hasHiddenItem) {
            // Còn item chưa hiện lên -> đếm lại, lát nữa thử tiếp thay vì tắt hint luôn
            this.handIcon.active = false;
            this.isCounting = true;
            this.idleTime = 0;
            this.currentStatus = 'Chờ item hiện lên rồi chỉ tay...';
            return;
        }

        if (nextItem == null) {
            this.currentStatus = 'Xong: tất cả đồ vật đã làm xong hoặc list trống!';
            this.handIcon.active = false;
            return;
        }

        this.currentStatus = `Đang chỉ tay vào: ${nextItem.node.name}`;
        this.handIcon.active = true;

        // Reset Animator về mặc định
        this.resetHandPose();

        const startPos = nextItem.node.worldPosition.clone();

        if (nextItem.itemType === DrawItemType.ClickOnly) {
            this.handIcon.setWorldPosition(startPos);
            // Chạy clip (đã set Loop) sau 0.1s
            this.scheduleOnce(this.playClickAnim, 0.1);
        } else if (nextItem.itemType === DrawItemType.SnapToTarget) {
            if (nextItem.snapTarget != null) {
                this.animateDrag(startPos, nextItem.snapTarget.worldPosition.clone());
            } else {
                console.warn(`[HandHint] Chưa gán snapTarget cho ${nextItem.node.name}`);
            }
        } else if (nextItem.itemType === DrawItemType.DirectDraw) {
            const target = this.findTargetFor(nextItem, mapIndex);
            // Tay chỉ THẲNG vào chỗ cần làm. Không bù độ lệch ngón tay - đầu dụng cụ: gợi ý không vẽ dụng cụ nên bù vào sẽ thành chỉ sai chỗ
            if (target != null && nextItem.hintDragTarget != null && nextItem.hintDragTarget.isValid) {
                // Item tự chỉ điểm kéo tới (VD vòi sen: kéo lên trên đầu rồi đưa qua đưa lại cho nước rơi xuống)
                this.animateDragAndRub(startPos, nextItem.hintDragTarget.worldPosition.clone(), this.getHintWorldRadius(target));
            } else if (target != null && nextItem.progressWhenStill) {
                // VD kéo cắt, máy sấy: đưa tới nơi rồi đưa qua đưa lại trên vùng cần làm
                this.animateDragAndRub(startPos, this.getTargetPos(target), this.getHintWorldRadius(target));
            } else if (target != null) {
                const path: Vec3[] = [];
                if (nextItem.dipTarget != null && nextItem.needsDip(target.requiredMakeupID)) {
                    path.push(nextItem.dipTarget.worldPosition.clone());
                }
                const dips = path.length;
                path.push(...this.getStrokePath(target, dips > 0));
                this.animateAlong(startPos, path, dips);
            } else {
                console.warn(`[HandHint] Không tìm thấy MakeupTarget có ID ${nextItem.makeupID}`);
            }
        } else if (nextItem.itemType === DrawItemType.DipAndDraw) {
            const target = this.findTargetFor(nextItem, mapIndex);
            if (target != null && nextItem.dipTarget != null) {
                const targetPos = this.getTargetPos(target);
                const dipPos = nextItem.dipTarget.worldPosition.clone();
                this.animateDipAndDraw(startPos, dipPos, targetPos, target.continuousMode, this.getHintWorldRadius(target));
            } else {
                console.warn(`[HandHint] Thiếu MakeupTarget hoặc khay phấn cho ${nextItem.node.name}`);
            }
        } else if (nextItem.itemType === DrawItemType.DragAwayToFade) {
            this.animateDrag(startPos, startPos.clone().add(new Vec3(this.dragAwayHintDistance, 0, 0)));
        }
    }

    private getTargetPos(target: MakeupTarget): Vec3 {
        if (target == null) return new Vec3();
        return target.node.worldPosition.clone();
    }

    /**
     * Quy đổi `hintCircleRadius` sang world-space.
     *
     * `hintCircleRadius` được canh trong Editor theo LOCAL-space của MakeupTarget, và
     * MakeupTarget nằm trong nhánh `ScaleGameplay` — nhánh này bị UI.resize() nhân scale
     * theo bề ngang màn hình (portrait: width/1080, landscape: 1.1). Trong khi đó bàn tay
     * được tween bằng `worldPosition`, tức bán kính cộng thẳng vào toạ độ world.
     *
     * Trên Editor scale = 1 nên hai bên trùng nhau; lên browser scale != 1 thì vòng xoay
     * của tay lệch hẳn so với vòng tròn vẽ quanh MakeupTarget. Nhân với worldScale của
     * target để hai bên khớp ở mọi kích thước màn hình.
     */
    private getHintWorldRadius(target: MakeupTarget | null): number {
        const rawRadius = (target != null && target.hintCircleRadius > 0)
            ? target.hintCircleRadius
            : this.circleRadius;

        if (target == null || target.node == null || !target.node.isValid) return rawRadius;

        const scale = Math.abs(target.node.worldScale.x);
        return scale > 1e-6 ? rawRadius * scale : rawRadius;
    }

    private animateDrag(start: Vec3, end: Vec3): void {
        if (this.handIcon == null) return;
        this.handIcon.setWorldPosition(start);
        tween(this.handIcon)
            .to(this.dragDuration, { worldPosition: end }, { easing: 'sineInOut' })
            .call(() => this.showHint())
            .start();
    }

    /**
     * Đường tay cần đi để làm xong 1 target: theo nét vẽ, hoặc xoay tròn tại chỗ.
     * Target tô theo vùng: xoay tròn ở vùng ĐẦU TIÊN chưa tô xong (tô xong vùng đó thì lần sau chỉ sang vùng kế).
     * `sweep` (món có chấm phấn, VD cọ má): quét ngang qua mọi vùng.
     */
    private getStrokePath(target: MakeupTarget, sweep: boolean = false): Vec3[] {
        if (target.outline != null) return target.outline.getHintPath();
        const path: Vec3[] = [];
        const zones = target.spineReveal != null ? target.revealZones.filter(z => z && z.isValid) : [];
        if (zones.length > 0 && !sweep) {
            const box = (target.nextRevealZone() || zones[0]).getBoundingBoxToWorld();
            const unit = Math.abs(this.handIcon && this.handIcon.parent ? this.handIcon.parent.worldScale.x : 1) || 1;
            return this.circlePath(new Vec3(box.center.x, box.center.y, 0), Math.max(50 * unit, 0.28 * Math.sqrt(box.width * box.height)));
        }
        if (zones.length > 0) {
            for (const z of zones) {
                const r = z.getBoundingBoxToWorld();
                const rows = r.height > r.width * 1.3 ? 3 : 2;
                for (let i = 0; i < rows; i++) {
                    const y = r.yMax - r.height * (i + 0.5) / rows;
                    const l = new Vec3(r.x + r.width * 0.15, y, 0), q = new Vec3(r.xMax - r.width * 0.15, y, 0);
                    if (i % 2 === 0) path.push(l, q); else path.push(q, l);
                }
            }
            return path;
        }
        const c = this.getTargetPos(target);
        if (!target.continuousMode) return [c];
        return this.circlePath(c, this.getHintWorldRadius(target));
    }

    /** 2 vòng tròn quanh `c`. Vòng càng to càng chia nhiều đoạn để không bị gãy khúc. */
    private circlePath(c: Vec3, r: number): Vec3[] {
        const steps = Math.max(8, Math.min(24, Math.round(r / 5)));
        const path: Vec3[] = [];
        for (let i = 0; i <= steps * 2; i++) {
            const a = i * 2 * Math.PI / steps;
            path.push(new Vec3(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, 0));
        }
        return path;
    }

    /** Kéo món đồ ra, dừng chấm phấn ở `dips` điểm đầu (nếu có), rồi đi dọc đường cần tô / vẽ / cắt. */
    private animateAlong(start: Vec3, path: Vec3[], dips: number = 0): void {
        if (this.handIcon == null || path.length === 0) return;
        this.handIcon.setWorldPosition(start);
        const speed = 700 * (Math.abs(this.handIcon.parent ? this.handIcon.parent.worldScale.x : 1) || 1);
        let tw = tween(this.handIcon);
        for (let i = 0; i < path.length; i++) {
            const from = i === 0 ? start : path[i - 1];
            const travel = i <= dips; // đoạn di chuyển từ bàn lên, chưa phải nét tô
            const time = travel ? this.dragDuration * 0.7 : Math.max(0.03, Vec3.distance(from, path[i]) / speed);
            tw = travel ? tw.to(time, { worldPosition: path[i] }, { easing: 'sineInOut' }) : tw.to(time, { worldPosition: path[i] });
            if (i < dips) tw = tw.delay(0.15);
        }
        tw.call(() => this.showHint()).start();
    }

    /** Kéo tới đích rồi đưa qua đưa lại (tay luôn chuyển động, không đứng im) trước khi lặp lại. */
    private animateDragAndRub(start: Vec3, end: Vec3, radius: number): void {
        if (this.handIcon == null) return;
        this.handIcon.setWorldPosition(start);
        const r = Math.max(30 * (Math.abs(this.handIcon.parent ? this.handIcon.parent.worldScale.x : 1) || 1), radius);
        const at = (x: number, y: number) => ({ worldPosition: new Vec3(end.x + x * r, end.y + y * r, end.z) });
        const seg = this.circleDuration / 4;
        let tw = tween(this.handIcon).to(this.dragDuration, { worldPosition: end }, { easing: 'sineInOut' })
            .to(seg / 2, at(-1, 0), { easing: 'sineOut' });
        for (let i = 0; i < 2; i++) {
            tw = tw.to(seg, at(1, 0), { easing: 'sineInOut' }).to(seg, at(-1, 0), { easing: 'sineInOut' });
        }
        tw.call(() => this.showHint()).start();
    }

    private animateDipAndDraw(start: Vec3, dip: Vec3, end: Vec3, circleAtEnd: boolean, customRadius: number = 0): void {
        if (this.handIcon == null) return;
        this.handIcon.setWorldPosition(start);

        let tw = tween(this.handIcon)
            .to(this.dragDuration, { worldPosition: dip }, { easing: 'sineInOut' })
            .delay(0.2); // Nghỉ 1 chút ở điểm nhúng phấn

        if (circleAtEnd) {
            const r = customRadius > 0 ? customRadius : this.circleRadius;
            const seg = this.circleDuration / 4;
            const path = [
                end.clone().add(new Vec3(0, r, 0)),
                end.clone().add(new Vec3(-r, 0, 0)),
                end.clone().add(new Vec3(0, -r, 0)),
                end.clone().add(new Vec3(r, 0, 0)),
            ];
            tw = tw.to(this.dragDuration, { worldPosition: end.clone().add(new Vec3(r, 0, 0)) }, { easing: 'sineInOut' });
            for (let loop = 0; loop < 2; loop++) {
                for (const p of path) {
                    tw = tw.to(seg, { worldPosition: p });
                }
            }
        } else {
            tw = tw.to(this.dragDuration, { worldPosition: end }, { easing: 'sineInOut' });
        }

        tw.call(() => this.showHint()).start();
    }

    /** Target chưa xong mà item vẽ được (ID chính hoặc ID phụ). Bỏ qua target đang tắt (bước sau chưa mở). */
    private findTargetFor(item: DrawItemController, mapIndex: number): MakeupTarget | null {
        const drawItemMgr = this.getDrawItemMgr();
        if (drawItemMgr == null || mapIndex >= drawItemMgr.mapConfigs.length) return null;

        const ids = [item.makeupID, ...(item.extraMakeupIDs || [])].filter(id => !!id).map(id => id.trim().toLowerCase());
        const targets = drawItemMgr.mapConfigs[mapIndex].targetsInMap;
        for (const t of targets) {
            if (t == null || t.isApplied) continue;
            if (!t.node || !t.node.activeInHierarchy) continue;
            if (ids.indexOf(t.requiredMakeupID.trim().toLowerCase()) !== -1) {
                return t;
            }
        }
        return null;
    }

    /**
     * Tự vẽ toàn bộ đường đi và quỹ đạo gợi ý của các item trong Map hiện tại
     */
    private updateHintPathDebug(): void {
        let gNode = this.node.getChildByName('__HandHintManagerDebug__');
        if (!gNode) {
            gNode = new Node('__HandHintManagerDebug__');
            this.node.addChild(gNode);
            if (!gNode.getComponent(UITransform)) {
                gNode.addComponent(UITransform);
            }
            gNode.layer = this.node.layer;
        }

        let g = gNode.getComponent(Graphics);
        if (!g) {
            g = gNode.addComponent(Graphics);
        }

        g.clear();

        const drawItemMgr = this.getDrawItemMgr();
        const mapIndex = drawItemMgr ? drawItemMgr.currentMapIndex : 0;
        const config = this.getMapConfig(mapIndex);

        if (!config || !config.orderedHintItems || config.orderedHintItems.length === 0) return;

        const myWorldPos = this.node.worldPosition;

        for (let i = 0; i < config.orderedHintItems.length; i++) {
            const item = config.orderedHintItems[i];
            if (!item || !item.node || !item.node.isValid) continue;

            const startWorld = item.node.worldPosition;
            const startLocal = new Vec3(startWorld.x - myWorldPos.x, startWorld.y - myWorldPos.y, 0);

            // Vẽ điểm bắt đầu (vị trí item)
            g.strokeColor = new Color(255, 180, 0, 240);
            g.fillColor = new Color(255, 180, 0, 240);
            g.lineWidth = 3;
            g.circle(startLocal.x, startLocal.y, 8);
            g.fill();
            g.stroke();

            if (item.itemType === DrawItemType.ClickOnly) {
                // Click only: vòng tròn tỏa ra
                g.strokeColor = new Color(0, 255, 120, 240);
                g.lineWidth = 2;
                g.circle(startLocal.x, startLocal.y, 18);
                g.stroke();
            } else if (item.itemType === DrawItemType.SnapToTarget) {
                if (item.snapTarget && item.snapTarget.isValid) {
                    const endWorld = item.snapTarget.worldPosition;
                    const endLocal = new Vec3(endWorld.x - myWorldPos.x, endWorld.y - myWorldPos.y, 0);
                    this.drawDebugArrow(g, startLocal, endLocal, new Color(0, 200, 255, 240));

                    // Vẽ vòng tròn đích snap
                    const multiplier = (globalThis as any).DrawInputManager?.Instance?.snapRadiusMultiplier ?? 50;
                    const radius = Math.max(1, item.snapRadius * multiplier);
                    g.fillColor = new Color(0, 200, 255, 35);
                    g.strokeColor = new Color(0, 200, 255, 200);
                    g.lineWidth = 2;
                    g.circle(endLocal.x, endLocal.y, radius);
                    g.fill();
                    g.stroke();
                }
            } else if (item.itemType === DrawItemType.DirectDraw && item.hintDragTarget && item.hintDragTarget.isValid) {
                const endWorld = item.hintDragTarget.worldPosition;
                const endLocal = new Vec3(endWorld.x - myWorldPos.x, endWorld.y - myWorldPos.y, 0);
                this.drawDebugArrow(g, startLocal, endLocal, new Color(255, 200, 0, 240));
            } else if (item.itemType === DrawItemType.DirectDraw) {
                const target = this.findTargetFor(item, mapIndex);
                if (target && target.node && target.node.isValid) {
                    const endWorld = target.node.worldPosition;
                    const endLocal = new Vec3(endWorld.x - myWorldPos.x, endWorld.y - myWorldPos.y, 0);
                    this.drawDebugArrow(g, startLocal, endLocal, new Color(255, 200, 0, 240));

                    // Vẽ vòng xoay tại MakeupTarget
                    const r = this.getHintWorldRadius(target);
                    g.fillColor = new Color(255, 200, 0, 35);
                    g.strokeColor = new Color(255, 200, 0, 200);
                    g.lineWidth = 2;
                    g.circle(endLocal.x, endLocal.y, r);
                    g.fill();
                    g.stroke();
                }
            } else if (item.itemType === DrawItemType.DipAndDraw) {
                const target = this.findTargetFor(item, mapIndex);
                if (item.dipTarget && item.dipTarget.isValid) {
                    const dipWorld = item.dipTarget.worldPosition;
                    const dipLocal = new Vec3(dipWorld.x - myWorldPos.x, dipWorld.y - myWorldPos.y, 0);
                    this.drawDebugArrow(g, startLocal, dipLocal, new Color(255, 120, 0, 240));

                    if (target && target.node && target.node.isValid) {
                        const endWorld = target.node.worldPosition;
                        const endLocal = new Vec3(endWorld.x - myWorldPos.x, endWorld.y - myWorldPos.y, 0);
                        this.drawDebugArrow(g, dipLocal, endLocal, new Color(255, 200, 0, 240));

                        const r = this.getHintWorldRadius(target);
                        g.fillColor = new Color(255, 200, 0, 35);
                        g.strokeColor = new Color(255, 200, 0, 200);
                        g.lineWidth = 2;
                        g.circle(endLocal.x, endLocal.y, r);
                        g.fill();
                        g.stroke();
                    }
                }
            } else if (item.itemType === DrawItemType.DragAwayToFade) {
                const endLocal = new Vec3(startLocal.x + this.dragAwayHintDistance, startLocal.y, 0);
                this.drawDebugArrow(g, startLocal, endLocal, new Color(255, 80, 80, 240));
            }
        }
    }

    private drawDebugArrow(g: Graphics, from: Vec3, to: Vec3, color: Color = new Color(255, 200, 0, 240)): void {
        g.strokeColor = color;
        g.lineWidth = 3;
        g.moveTo(from.x, from.y);
        g.lineTo(to.x, to.y);
        g.stroke();

        // Mũi tên ở điểm đến
        const dir = new Vec3(to.x - from.x, to.y - from.y, 0);
        const len = dir.length();
        if (len > 5) {
            dir.normalize();
            const normal = new Vec3(-dir.y, dir.x, 0);
            const arrowSize = 14;
            const p1 = new Vec3(to.x - dir.x * arrowSize + normal.x * (arrowSize * 0.5), to.y - dir.y * arrowSize + normal.y * (arrowSize * 0.5), 0);
            const p2 = new Vec3(to.x - dir.x * arrowSize - normal.x * (arrowSize * 0.5), to.y - dir.y * arrowSize - normal.y * (arrowSize * 0.5), 0);

            g.moveTo(to.x, to.y);
            g.lineTo(p1.x, p1.y);
            g.moveTo(to.x, to.y);
            g.lineTo(p2.x, p2.y);
            g.stroke();
        }
    }

    private removeHintPathDebug(): void {
        const gNode = this.node.getChildByName('__HandHintManagerDebug__');
        if (gNode) gNode.destroy();

        const allDebugs = this.node.getComponentsInChildren(Graphics);
        for (const g of allDebugs) {
            if (g.node && g.node.name === '__HandHintManagerDebug__') {
                g.node.destroy();
            }
        }
    }
}
