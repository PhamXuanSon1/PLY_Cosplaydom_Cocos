import { _decorator, Component, Node, CCFloat, CCInteger, Animation, EventHandler, Tween, tween, UIOpacity, Vec2, Vec3, view } from 'cc';
import { EDITOR_NOT_IN_PREVIEW, PREVIEW } from 'cc/env';
import { DrawItemManager } from './DrawItemManager';
import { DrawInputManager } from './DrawInputManager';
import { HandHintManager } from './HandHintManager';
import { GameController } from '../Tool/GameController';
import { AppLovinAnalytics } from '../Tool/AppLovinAnalytics';

const { ccclass, property } = _decorator;

/** Tư thế của 1 node khi vào map (VD nhân vật cận mặt / toàn thân, nền phóng to). */
@ccclass('MapPose')
export class MapPose {
    @property({ type: Node, displayName: 'Node' })
    public node: Node | null = null;

    @property({ displayName: 'Position' })
    public position: Vec2 = new Vec2();

    @property({ type: CCFloat, displayName: 'Scale' })
    public scale: number = 1;
}

/** 1 map = 1 cảnh. Mỗi lần chuyển cảnh (đổi nền / đổi lượt đồ trên bàn) là 1 map riêng. */
@ccclass('GameMap')
export class GameMap {
    @property({ displayName: 'Map Name', tooltip: 'Tên map, hiện trên nút của Công cụ Test Map' })
    public mapName: string = 'New Map';

    @property({ type: [Node], displayName: 'Objects', tooltip: 'Các node được BẬT ở map này. Node của map khác mà không có ở đây sẽ tự tắt.' })
    public objects: Node[] = [];

    @property({ type: [MapPose], displayName: 'Poses', tooltip: 'Tư thế các node khi vào map (VD zoom nhân vật). Để trống = giữ tư thế của map trước.' })
    public poses: MapPose[] = [];

    @property({ type: CCFloat, displayName: 'Pose Duration', tooltip: 'Thời gian chạy tới tư thế mới (giây)' })
    public poseDuration: number = 0.6;

    @property({ displayName: 'Open Store', tooltip: 'BẬT: từ map này chạm vào đâu cũng ra store.' })
    public openStore: boolean = false;

    @property({ type: [EventHandler], displayName: 'On Map Start', tooltip: 'Gọi khi vừa vào map' })
    public onMapStart: EventHandler[] = [];
}

