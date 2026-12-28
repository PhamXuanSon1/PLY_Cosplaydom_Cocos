import { _decorator, Component, Node, CCString, sp, EventHandler, Enum, director } from 'cc';
import { MakeupTarget } from '../DrawItem/MakeupTarget';
import { DrawItemController, DrawItemType } from '../DrawItem/DrawItemController';
import { FxType, Ply_SoundManager } from '../ScriptTemplate/Ply_SoundManager';
import { Ply_Pool, PoolType } from '../ScriptTemplate/Ply_Pool';
import { CharacterManager } from './CharacterManager';

const { ccclass, property } = _decorator;

/**
 * Cấu hình makeup cho từng Map (port từ DrawItemManager.MapMakeupConfig của Unity).
 */
@ccclass('MapMakeupConfig')
export class MapMakeupConfig {
    @property({ displayName: 'Map Name', tooltip: 'Tên của màn (chỉ để dễ nhìn trong Inspector)' })
    public mapName: string = 'New Map';

    @property({
        type: [MakeupTarget],
        displayName: 'Targets In Map',
        tooltip: 'Kéo các điểm tô phấn (Makeup Target) của map này vào đây'
    })
    public targetsInMap: MakeupTarget[] = [];

    @property({
        type: [DrawItemController],
        displayName: 'Items In Map',
        tooltip: 'Kéo trực tiếp các đồ vật (DrawItemController) không dùng Makeup Target (VD: SnapToTarget, ClickOnly) vào đây'
    })
    public itemsInMap: DrawItemController[] = [];

    @property({
        type: Node,
        displayName: 'Heart Spawn Pos',
        tooltip: 'Node để làm cha của hiệu ứng Heart khi hoàn thành nét vẽ'
    })
    public heartSpawnPos: Node | null = null;

    @property({
        type: Node,
        displayName: 'Progress UI Pos',
        tooltip: 'Vị trí hiển thị vòng Progress Fill cho Map này (tuỳ chọn)'
    })
    public progressUIPos: Node | null = null;

    @property({
        type: [EventHandler],
        displayName: 'On Map Completed',
        tooltip: 'Chạy khi hoàn thành toàn bộ map (thường dùng để chuyển sang map tiếp theo)'
    })
    public OnMapCompleted: EventHandler[] = [];

    @property({
        displayName: 'Complete Delay',
        tooltip: 'Số giây chờ trước khi chạy On Map Completed (VD: đợi animation của item cuối chạy xong rồi mới tắt map). 0 = chạy ngay.'
    })
    public completeDelay: number = 0;
}

/** Cách thưởng Heart + anim vui. */
export enum HeartRewardMode {
    /** Cứ đủ `heartRewardEveryItems` DrawItem hoàn thành thì thưởng 1 lần. */
    EveryNItems = 0,
    /** Chỉ thưởng khi chơi xong TRỌN một nhóm DrawItem được chỉ định sẵn. */
    RequiredItemGroups = 1,
}
Enum(HeartRewardMode);

/**
 * Một nhóm "đồ bắt buộc": chỉ khi TẤT CẢ item/target trong nhóm đã hoàn thành
 * thì mới sinh Heart + chạy anim vui. Mỗi nhóm chỉ thưởng đúng 1 lần.
 */
@ccclass('HeartRewardGroup')
export class HeartRewardGroup {
    @property({ displayName: 'Group Name', tooltip: 'Tên nhóm (chỉ để dễ nhìn trong Inspector)' })
    public groupName: string = 'New Heart Group';

    @property({
        type: [DrawItemController],
        displayName: 'Required Items',
        tooltip: 'Các DrawItem BẮT BUỘC phải chơi xong. Chơi hết nhóm này mới ra Heart + anim vui.'
    })
    public requiredItems: DrawItemController[] = [];

    @property({
        type: [MakeupTarget],
        displayName: 'Required Targets',
        tooltip: 'Tuỳ chọn: các Makeup Target cũng phải tô xong mới tính là hoàn thành nhóm.'
    })
    public requiredTargets: MakeupTarget[] = [];

