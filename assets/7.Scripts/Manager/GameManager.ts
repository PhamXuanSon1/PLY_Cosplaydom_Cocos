import { _decorator, Component, Node, CCFloat, Animation, EventHandler, Tween } from 'cc';
import { DrawItemManager } from './DrawItemManager';
import { DrawInputManager } from './DrawInputManager';
import { HandHintManager } from './HandHintManager';
import { GameController } from '../Tool/GameController';
import { AppLovinAnalytics } from '../Tool/AppLovinAnalytics';

const { ccclass, property } = _decorator;

/**
 * 1 bước trong chuỗi animation chuyển Map 2 -> Map 3 (port từ GameManager.AnimSequenceStep).
 */
@ccclass('AnimSequenceStep')
export class AnimSequenceStep {
    @property({
        type: Node,
        displayName: 'Target Animator',
        tooltip: 'Node chứa Animation cần chạy (có thể để trống nếu chỉ dùng Event)'
    })
    public targetAnimator: Node | null = null;

    @property({
        displayName: 'Clip / Trigger Name',
        tooltip: 'Tên Animation Clip để phát (tương đương Trigger bên Unity, VD: Play)'
    })
    public triggerName: string = 'Play';

    @property({
        type: CCFloat,
        displayName: 'Delay After',
        tooltip: 'Thời gian chờ TRƯỚC KHI chạy bước tiếp theo (hoặc trước khi tự chuyển sang Map 3)'
    })
    public delayAfter: number = 1;

    @property({
        type: [EventHandler],
        displayName: 'On Step Start',
        tooltip: 'Event tuỳ chọn để gọi thêm logic (bật/tắt object, phát âm thanh...)'
    })
    public onStepStart: EventHandler[] = [];
}

/**
 * GameManager - port từ GameManager.cs (Unity).
 * - Đã bỏ Luna (LunaPlaygroundField, LifeCycle, Playable) & AppLovinAnalytics.
 * - static instance (chữ thường) + đăng ký globalThis để khớp các caller cũ
 *   (DrawInputManager tra cứu qua (globalThis as any).GameManager.instance).
 */
@ccclass('GameManager')
export class GameManager extends Component {

    public static instance: GameManager | null = null;

    @property({
        group: { name: '1. Build Settings', id: 'buildSettings' },
        displayName: 'Is Google Build',
        tooltip: 'Build kênh Google qua Playable Ads Builder sẽ tự bật (window.IS_GOOGLE_BUILD), không cần tick.\nChỉ tick để test chế độ Google trong editor/preview (sẽ tắt các object/behaviour trong danh sách bên dưới)'
    })
    public isGoogleBuild: boolean = false;

    @property({
        group: { name: '1. Build Settings', id: 'buildSettings' },
        displayName: 'Has Map Intro',
        tooltip: 'Bật: vào game hiện Map Intro, click đầu tiên chạy anim intro rồi mới sang Map 1.\nTắt: vào game là Map 1 luôn, click đầu tiên xử lý input ngay.'
    })
    public hasMapIntro: boolean = true;

    @property({
        type: [Node],
        group: { name: '1. Build Settings', id: 'buildSettings' },
        displayName: 'Google Disabled Objects',
        tooltip: 'Các Node sẽ bị tắt khi isGoogleBuild = true'
    })
    public googleDisabledObjects: Node[] = [];

    @property({
        type: [Component],
        group: { name: '1. Build Settings', id: 'buildSettings' },
        displayName: 'Google Disabled Behaviours',
        tooltip: 'Các Component sẽ bị disable khi isGoogleBuild = true'
    })
    public googleDisabledBehaviours: Component[] = [];

    @property({ type: [Node], group: { name: '2. Map Objects', id: 'mapObjects' }, displayName: 'List Object In Intro' })
    public listObjectInIntro: Node[] = [];
    @property({ type: [Node], group: { name: '2. Map Objects', id: 'mapObjects' }, displayName: 'List Object In Map1' })
    public listObjectInMap1: Node[] = [];
    @property({ type: [Node], group: { name: '2. Map Objects', id: 'mapObjects' }, displayName: 'List Object In Map2' })
    public listObjectInMap2: Node[] = [];
    @property({ type: [Node], group: { name: '2. Map Objects', id: 'mapObjects' }, displayName: 'List Object In Map3' })
    public listObjectInMap3: Node[] = [];
    @property({ type: [Node], group: { name: '2. Map Objects', id: 'mapObjects' }, displayName: 'List Object In Map4' })
    public listObjectInMap4: Node[] = [];