/**
 * GameManager - port từ GameManager.cs (Unity).
 * - Số map không giới hạn: list `maps`, mỗi lần chuyển cảnh là 1 map.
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
        type: CCInteger,
        min: 0,
        group: { name: '1. Build Settings', id: 'buildSettings' },
        displayName: 'Store From Map',
        tooltip: 'Từ map số mấy (đếm từ 1) thì chạm đâu cũng ra store. VD: 2 = chơi xong map 1, sang map 2 chạm là ra store (bản 1stClickMap2).\n0 = theo ô Open Store của từng map.'
    })
    public storeFromMap: number = 0;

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
    @property({
        type: [Node],
        group: { name: '2. Map Objects', id: 'mapObjects' },
        displayName: 'No Intro: Show On Map 1',
        tooltip: 'Bản không intro (Has Map Intro tắt): hiện thêm các node này ở map 1 (VD chữ Tap to cosplay).\nSang map 2 tự tắt nếu node cũng nằm trong List Object In Intro.'
    })
    public noIntroShowOnMap1: Node[] = [];
    @property({
        type: [GameMap],
        group: { name: '2. Map Objects', id: 'mapObjects' },
        displayName: 'Maps',
        tooltip: 'Danh sách map theo thứ tự chơi, mỗi lần chuyển cảnh là 1 map.\nThứ tự phải khớp với Map Configs (DrawItemManager) và Map Hints (HandHintManager).'
    })
    public maps: GameMap[] = [];

    @property({
        type: CCInteger,
        group: { name: '4. Test', id: 'testMap' },
        displayName: 'Test Start Map',
        tooltip: 'Chỉ dùng khi preview: chơi thẳng từ map này, các map trước tự coi như đã xong (tóc, makeup, quần áo đúng trạng thái).\n0 = chơi từ đầu (có intro nếu bật Has Map Intro). -1 = luôn vào intro. 1 = vào thẳng map 1, bỏ qua intro.\nBản build luôn chơi từ đầu.\nCũng có thể thêm ?map=5 vào địa chỉ preview.'
    })
    public testStartMap: number = 0;

    @property({
        type: [Node],
        group: { name: '2. Map Objects', id: 'mapObjects' },
        displayName: 'Slide Nodes',
        tooltip: 'Nền / cụm đồ sẽ TRƯỢT NGANG khi chuyển map (node cũ trượt ra trái, node mới trượt vào từ phải). Node không có trong list thì bật/tắt ngay như cũ.'
    })
    public slideNodes: Node[] = [];

    @property({ type: CCFloat, group: { name: '2. Map Objects', id: 'mapObjects' }, displayName: 'Slide Duration', tooltip: 'Thời gian trượt cảnh (giây). 0 = tắt trượt.' })
    public slideDuration: number = 0;

    @property({
        type: [Node],
        group: { name: '2. Map Objects', id: 'mapObjects' },
        displayName: 'Fade Nodes',
        tooltip: 'Cụm đồ sẽ MỜ DẦN khi chuyển map (cụm cũ mờ đi rồi cụm mới hiện lên), dùng khi nền giữ nguyên.'
    })
    public fadeNodes: Node[] = [];

    @property({ type: CCFloat, group: { name: '2. Map Objects', id: 'mapObjects' }, displayName: 'Fade Duration' })
    public fadeDuration: number = 0.3;

    private currentList: Node[] = [];
    private slideHomeX: Map<Node, number> = new Map();

    private homeX(n: Node): number {
        if (!this.slideHomeX.has(n)) this.slideHomeX.set(n, n.position.x);
        return this.slideHomeX.get(n)!;
    }

    /** Bật list mới, tắt các list khác. Node trong Slide Nodes thì trượt ngang thay vì bật/tắt đột ngột. */
    private switchTo(next: Node[], others: Node[][]): void {
        const prev = this.currentList;
        this.currentList = next;
        const animate = !EDITOR_NOT_IN_PREVIEW && prev.length > 0;
        const canSlide = (n: Node) => animate && this.slideDuration > 0 && n != null && this.slideNodes.indexOf(n) !== -1;
        const canFade = (n: Node) => animate && this.fadeDuration > 0 && n != null && this.fadeNodes.indexOf(n) !== -1;
        const isOut = (n: Node) => next.indexOf(n) === -1 && n.activeInHierarchy;
        const outgoing = prev.filter(n => canSlide(n) && isOut(n));
        const fadeOut = prev.filter(n => canFade(n) && isOut(n));

        for (const l of others) this.SetListActive((l || []).filter(n => outgoing.indexOf(n) === -1 && fadeOut.indexOf(n) === -1 && next.indexOf(n) === -1), false);
        const incoming = next.filter(n => canSlide(n) && prev.indexOf(n) === -1);
        const fadeIn = next.filter(n => canFade(n) && prev.indexOf(n) === -1);
        this.SetListActive(next, true);

        for (const n of fadeOut) {
            const op = n.getComponent(UIOpacity) || n.addComponent(UIOpacity);
            Tween.stopAllByTarget(op);
            tween(op).to(this.fadeDuration, { opacity: 0 })
                .call(() => { if (this.currentList.indexOf(n) === -1) n.active = false; op.opacity = 255; }).start();
        }
        for (const n of fadeIn) {
            const op = n.getComponent(UIOpacity) || n.addComponent(UIOpacity);
            Tween.stopAllByTarget(op);
            op.opacity = 0;
            tween(op).delay(fadeOut.length > 0 ? this.fadeDuration : 0).to(this.fadeDuration, { opacity: 255 }).start();
        }
        if (DrawItemManager.Instance != null && (fadeIn.length > 0 || fadeOut.length > 0)) DrawItemManager.Instance.lockInput(this.fadeDuration);
        if (outgoing.length === 0 && incoming.length === 0) return;

        const dist = Math.max(1700, view.getVisibleSize().width * 0.5 + 1000);
        // Nền ghép nhiều mảnh: giấu mảnh bên trái của nền mới trong lúc trượt để không đè lên nền cũ
        const hidden: Node[] = [];
        for (const n of incoming) {
            const x = this.homeX(n);
            Tween.stopAllByTarget(n);
            for (const c of n.children) if (c.active && c.position.x < -900) { c.active = false; hidden.push(c); }
            n.setPosition(x + dist, n.position.y, n.position.z);
            tween(n).to(this.slideDuration, { position: new Vec3(x, n.position.y, n.position.z) }, { easing: 'cubicInOut' })
                .call(() => { for (const c of hidden) if (c.isValid) c.active = true; hidden.length = 0; }).start();
        }
        for (const n of outgoing) {
            const x = this.homeX(n);
            Tween.stopAllByTarget(n);
            tween(n).to(this.slideDuration, { position: new Vec3(x - dist, n.position.y, n.position.z) }, { easing: 'cubicInOut' })
                .call(() => { if (this.currentList.indexOf(n) === -1) n.active = false; n.setPosition(x, n.position.y, n.position.z); }).start();
        }
        if (DrawItemManager.Instance != null) DrawItemManager.Instance.lockInput(this.slideDuration + 0.05);
    }

    protected onLoad(): void {
        GameManager.instance = this;
        (globalThis as any).GameManager = GameManager;

        // Bản xuất từ Build hàng loạt: mỗi ver của cùng một scene được chèn sẵn cấu hình riêng (thay ô Has Map Intro / Store From Map)
        const ver = (globalThis as any)['__PCF_CREATIVE__'];
        if (ver && typeof ver['intro'] === 'boolean') this.hasMapIntro = ver['intro'];
        if (ver && typeof ver['storeFromMap'] === 'number') this.storeFromMap = ver['storeFromMap'];

        // Preview: ?intro=1 / ?intro=0 thay cho ô Has Map Intro (Creative Board chạy bản HasIntro / NoIntro từ cùng một scene)
        if (PREVIEW && typeof location !== 'undefined') {
            const q = /[?&]intro=([01])/.exec(location.search || '');
            if (q) this.hasMapIntro = q[1] === '1';
            // ?store=2 thay cho ô Store From Map (bản 1stClickMap2 dùng chung scene)
            const s = /[?&]store=(\d+)/.exec(location.search || '');
            if (s) this.storeFromMap = parseInt(s[1], 10);
        }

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

        // Trạng thái map ban đầu do code quyết định, không phụ thuộc node active/deactive hay tư thế đang để trong editor
        const startMap = this.getTestStartMap();
        if (startMap < 0) this.hasMapIntro = true;
        if (startMap > 0) {
            this.skipToMap(startMap);
        } else if (this.hasMapIntro) {
            this.TurnOnIntro();
        } else {
            this.TurnOnMap(1);
        }
    }

    private getTestStartMap(): number {
        if (!PREVIEW) return 0;
        const q = typeof location !== 'undefined' ? /[?&]map=(\d+)/.exec(location.search || '') : null;
        // ?map=1 (Creative Board luôn gửi) = chơi từ đầu, có intro hay không theo Has Map Intro
        const n = q ? parseInt(q[1], 10) : this.testStartMap;
        return q && n <= 1 ? 0 : Math.min(this.maps.length, n);
    }

    /** Vào thẳng map `n` (đếm từ 1): các map trước được hoàn thành ngầm để tóc / makeup / quần áo đúng trạng thái. */
    public skipToMap(n: number): void {
        this.hasMapIntro = false; // đã bỏ qua intro: chạm lần đầu là chơi luôn, không chạy hiệu ứng intro rồi quay về map 1
        for (let i = 0; i < n - 1; i++) {
            const m = this.maps[i];
            this.applyPoses(m, 0);
            EventHandler.emitEvents(m.onMapStart); // VD: đeo sẵn băng đô khi vào màn makeup
            if (DrawItemManager.Instance != null) DrawItemManager.Instance.completeMapInstantly(i, this.hintOrder(i));
        }
        this.TurnOnMap(n);
    }

    private hintOrder(mapIndex: number): any[] {
        const hint = this.node.scene ? this.node.scene.getComponentInChildren(HandHintManager) : null;
        const cfg = hint ? hint.getMapConfig(mapIndex) : null;
        return cfg ? cfg.orderedHintItems : [];
    }

    private applyPoses(map: GameMap, duration: number): void {
        for (const p of map.poses) {
            if (!p || !p.node) continue;
            const pos = new Vec3(p.position.x, p.position.y, p.node.position.z);
            const scale = new Vec3(p.scale, p.scale, 1);
            Tween.stopAllByTarget(p.node);
            if (duration > 0) {
                tween(p.node).to(duration, { position: pos, scale: scale }, { easing: 'cubicInOut' }).start();
            } else {
                p.node.setPosition(pos);
                p.node.setScale(scale);
            }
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
        for (const m of this.maps) this.SetListActive(m.objects, false);
        this.SetListActive(this.listObjectInIntro, true);
    }

    /** Vào map số `map` (đếm từ 1). Gọi từ EventHandler thì ghi số map vào CustomEventData. */
    public TurnOnMap(map: number | string): void {
        const i = Math.floor(Number(map)) - 1;
        if (!(i >= 0 && i < this.maps.length)) {
            console.warn(`[GameManager] Không có map số ${map}`);
            return;
        }
        const m = this.maps[i];
        const isFirst = this.currentList.length === 0;
        // switchTo chỉ tắt node không có trong map mới -> node dùng chung nhiều map (nhân vật, bàn...) không bị tắt nhầm
        this.switchTo(m.objects, [this.listObjectInIntro].concat(this.maps.filter(x => x !== m).map(x => x.objects)));
        this.applyPoses(m, EDITOR_NOT_IN_PREVIEW || isFirst ? 0 : m.poseDuration);
        if (i === 0 && !this.hasMapIntro) this.SetListActive(this.noIntroShowOnMap1, true);
        if (EDITOR_NOT_IN_PREVIEW) return;

        if (DrawItemManager.Instance != null) DrawItemManager.Instance.enterMap(i);
        EventHandler.emitEvents(m.onMapStart);
        if (HandHintManager.Instance != null) {
            HandHintManager.Instance.HideHintTemporarily();
            HandHintManager.Instance.ShowHintWithDelay();
        }
        const openStore = m.openStore || (this.storeFromMap > 0 && i + 1 >= this.storeFromMap);
        if (openStore && DrawInputManager.Instance != null) DrawInputManager.Instance.enableGoToStoreOnClick();
    }

    /** Gắn vào On Map Completed: sang map kế tiếp. (DrawItemManager đã tăng currentMapIndex trước khi gọi.) */
    public TurnOnNextMap(): void {
        if (DrawItemManager.Instance == null) return;
        this.TurnOnMap(DrawItemManager.Instance.currentMapIndex + 1);
    }

    // Giữ tên cũ cho các event đã gán sẵn trong scene
    public TurnOnMap1(): void { this.TurnOnMap(1); }
    public TurnOnMap2(): void { this.TurnOnMap(2); }
    public TurnOnMap3(): void { this.TurnOnMap(3); }
    public TurnOnMap4(): void { this.TurnOnMap(4); }

    /** Công cụ Test Map: hiện map trong editor (đúng node, đúng tư thế, đúng tóc/đồ) và đặt preview chơi từ map này. */
    public TestMap(map: number): void {
        if (map < 1 && this.hasMapIntro && this.listObjectInIntro.length > 0) { // Chơi từ đầu của bản có intro
            this.TestIntro();
            this.testStartMap = 0;
            return;
        }
        const n = Math.max(1, Math.min(this.maps.length, Math.floor(map)));
        this.testStartMap = map < 1 ? 0 : n;
        if (!EDITOR_NOT_IN_PREVIEW) {
            this.skipToMap(n);
            return;
        }
        for (let i = 0; i < n - 1; i++) this.applyPoses(this.maps[i], 0);
        this.TurnOnMap(n);
        const mgr = this.node.scene ? this.node.scene.getComponentInChildren(DrawItemManager) : null;
        if (mgr) mgr.previewCharacter(n - 1, (i: number) => this.hintOrder(i));
    }

    /** Công cụ Test Map: hiện màn intro trong editor và đặt preview luôn vào intro (kể cả khi đang tắt Has Map Intro). */
    public TestIntro(): void {
        this.testStartMap = -1;
        this.TurnOnIntro();
    }

    // Khai báo UI cho custom inspector (extension ply-inspector). Không hard-code trong extension.
    public getInspectorConfig() {
        return {
            sections: [
                { header: '1. Build Settings', props: ['isGoogleBuild', 'hasMapIntro', 'storeFromMap', 'googleDisabledObjects', 'googleDisabledBehaviours', 'gameController'] },
                { header: '2. Map Objects', props: ['maps', 'listObjectInIntro', 'noIntroShowOnMap1', 'slideNodes', 'slideDuration', 'fadeNodes', 'fadeDuration'] },
                { header: '3. Test', props: ['testStartMap'] },
            ],
            buttonsHeader: '4. Công cụ Test Map (xem trong editor + preview chơi từ map đó)',
            buttons: [{ label: '▶ Chơi từ đầu', method: 'TestMap', color: 'primary', args: [0] }].concat(
                this.listObjectInIntro.length > 0 ? [{ label: '0. Màn intro', method: 'TestIntro', color: 'primary', args: [] as number[] }] : [],
                this.maps.map((m, i) => ({ label: `${i + 1}. ${m.mapName}`, method: 'TestMap', color: i % 2 ? 'warn' : 'success', args: [i + 1] }))
            ),
        };
    }
}