    @property({
        type: Node,
        displayName: 'Heart Spawn Pos',
        tooltip: 'Tuỳ chọn: nơi sinh Heart cho riêng nhóm này. Bỏ trống thì dùng Heart Spawn Pos của map hiện tại.'
    })
    public heartSpawnPos: Node | null = null;

    @property({
        displayName: 'Play Happy Anim',
        tooltip: 'Có chạy anim vui của nhân vật khi hoàn thành nhóm này không.'
    })
    public playHappyAnim: boolean = true;
}

/**
 * DrawItemManager - port từ DrawItemManager.cs (Unity).
 * - Đã bỏ Luna & AppLovinAnalytics.
 * - Đăng ký lên globalThis + static Instance để các script khác
 *   (DrawInputManager, MakeupTarget, HandHintManager) tra cứu qua (globalThis as any).DrawItemManager.Instance.
 */
@ccclass('DrawItemManager')
export class DrawItemManager extends Component {

    public static Instance: DrawItemManager | null = null;

    @property({
        type: [CCString],
        group: { name: '1. Makeup IDs', id: 'makeupIds' },
        displayName: 'Available Makeup IDs',
        tooltip: 'Danh sách tất cả ID makeup dùng trong game (ví dụ: son_moi, danh_nen, ke_mat).'
    })
    public availableMakeupIDs: string[] = [];

    @property({
        type: sp.Skeleton,
        group: { name: '2. Spine Character', id: 'spineChar' },
        displayName: 'Character Skeleton',
        tooltip: 'Spine Skeleton của nhân vật (dùng cho PlayHappyAnim)'
    })
    public characterSkeleton: sp.Skeleton | null = null;

    @property({
        type: [MapMakeupConfig],
        group: { name: '3. Map Config', id: 'mapConfig' },
        displayName: 'Map Configs',
        tooltip: 'Cấu hình target/đồ vật cho từng map. Khi tất cả target + item trong 1 map xong sẽ chạy Event chuyển map.'
    })
    public mapConfigs: MapMakeupConfig[] = [];

    @property({
        group: { name: '4. Status (Read Only)', id: 'status' },
        displayName: 'Current Map Status',
        readonly: true,
        tooltip: 'Trạng thái map hiện tại (chỉ để xem)'
    })
    public currentMapStatus: string = 'Đang ở Map 1';

    @property({
        type: HeartRewardMode,
        group: { name: '5. Heart Reward', id: 'heartReward' },
        displayName: 'Heart Reward Mode',
        tooltip: 'Every N Items: cứ đủ N item thì thưởng. '
            + 'Required Item Groups: chỉ thưởng khi chơi xong trọn một nhóm DrawItem đã chỉ định.'
    })
    public heartRewardMode: HeartRewardMode = HeartRewardMode.EveryNItems;

    @property({
        group: { name: '5. Heart Reward', id: 'heartReward' },
        displayName: 'Heart Reward Every Items',
        min: 1,
        step: 1,
        visible(this: DrawItemManager) { return this.heartRewardMode === HeartRewardMode.EveryNItems; },
        tooltip: 'Số DrawItem hoàn thành để thưởng 1 Heart + anim vui. Đặt 1 nếu muốn mỗi item đều có Heart.'
    })
    public heartRewardEveryItems: number = 3;

    @property({
        type: [HeartRewardGroup],
        group: { name: '5. Heart Reward', id: 'heartReward' },
        displayName: 'Heart Reward Groups',
        visible(this: DrawItemManager) { return this.heartRewardMode === HeartRewardMode.RequiredItemGroups; },
        tooltip: 'Mỗi nhóm là một bộ DrawItem bắt buộc. Chơi xong trọn nhóm mới sinh Heart + anim vui (mỗi nhóm 1 lần).'
    })
    public heartRewardGroups: HeartRewardGroup[] = [];

    // Index map hiện tại. Không dùng @property readonly vì các script khác set trực tiếp giá trị này.
    public currentMapIndex: number = 0;

    // Đếm số DrawItem đã hoàn thành kể từ lần thưởng Heart gần nhất (mode EveryNItems).
    private _itemsSinceLastHeart: number = 0;