    @property({
        group: { name: '3. Map2 -> Map3 Sequence', id: 'map2to3' },
        displayName: 'Auto Switch To Map3 At End',
        tooltip: 'Nếu tắt, game sẽ KHÔNG tự bật Map 3 ở cuối chuỗi. Bạn phải tự gọi TurnOnMap3() qua Event.'
    })
    public autoSwitchToMap3AtEnd: boolean = true;

    @property({
        type: [AnimSequenceStep],
        group: { name: '3. Map2 -> Map3 Sequence', id: 'map2to3' },
        displayName: 'Map2 To Map3 Sequence'
    })
    public map2ToMap3Sequence: AnimSequenceStep[] = [];

    protected onLoad(): void {
        GameManager.instance = this;
        (globalThis as any).GameManager = GameManager;

        // Tự động nhận diện Google Build nếu build qua Playable Ads Adapter (injected window.IS_GOOGLE_BUILD hoặc window.clickTag)
        if (typeof window !== 'undefined' && ((window as any).IS_GOOGLE_BUILD === true || typeof (window as any).clickTag !== 'undefined')) {
            this.isGoogleBuild = true;
        }

        this.applyGoogleBuildSettings();
    }

    protected start(): void {
        if (this.isGoogleBuild) {
            this.applyGoogleBuildSettings();
        }

        // Trạng thái map ban đầu do code quyết định theo hasMapIntro, không phụ thuộc node active/deactive tay trong editor
        if (this.hasMapIntro) {
            this.TurnOnIntro();
        } else {
            this.TurnOnMap1(false);
            // Không có intro: hint không hiện ngay mà đếm delayBeforeHint từ lúc mở game
            if (HandHintManager.Instance != null) HandHintManager.Instance.ShowHintWithDelay();
        }
    }

    public applyGoogleBuildSettings(): void {
        if (!this.isGoogleBuild) return;

        for (const obj of this.googleDisabledObjects) {
            if (obj != null) obj.active = false;
        }
        for (const comp of this.googleDisabledBehaviours) {
            if (comp != null) {
                comp.enabled = false;

                // Tắt playOnLoad = false và stop() nếu là Animation
                if ('playOnLoad' in comp) {
                    (comp as any).playOnLoad = false;
                }
                if (typeof (comp as any).stop === 'function') {
                    (comp as any).stop();
                }

                if (comp.node) {
                    const anim = comp.getComponent(Animation);
                    if (anim) {
                        anim.playOnLoad = false;
                        anim.stop();
                    }
                    Tween.stopAllByTarget(comp.node);
                }
                Tween.stopAllByTarget(comp);
            }
        }
    }

    @property({ type: GameController, group: { name: '1. Build Settings', id: 'buildSettings' }, displayName: 'Game Controller' })
    public gameController: GameController | null = null;

    /** CTA ra Store. */
    public GotoStore(): void {
        console.log("Gotostore");
        AppLovinAnalytics.ctaClicked();
        if (this.gameController) {
            this.gameController.redirectToStore();
        } else {
            const gc = this.getComponent(GameController);
            if (gc) {
                gc.redirectToStore();
            } else {
                console.warn("[GameManager] Không tìm thấy GameController để gọi redirectToStore!");
            }
        }
    }

    /** Bật/tắt cả 1 danh sách Node (tôn trọng googleDisabledObjects khi bật). */
    public SetListActive(list: Node[], isActive: boolean): void {
        if (!list) return;
        for (const obj of list) {
            if (obj != null) {
                if (isActive && this.isGoogleBuild && this.googleDisabledObjects.indexOf(obj) !== -1) {
                    obj.active = false;
                    continue;
                }
                obj.active = isActive;
            }
        }
    }

    public TurnOnIntro(): void {
        this.SetListActive(this.listObjectInMap1, false);
        this.SetListActive(this.listObjectInMap2, false);
        this.SetListActive(this.listObjectInMap3, false);
        this.SetListActive(this.listObjectInMap4, false);
        this.SetListActive(this.listObjectInIntro, true);
    }

    public TurnOnMap1(showHint: boolean = true): void {
        this.SetListActive(this.listObjectInIntro, false);
        this.SetListActive(this.listObjectInMap2, false);
        this.SetListActive(this.listObjectInMap3, false);
        this.SetListActive(this.listObjectInMap4, false);
        this.SetListActive(this.listObjectInMap1, true);
        if (showHint && HandHintManager.Instance != null) HandHintManager.Instance.ShowHintWithDelay();
    }