    // Index các nhóm đã thưởng Heart (mode RequiredItemGroups) - mỗi nhóm chỉ thưởng 1 lần.
    private _rewardedHeartGroups: Set<number> = new Set<number>();

    // Index của map đã đủ điều kiện xong nhưng đang chờ item bay về Spawn Pos mới bắn
    // OnMapCompleted. -1 = không có gì đang chờ.
    //
    // Phải nhớ INDEX chứ không chỉ một cờ boolean: trong lúc chờ, map có thể đã được
    // hoàn thành bằng đường khác và currentMapIndex đã nhảy sang map kế. Khi đó flush
    // sẽ hoàn thành nhầm map sau (map rỗng, heartSpawnPos = null) -> chuyển map nhưng
    // mất Heart + anim vui.
    private _pendingMapCompletionIndex: number = -1;

    // Frame gần nhất có sinh Heart. Target cuối của map vừa tô xong đã bắn Heart + tiếng Happy
    // ngay trong frame đó -> map hoàn thành (kể cả bị hoãn tới lúc thả tay) không bắn thêm Heart nữa.
    private _lastHeartFrame: number = -1;
    private _skipMapHeart: boolean = false;
    private _isFlushingPending: boolean = false;

    // Map đã xong, đang chờ Complete Delay để chuyển map: đồ của map cũ vẫn còn trên màn hình
    // nhưng currentMapIndex đã là map mới -> DrawInputManager không cho cầm đồ trong lúc này.
    private _isSwitchingMap: boolean = false;
    public get isSwitchingMap(): boolean { return this._isSwitchingMap || this._inputLocks > 0; }

    private _inputLocks: number = 0;
    /** Không cho cầm đồ trong `seconds` giây (VD đang trượt cảnh giữa 2 map). */
    public lockInput(seconds: number): void {
        this._inputLocks++;
        this.scheduleOnce(() => { this._inputLocks = Math.max(0, this._inputLocks - 1); }, seconds);
    }

    protected onLoad(): void {
        DrawItemManager.Instance = this;
        (globalThis as any).DrawItemManager = DrawItemManager;

        this.updateMapStatusDisplay();
        // [Đã bỏ] AppLovinAnalytics.challengeStarted();
    }

    /** GameManager gọi khi vào map. Đồ dùng chung nhiều map (VD bút, dao, kim ở các map may) được tính lại từ đầu. */
    public enterMap(mapIndex: number): void {
        const changed = this.currentMapIndex !== mapIndex || !this._entered.has(mapIndex);
        this.currentMapIndex = mapIndex;
        this.updateMapStatusDisplay();
        const cfg = this.mapConfigs[mapIndex];
        if (!changed || !cfg) return;
        this._entered.add(mapIndex);
        for (const item of cfg.itemsInMap) {
            if (item && (item.itemType === DrawItemType.DirectDraw || item.itemType === DrawItemType.DipAndDraw)) item.isCompleted = false;
        }
    }
    private _entered: Set<number> = new Set<number>();

    /** Hoàn thành ngầm cả map (không tim, không tiếng), dùng khi nhảy thẳng tới map sau để test. */
    public completeMapInstantly(mapIndex: number, order: DrawItemController[]): void {
        this.replayMap(mapIndex, order, false, new Set());
    }

    /** Chỉ dùng trong editor: đưa nhân vật về trạng thái ngay trước map `mapIndex` (tóc, makeup, quần áo). */
    public previewCharacter(mapIndex: number, orderOf: (i: number) => DrawItemController[]): void {
        const sk = this.characterSkeleton as any;
        if (!sk || !sk._skeleton) return;
        sk._skeleton.setToSetupPose();
        const done = new Set<any>();
        for (let i = 0; i < mapIndex; i++) this.replayMap(i, orderOf(i), true, done);
        if (typeof sk.markForUpdateRenderData === 'function') sk.markForUpdateRenderData();
    }

    /** Làm lại các bước của 1 map theo đúng thứ tự gợi ý và điều kiện mở khoá. */
    private replayMap(mapIndex: number, order: DrawItemController[], slotsOnly: boolean, done: Set<any>): void {
        const cfg = this.mapConfigs[mapIndex];
        if (!cfg) return;
        const applyTarget = (t: MakeupTarget) => {
            if (!t || done.has(t)) return;
            done.add(t);
            t.completeInstantly(slotsOnly);
        };
        const completeItem = (item: DrawItemController) => {
            if (!item || done.has(item)) return;
            done.add(item);
            const isDraw = item.itemType === DrawItemType.DirectDraw || item.itemType === DrawItemType.DipAndDraw;
            // Món đã xong ở map trước (VD băng đô mà vòi sen yêu cầu) thì không làm lại, tránh đeo lại lên nhân vật
            if (!slotsOnly && !isDraw && item.isCompleted) return;
            for (const req of item.requireItemsToUnlock as any[]) {
                if (!req) continue;
                const reqItem = req.getComponent(DrawItemController);
                if (reqItem) completeItem(reqItem);
                else applyTarget(req.getComponent(MakeupTarget));
            }
            if (isDraw) {
                for (const t of cfg.targetsInMap) if (t && t.requiredMakeupID === item.makeupID) applyTarget(t);
            }
            item.completeInstantly(slotsOnly);
        };
        for (const item of order) completeItem(item);
        for (const t of cfg.targetsInMap) applyTarget(t);
        for (const item of cfg.itemsInMap) completeItem(item);
        // Đồ dùng chung nhiều map phải được làm lại ở map sau
        for (const item of cfg.itemsInMap) {
            if (item && (item.itemType === DrawItemType.DirectDraw || item.itemType === DrawItemType.DipAndDraw)) done.delete(item);
        }
    }

    /** Chạy anim vui vẻ bằng cách đổi attachment mặt cười trên Spine. */
    public PlayHappyAnim(): void {
        const skeleton = this.characterSkeleton;
        if (!skeleton) return;

        skeleton.setAttachment('Set_P1_DryMouth', 'Base/smile');
        skeleton.setAttachment('Set_P1_Mouth', 'Base/mouth smile');
        skeleton.setAttachment('Set_P1_DVAMouth', 'Set_DVA/DVA_smile');
    }

    /**
     * Kiểm tra map hiện tại đã hoàn thành hết chưa. Nếu xong: tăng index + chạy Event chuyển map.
     *
     * @param deferUntilItemReturned Đặt true khi được gọi lúc người chơi VẪN đang cầm item
     *   (ví dụ vừa tô xong nét cuối). Khi đó map chưa được tính là hoàn thành ngay; nó chỉ
     *   thực sự hoàn thành sau khi thả tay và item đã bay về Spawn Pos
     *   (DrawInputManager gọi `FlushPendingMapCompletion()` ở cuối tween bay về).
     * @returns true nếu vừa chuyển map.
     */
    public CheckMapCompletion(deferUntilItemReturned: boolean = false): boolean {
        if (this.currentMapIndex >= this.mapConfigs.length) return false;

        const currentConfig = this.mapConfigs[this.currentMapIndex];

        let isAllCompleted = true;
        for (const target of currentConfig.targetsInMap) {
            if (target != null && !target.isApplied) {
                isAllCompleted = false;
                break;
            }
        }

        if (isAllCompleted) {
            for (const item of currentConfig.itemsInMap) {
                if (item != null) {
                    // Chỉ kiểm tra isCompleted với ClickOnly, SnapToTarget, DragAwayToFade
                    if (item.itemType === DrawItemType.ClickOnly ||
                        item.itemType === DrawItemType.SnapToTarget ||
                        item.itemType === DrawItemType.DragAwayToFade) {
                        if (!item.isCompleted) {
                            isAllCompleted = false;
                            break;
                        }
                    }
                }
            }
        }

        if (!isAllCompleted) {
            return false;
        }

        // Người chơi còn đang cầm item: khoan tính là xong map. Chờ thả tay (kể cả thả
        // ra ngoài màn hình) và item bay về Spawn Pos xong thì mới bắn OnMapCompleted,
        // nếu không map sẽ chuyển ngay lúc item còn lơ lửng trên tay.
        if (deferUntilItemReturned) {
            if (this._pendingMapCompletionIndex !== this.currentMapIndex) {
                this._skipMapHeart = this._lastHeartFrame === director.getTotalFrames();
            }
            this._pendingMapCompletionIndex = this.currentMapIndex;
            return false;
        }

        // Hoàn thành ngay (không qua hoãn): tự xét lại. Đi từ Flush thì giữ cờ đã tính lúc hoãn.
        if (!this._isFlushingPending) {
            this._skipMapHeart = this._lastHeartFrame === director.getTotalFrames();
        }
        this._pendingMapCompletionIndex = -1;
        return this.completeCurrentMap(currentConfig);
    }