    public TurnOnMap2(): void {
        this.SetListActive(this.listObjectInIntro, false);
        this.SetListActive(this.listObjectInMap1, false);
        this.SetListActive(this.listObjectInMap3, false);
        this.SetListActive(this.listObjectInMap4, false);
        this.SetListActive(this.listObjectInMap2, true);

        if (DrawItemManager.Instance != null) DrawItemManager.Instance.currentMapIndex = 1;
        if (HandHintManager.Instance != null) HandHintManager.Instance.ShowHintWithDelay();
    }

    public TurnOnMap3(): void {
        this.SetListActive(this.listObjectInIntro, false);
        this.SetListActive(this.listObjectInMap1, false);
        this.SetListActive(this.listObjectInMap2, false);
        // Tắt Map4 TRƯỚC khi bật Map3: 2 list dùng chung node (nhân vật, BG, bàn...) sẽ không bị tắt nhầm
        this.SetListActive(this.listObjectInMap4, false);
        this.SetListActive(this.listObjectInMap3, true);

        if (DrawItemManager.Instance != null) DrawItemManager.Instance.currentMapIndex = 2;
        if (HandHintManager.Instance != null) HandHintManager.Instance.ShowHintWithDelay();
    }

    public TurnOnMap4(): void {
        this.SetListActive(this.listObjectInIntro, false);
        this.SetListActive(this.listObjectInMap1, false);
        this.SetListActive(this.listObjectInMap2, false);
        this.SetListActive(this.listObjectInMap3, false);
        this.SetListActive(this.listObjectInMap4, true);

        if (DrawItemManager.Instance != null) DrawItemManager.Instance.currentMapIndex = 3;
        if (HandHintManager.Instance != null) HandHintManager.Instance.ShowHintWithDelay();
        if (DrawInputManager.Instance != null) DrawInputManager.Instance.enableGoToStoreOnClick();
    }

    public GoToMap3WithAnimation(): void {
        if (DrawInputManager.Instance != null) DrawInputManager.Instance.forceDropItem();
        void this.runMap2ToMap3Sequence();
    }

    private async runMap2ToMap3Sequence(): Promise<void> {
        if (this.map2ToMap3Sequence && this.map2ToMap3Sequence.length > 0) {
            for (const step of this.map2ToMap3Sequence) {
                if (step.targetAnimator && step.triggerName) {
                    const anim = step.targetAnimator.getComponent(Animation);
                    if (anim) anim.play(step.triggerName);
                }

                EventHandler.emitEvents(step.onStepStart);

                if (step.delayAfter > 0) {
                    await this.delay(step.delayAfter);
                }
            }
        }

        // Sau khi chạy hết chuỗi (hoặc nếu chuỗi trống), tự bật Map 3 nếu được phép
        if (this.autoSwitchToMap3AtEnd) {
            this.TurnOnMap3();
        }
    }

    /** Promise delay dựa trên scheduleOnce (thay cho WaitForSeconds của Unity). */
    private delay(seconds: number): Promise<void> {
        return new Promise((resolve) => {
            this.scheduleOnce(() => resolve(), seconds);
        });
    }

    // Khai báo UI cho custom inspector (extension ply-inspector). Không hard-code trong extension.
    public getInspectorConfig() {
        return {
            sections: [
                { header: '1. Build Settings', props: ['isGoogleBuild', 'hasMapIntro', 'googleDisabledObjects', 'googleDisabledBehaviours', 'gameController'] },
                { header: '2. Map Objects', props: ['listObjectInIntro', 'listObjectInMap1', 'listObjectInMap2', 'listObjectInMap3', 'listObjectInMap4'] },
                { header: '3. Map2 → Map3 Sequence', props: ['autoSwitchToMap3AtEnd', 'map2ToMap3Sequence'] },
            ],
            buttonsHeader: '4. Công cụ Test Map',
            buttons: [
                { label: 'Chỉ bật Intro', method: 'TurnOnIntro', color: 'primary' },
                { label: 'Chỉ bật Map 1', method: 'TurnOnMap1', color: 'success' },
                { label: 'Chỉ bật Map 2', method: 'TurnOnMap2', color: 'warn' },
                { label: 'Chỉ bật Map 3', method: 'TurnOnMap3', color: 'warn' },
                { label: 'Chỉ bật Map 4', method: 'TurnOnMap4', color: 'danger' },
            ],
        };
    }
}