    /**
     * Gọi khi item vừa bay xong về Spawn Pos. Nếu trước đó có map bị hoãn hoàn thành
     * thì kiểm tra lại và bắn OnMapCompleted lúc này.
     * @returns true nếu vừa chuyển map.
     */
    public FlushPendingMapCompletion(): boolean {
        const pendingIndex = this._pendingMapCompletionIndex;
        this._pendingMapCompletionIndex = -1;

        if (pendingIndex < 0) return false;

        // Map đang chờ đã được hoàn thành bằng đường khác trong lúc item bay về
        // (currentMapIndex đã nhảy) -> bỏ qua. Nếu chạy tiếp, CheckMapCompletion sẽ
        // xét map KẾ TIẾP; map rỗng luôn được coi là "xong" nên sẽ hoàn thành nhầm
        // map đó và mất Heart (map rỗng không có heartSpawnPos).
        if (pendingIndex !== this.currentMapIndex) return false;

        // Chạy lại toàn bộ kiểm tra thay vì tin vào trạng thái cũ, phòng khi điều kiện
        // đã đổi trong lúc chờ.
        this._isFlushingPending = true;
        const changed = this.CheckMapCompletion(false);
        this._isFlushingPending = false;
        if (!changed) this._skipMapHeart = false;
        return changed;
    }

    /**
     * Thực sự hoàn thành map hiện tại: Heart + tăng index + bắn OnMapCompleted.
     *
     * CỐ Ý không phát tiếng Happy và không chạy anim vui ở đây: lúc chuyển map,
     * OnMapCompleted đã chạy anim intro của map kế (AnimIntroMap2/AnimIntroMap3),
     * chồng thêm anim vui vào chỉ gây nhiễu. Anim vui vẫn chạy bình thường ở các
     * chỗ khác: khi tô xong một makeup ID (MakeupTarget) và khi thưởng Heart theo
     * nhóm đồ bắt buộc (Heart Reward Groups).
     */
    private completeCurrentMap(currentConfig: MapMakeupConfig): boolean {
        // Map vừa xong đã có Heart riêng -> reset bộ đếm để không thưởng dồn 2 Heart liền nhau.
        this._itemsSinceLastHeart = 0;

        // Tăng index TRƯỚC khi chạy event chuyển map (để code lấy đúng index mới)
        if (!this._skipMapHeart) this.SpawnHeartAt(currentConfig.heartSpawnPos);
        this._skipMapHeart = false;

        this.currentMapIndex++;
        this.updateMapStatusDisplay();

        if (currentConfig.completeDelay > 0) {
            this._isSwitchingMap = true;
            this.scheduleOnce(() => {
                this._isSwitchingMap = false;
                EventHandler.emitEvents(currentConfig.OnMapCompleted);
            }, currentConfig.completeDelay);
        } else {
            EventHandler.emitEvents(currentConfig.OnMapCompleted);
        }

        return true;
    }

    private updateMapStatusDisplay(): void {
        if (this.currentMapIndex < this.mapConfigs.length) {
            this.currentMapStatus = `Đang ở Map ${this.currentMapIndex + 1} (Index: ${this.currentMapIndex})`;
        } else {
            this.currentMapStatus = 'Hoàn Thành (Tất cả Map đã xong)';
        }
    }

    /** Sinh 1 Heart từ Pool tại vị trí spawnParent và gắn làm con của nó. */
    public SpawnHeartAt(spawnParent: Node | null): void {
        this._lastHeartFrame = director.getTotalFrames();
        if (Ply_Pool.Ins != null && spawnParent != null) {
            const heartUnit = Ply_Pool.Ins.spawn(PoolType.Heart, spawnParent.worldPosition);
            if (heartUnit) {
                heartUnit.node.setParent(spawnParent, true);
                const prefab = Ply_Pool.Ins.getPrefab(PoolType.Heart);
                if (prefab && prefab.data) {
                    heartUnit.node.setScale(prefab.data.scale);
                }
            }
        }
    }

    /** Sinh 1 Star từ Pool tại vị trí spawnParent và gắn làm con của nó. */
    public SpawnStarAt(spawnParent: Node | null): void {
        if (Ply_Pool.Ins != null && spawnParent != null) {
            const starUnit = Ply_Pool.Ins.spawn(PoolType.Star, spawnParent.worldPosition);
            if (starUnit) {
                starUnit.node.setParent(spawnParent, true);
                const prefab = Ply_Pool.Ins.getPrefab(PoolType.Star);
                if (prefab && prefab.data) {
                    starUnit.node.setScale(prefab.data.scale);
                }
            }
        }
    }

    public SpawnHeartAndHappyAt(spawnParent: Node | null): void {
        if (Ply_SoundManager.Ins != null) Ply_SoundManager.Ins.playFx(FxType.Happy);
        this.SpawnHeartAt(spawnParent);
    }

    /**
     * Gọi mỗi khi hoàn thành 1 DrawItem (ClickOnly / SnapToTarget / DragAwayToFade).
     * Chỉ khi đủ `heartRewardEveryItems` item mới thưởng Heart + anim vui,
     * thay vì bắn Heart ở mọi lần snap. Tiếng động do phía gọi tự phát.
     * @param fallbackSpawnParent Node dự phòng nếu map hiện tại chưa gán Heart Spawn Pos.
     * @returns true nếu lần này có thưởng Heart.
     */
    public NotifyDrawItemCompleted(fallbackSpawnParent: Node | null = null): boolean {
        if (this.heartRewardMode === HeartRewardMode.RequiredItemGroups) {
            return this.checkHeartRewardGroups(fallbackSpawnParent);
        }

        const threshold = this.heartRewardEveryItems > 0 ? Math.floor(this.heartRewardEveryItems) : 1;

        this._itemsSinceLastHeart++;
        if (this._itemsSinceLastHeart < threshold) {
            return false;
        }
        this._itemsSinceLastHeart = 0;

        const spawnParent = this.GetHeartSpawnPosForCurrentMap() || fallbackSpawnParent;
        this.SpawnHeartAt(spawnParent);
        if (CharacterManager.instance != null) {
            CharacterManager.instance.playHappyAnim();
        }

        return true;
    }

    /**
     * Gọi khi một Makeup Target vừa tô xong. Chỉ kiểm tra nhóm "đồ bắt buộc",
     * KHÔNG đụng tới bộ đếm của mode Every N Items (để hành vi cũ giữ nguyên).
     * @returns true nếu lần này có thưởng Heart.
     */
    public NotifyMakeupTargetApplied(fallbackSpawnParent: Node | null = null): boolean {
        if (this.heartRewardMode !== HeartRewardMode.RequiredItemGroups) return false;
        return this.checkHeartRewardGroups(fallbackSpawnParent);
    }

    /**
     * Duyệt các nhóm "đồ bắt buộc": nhóm nào vừa đủ điều kiện thì sinh Heart + anim vui.
     * Snap/click một item lẻ sẽ KHÔNG ra Heart nếu nhóm chứa nó chưa xong.
     * @returns true nếu lần này có thưởng Heart.
     */
    private checkHeartRewardGroups(fallbackSpawnParent: Node | null): boolean {
        let rewarded = false;

        for (let i = 0; i < this.heartRewardGroups.length; i++) {
            if (this._rewardedHeartGroups.has(i)) continue;

            const group = this.heartRewardGroups[i];
            if (group == null || !this.isHeartRewardGroupCompleted(group)) continue;

            this._rewardedHeartGroups.add(i);

            const spawnParent = group.heartSpawnPos
                || this.GetHeartSpawnPosForCurrentMap()
                || fallbackSpawnParent;
            this.SpawnHeartAt(spawnParent);

            if (group.playHappyAnim && CharacterManager.instance != null) {
                CharacterManager.instance.playHappyAnim();
            }

            // play sound happy
            if (Ply_SoundManager.Ins != null) Ply_SoundManager.Ins.playFx(FxType.Happy);

            rewarded = true;
        }

        return rewarded;
    }

    /** Nhóm hoàn thành khi mọi item/target được chỉ định đều xong. Nhóm rỗng thì không bao giờ thưởng. */
    private isHeartRewardGroupCompleted(group: HeartRewardGroup): boolean {
        let hasRequirement = false;

        for (const item of group.requiredItems) {
            if (item == null) continue;
            hasRequirement = true;
            if (!item.isCompleted) return false;
        }

        for (const target of group.requiredTargets) {
            if (target == null) continue;
            hasRequirement = true;
            if (!target.isApplied) return false;
        }

        return hasRequirement;
    }

    /** Đặt lại bộ đếm + trạng thái đã thưởng của các nhóm (dùng khi restart / đổi màn thủ công). */
    public ResetHeartRewardCounter(): void {
        this._itemsSinceLastHeart = 0;
        this._rewardedHeartGroups.clear();
    }

    public IsMakeupIDCompletedInCurrentMap(makeupID: string): boolean {
        return this.IsMakeupIDCompleted(makeupID, this.currentMapIndex);
    }

    public IsMakeupIDCompleted(makeupID: string, mapIndex: number): boolean {
        if (mapIndex >= this.mapConfigs.length) return false;

        const config = this.mapConfigs[mapIndex];
        for (const target of config.targetsInMap) {
            if (target != null && target.requiredMakeupID === makeupID) {
                if (!target.isApplied) {
                    return false;
                }
            }
        }
        return true;
    }

    public GetMakeupProgressInCurrentMap(makeupID: string): number {
        if (this.currentMapIndex >= this.mapConfigs.length) return 0;

        const currentConfig = this.mapConfigs[this.currentMapIndex];
        let totalRequired = 0;
        let totalCurrent = 0;

        for (const target of currentConfig.targetsInMap) {
            if (target != null && target.requiredMakeupID === makeupID) {
                const targetMax = target.continuousMode ? target.continuousRequiredSeconds : target.requiredDrawTimes;
                totalRequired += targetMax;
                totalCurrent += target.CurrentDrawTimes;
            }
        }

        if (totalRequired <= 0) return 0;
        return Math.min(1, Math.max(0, totalCurrent / totalRequired));
    }

    /**
     * Tiến độ vòng tròn cho 1 item: lấy ID (makeupID rồi tới extraMakeupIDs) đầu tiên còn target đang bật mà chưa xong.
     * Trả về -1 nếu item không còn target nào cần vẽ (để ẩn vòng tròn).
     */
    public GetItemProgressInCurrentMap(item: DrawItemController): number {
        if (!item || this.currentMapIndex >= this.mapConfigs.length) return -1;

        const ids = [item.makeupID].concat(item.extraMakeupIDs || []);
        const targets = this.mapConfigs[this.currentMapIndex].targetsInMap;
        for (const id of ids) {
            if (!id) continue;
            const pending = targets.some(t => t != null && t.requiredMakeupID === id && !t.isApplied && t.node.activeInHierarchy);
            if (pending) return this.GetMakeupProgressInCurrentMap(id);
        }
        return -1;
    }

    public GetHeartSpawnPosForCurrentMap(): Node | null {
        if (this.currentMapIndex < this.mapConfigs.length) {
            return this.mapConfigs[this.currentMapIndex].heartSpawnPos;
        }
        return null;
    }

    public GetProgressUIPosForCurrentMap(): Node | null {
        if (this.currentMapIndex < this.mapConfigs.length) {
            return this.mapConfigs[this.currentMapIndex].progressUIPos;
        }
        return null;
    }
}
