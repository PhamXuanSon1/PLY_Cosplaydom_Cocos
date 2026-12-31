import { _decorator, Component, Node, Vec3, CCString, CCBoolean, CCInteger, CCFloat, Enum, Graphics, Color, UITransform, sp, EventHandler } from 'cc';
import { Character } from '../SpineScript/Character';
import { FxType, Ply_SoundManager } from '../ScriptTemplate/Ply_SoundManager';
import { CharacterManager } from '../Manager/CharacterManager';
import { Ply_Pool, PoolType } from '../ScriptTemplate/Ply_Pool';
import { SpineMaskReveal } from './SpineMaskReveal';
import { OutlineReveal } from './OutlineReveal';

const { ccclass, property, executeInEditMode } = _decorator;

@ccclass('MakeupSlotConfig')
export class MakeupSlotConfig {
    @property({ 
        displayName: 'Slot Name',
        tooltip: 'Tên của Spine Slot' 
    })
    public slotName: string = '';

    @property({ 
        displayName: 'Attachment Name',
        tooltip: 'Tên của Attachment cần bật' 
    })
    public attachmentName: string = '';
}

@ccclass('MakeupTarget')
@executeInEditMode
export class MakeupTarget extends Component {

    // ==========================================
    // 1. Target & ID
    // ==========================================
    @property({
        type: Character,
        group: { name: '1. Target & ID', id: 'targetId' },
        displayName: 'Target Character',
        tooltip: 'Component Character của Spine nhân vật'
    })
    public targetCharacter: Character | null = null;

    @property({
        group: { name: '1. Target & ID', id: 'targetId' },
        displayName: 'Required Makeup ID',
        tooltip: 'ID đối chiếu với MakeupID của DrawItem'
    })
    public requiredMakeupID: string = '';

    // ==========================================
    // 2. Turn On Settings
    // ==========================================
    @property({
        group: { name: '2. Turn On Settings', id: 'turnOnSettings' },
        displayName: 'Slot Name',
        tooltip: 'Tên Slot cần bật'
    })
    public slotName: string = '';

    @property({
        group: { name: '2. Turn On Settings', id: 'turnOnSettings' },
        displayName: 'Attachment Name',
        tooltip: 'Tên Attachment cần bật'
    })
    public attachmentName: string = '';

    @property({
        type: [MakeupSlotConfig],
        group: { name: '2. Turn On Settings', id: 'turnOnSettings' },
        displayName: 'Multiple Turn On Slots',
        tooltip: 'Danh sách nhiều cặp Slot/Attachment muốn bật cùng lúc'
    })
    public multipleTurnOnSlots: MakeupSlotConfig[] = [];

    @property({
        type: Node,
        group: { name: '2. Turn On Settings', id: 'turnOnSettings' },
        displayName: 'Object To Turn On',
        tooltip: 'Kéo thả Node bạn muốn BẬT vào đây'
    })
    public objectToTurnOn: Node | null = null;

    @property({
        type: [Node],
        group: { name: '2. Turn On Settings', id: 'turnOnSettings' },
        displayName: 'Multiple Objects To Turn On',
        tooltip: 'Danh sách các Node bạn muốn BẬT vào đây'
    })
    public multipleObjectsToTurnOn: Node[] = [];

    // ==========================================
    // 3. Turn Off Settings (Optional)
    // ==========================================
    @property({
        group: { name: '3. Turn Off Settings', id: 'turnOffSettings' },
        displayName: 'Slot Name To Turn Off',
        tooltip: 'Nhập tên Slot mà bạn muốn tắt đi khi vẽ cái mới lên. Để trống nếu không cần.'
    })
    public slotNameToTurnOff: string = '';

    @property({
        type: [CCString],
        group: { name: '3. Turn Off Settings', id: 'turnOffSettings' },
        displayName: 'Multiple Turn Off Slots',
        tooltip: 'Danh sách các tên Slot cần tắt'
    })
    public multipleTurnOffSlots: string[] = [];

    @property({
        type: Node,
        group: { name: '3. Turn Off Settings', id: 'turnOffSettings' },
        displayName: 'Object To Turn Off',
        tooltip: 'Kéo thả Node bạn muốn TẮT vào đây'
    })
    public objectToTurnOff: Node | null = null;

    @property({
        type: [Node],
        group: { name: '3. Turn Off Settings', id: 'turnOffSettings' },
        displayName: 'Multiple Objects To Turn Off',
        tooltip: 'Danh sách các Node bạn muốn TẮT vào đây'
    })
    public multipleObjectsToTurnOff: Node[] = [];

    @property({
        group: { name: '3. Turn Off Settings', id: 'turnOffSettings' },
        displayName: 'Turn Off Only When Done',
        tooltip: 'Bật cái này nếu CHỈ muốn tắt slot khi đã vẽ xong 100% (không làm mờ dần trong lúc vẽ).'
    })
    public turnOffOnlyWhenDone: boolean = false;

    @property({
        group: { name: '3. Turn Off Settings', id: 'turnOffSettings' },
        displayName: 'Show New Instantly',
        tooltip: 'BẬT: vừa chạm là slot mới hiện đủ 100% alpha, chỉ slot cũ (Turn Off) mờ dần theo tiến độ rồi tắt hẳn (VD chải tóc).\nTẮT: slot mới hiện dần theo tiến độ.'
    })
    public showNewInstantly: boolean = false;

    @property({
        type: [EventHandler],
        group: { name: '3. Turn Off Settings', id: 'turnOffSettings' },
        displayName: 'On Applied Event',
        tooltip: 'Gọi khi target này vừa vẽ xong 100% (VD: bật target của bước kế tiếp).'
    })
    public OnAppliedEvent: EventHandler[] = [];

    // ==========================================
    // 4. Status
    // ==========================================
    @property({
        group: { name: '4. Status', id: 'statusGroup' },
        displayName: 'Is Applied',
        tooltip: 'Check xem vị trí này đã hoàn thành makeup chưa'
    })
    public isApplied: boolean = false;

    // ==========================================
    // 5. Draw Settings
    // ==========================================
    @property({
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Continuous Mode',
        tooltip: 'Bật tuỳ chọn này nếu bạn muốn tiến độ tăng liên tục khi di chuột đè lên (không cần nhấc ra).'
    })
    public continuousMode: boolean = false;

    @property({
        type: CCInteger,
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Required Draw Times',
        tooltip: 'Số lần quẹt (vào rồi ra) để hiển thị đầy đủ 100% alpha'
    })
    public requiredDrawTimes: number = 1;

    @property({
        type: CCFloat,
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Continuous Required Seconds',
        tooltip: 'Thời gian chà xát để hiển thị 100% (tính bằng giây). Dành riêng cho Continuous Mode.'
    })
    public continuousRequiredSeconds: number = 1;

    @property({
        type: CCFloat,
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Hint Circle Radius',
        tooltip: 'Bán kính xoay của bàn tay gợi ý (0 = dùng mặc định của HandHintManager)'
    })
    public hintCircleRadius: number = 0;

    @property({
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Show Hint Path',
        tooltip: 'Bật ô này để hiển thị đường vẽ / vòng xoay quỹ đạo di chuyển của bàn tay gợi ý (Hand Hint) cho mục tiêu này.'
    })
    public showHintPath: boolean = false;

    @property({
        type: SpineMaskReveal,
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Spine Reveal',
        tooltip: 'Nếu gán: các slot target này bật sẽ hiện theo vệt cọ (cọ tới đâu hiện tới đó). Tiến độ = % đã tô thay cho số giây / số lần quẹt.'
    })
    public spineReveal: SpineMaskReveal | null = null;

    @property({
        type: [UITransform],
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Reveal Zones',
        tooltip: 'Các node vùng cần tô (đo % đã tô trong từng vùng). Để trống = dùng UITransform của chính target.'
    })
    public revealZones: UITransform[] = [];

    @property({
        type: CCFloat,
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Reveal Coverage',
        tooltip: 'Tô được bao nhiêu % mỗi vùng thì coi như xong, phần còn lại tự lấp đầy (VD 0.7 = 70%).',
        range: [0.05, 1, 0.01],
        slide: true
    })
    public revealCoverage: number = 0.7;

    @property({
        type: OutlineReveal,
        group: { name: '5. Draw Settings', id: 'drawSettings' },
        displayName: 'Outline',
        tooltip: 'Nếu gán: đi đầu bút / dao theo đường viền, viền hiện dần. Đi được Reveal Coverage của đường là xong.'
    })
    public outline: OutlineReveal | null = null;

    private revealChannel: number = -1;
    private lastRevealPos: Vec3 | null = null;

    /** Tô 1 nét lên mask. Trả về false nếu không có pixel mới (tiến độ không đổi). */
    private paintReveal(pos: Vec3, radius: number): boolean {
        const rv = this.spineReveal!;
        if (this.revealChannel < 0) this.revealChannel = rv.acquire();
        const changed = rv.stroke(this.lastRevealPos, pos, radius > 0 ? radius : 70, this.revealChannel);
        if (!this.lastRevealPos) this.lastRevealPos = new Vec3();
        this.lastRevealPos.set(pos);
        return changed;
    }

    /** Vùng đầu tiên chưa tô đủ (hand hint chỉ vào đây). null: không tô theo vùng hoặc đã đủ hết. */
    public nextRevealZone(): UITransform | null {
        if (!this.spineReveal) return null;
        for (const z of this.revealZones) {
            if (!z || !z.isValid) continue;
            if (this.revealChannel < 0 || this.spineReveal.coverage(z, this.revealChannel) < this.revealCoverage) return z;
        }
        return null;
    }

    private getRevealProgress(): number {
        const own = this.getComponent(UITransform);
        const zones = this.revealZones.filter(z => z && z.isValid);
        if (zones.length === 0 && own) zones.push(own);
        if (zones.length === 0) return 1;
        const need = Math.max(0.01, this.revealCoverage);
        let sum = 0;
        for (const z of zones) sum += Math.min(1, this.spineReveal!.coverage(z, this.revealChannel) / need);
        const p = sum / zones.length;
        return p > 0.96 ? 1 : p;
    }

    private markRevealSlots(channel: number): void {
        if (this.cachedSlot) SpineMaskReveal.markSlot(this.cachedSlot, channel);
        for (const s of this.cachedMultipleSlotsOn) SpineMaskReveal.markSlot(s, channel);
    }

    /** Slot cần tắt: mất dần ở chỗ cọ đã đi qua (thay cho mờ đều cả slot). */
    private markHideSlots(channel: number): void {
        if (this.cachedSlotOff) SpineMaskReveal.markSlotHide(this.cachedSlotOff, channel);
        for (const s of this.cachedMultipleSlotsOff) SpineMaskReveal.markSlotHide(s, channel);
    }

    // Getters & Privates
    public get currentDrawTimesValue(): number {
        return this.currentDrawTimes;
    }
    public get CurrentDrawTimes(): number {
        return this.currentDrawTimes;
    }
    private currentDrawTimes: number = 0;

    private isBeingHovered: boolean = false;
    private lastMousePos: Vec3 = new Vec3();

    // RAM Cache cho Spine Slot
    private cachedSlot: any = null;
    private cachedSlotOff: any = null;
    private cachedMultipleSlotsOn: any[] = [];
    private cachedMultipleSlotsOff: any[] = [];

    private isAttachmentTurnedOn: boolean = false;
    private isAttachmentTurnedOff: boolean = false;

    protected start(): void {
        this.ensureSlotsCached();
    }

    private ensureSlotsCached(): void {
        if (!this.targetCharacter) return;
        if (!this.targetCharacter.spineSkeleton) {
            this.targetCharacter.spineSkeleton = this.targetCharacter.getComponent(sp.Skeleton);
        }
        const skeletonComp = this.targetCharacter.spineSkeleton;
        if (!skeletonComp) return;
        const skeleton = (skeletonComp as any)._skeleton;

        if (this.slotName && !this.cachedSlot) {
            this.cachedSlot = skeletonComp.findSlot(this.slotName) || (skeleton ? skeleton.findSlot(this.slotName) : null);
        }
        if (this.slotNameToTurnOff && !this.cachedSlotOff) {
            this.cachedSlotOff = skeletonComp.findSlot(this.slotNameToTurnOff) || (skeleton ? skeleton.findSlot(this.slotNameToTurnOff) : null);
        }
        if (this.multipleTurnOnSlots && this.multipleTurnOnSlots.length > 0 && this.cachedMultipleSlotsOn.length === 0) {
            for (const config of this.multipleTurnOnSlots) {
                if (config && config.slotName) {
                    const slot = skeletonComp.findSlot(config.slotName) || (skeleton ? skeleton.findSlot(config.slotName) : null);
                    if (slot) this.cachedMultipleSlotsOn.push(slot);
                }
            }
        }
        if (this.multipleTurnOffSlots && this.multipleTurnOffSlots.length > 0 && this.cachedMultipleSlotsOff.length === 0) {
            for (const slotNameOff of this.multipleTurnOffSlots) {
                if (slotNameOff) {
                    const slot = skeletonComp.findSlot(slotNameOff) || (skeleton ? skeleton.findSlot(slotNameOff) : null);
                    if (slot) this.cachedMultipleSlotsOff.push(slot);
                }
            }
        }
    }

    private setSlotAlphaValue(slot: any, alpha: number): void {
        if (!slot) return;
        if (slot.color) {
            slot.color.a = alpha;
        } else if (typeof slot.a !== 'undefined') {
            slot.a = alpha;
        }
    }

    /**
     * @param currentMousePos vị trí tay (bỏ trống = vẫn tính tiến độ khi tay đứng yên)
     * @param paintPos vị trí đầu cọ và @param paintRadius bán kính cọ (world), chỉ dùng khi có Spine Reveal
     */
    public applyMakeup(dt: number = 0.016, currentMousePos?: Vec3, paintPos?: Vec3, paintRadius: number = 0): void {
        if (this.isApplied || !this.targetCharacter) return;

        this.ensureSlotsCached();

        const revealing = !!this.spineReveal && !!paintPos;
        if (!this.spineReveal && !this.outline && this.continuousMode && currentMousePos) {
            const mouseDelta = Vec3.squaredDistance(currentMousePos, this.lastMousePos);
            this.lastMousePos.set(currentMousePos);

            // Nếu chuột gần như đứng im thì không tính tiến độ
            if (mouseDelta < 0.1) return;
        }

        const canProgress = !!this.spineReveal || !!this.outline || this.continuousMode || !this.isBeingHovered;

        if (canProgress) {
            this.isBeingHovered = true;

            const targetMaxDraws = this.continuousMode ? this.continuousRequiredSeconds : this.requiredDrawTimes;
            if (this.outline) {
                if (paintPos) {
                    const changed = this.outline.paint(this.lastRevealPos, paintPos, paintRadius > 0 ? paintRadius : 70);
                    if (!this.lastRevealPos) this.lastRevealPos = new Vec3();
                    this.lastRevealPos.set(paintPos);
                    if (!changed) return;
                    this.currentDrawTimes = Math.min(1, this.outline.progress / Math.max(0.01, this.revealCoverage)) * targetMaxDraws;
                } else if (this.currentDrawTimes < targetMaxDraws) return;
                if (this.currentDrawTimes >= targetMaxDraws) this.outline.fillAll();
            } else if (this.spineReveal) {
                // forceComplete() gọi không có paintPos nhưng đã đặt sẵn currentDrawTimes = max
                if (revealing) {
                    if (!this.paintReveal(paintPos!, paintRadius)) return;
                    this.currentDrawTimes = this.getRevealProgress() * targetMaxDraws;
                } else if (this.currentDrawTimes < targetMaxDraws) return;
            } else if (this.continuousMode) {
                this.currentDrawTimes += dt;
            } else {
                this.currentDrawTimes += 1.0;
            }

            const progressAlpha = targetMaxDraws > 0 ? Math.min(1.0, Math.max(0.0, this.currentDrawTimes / targetMaxDraws)) : 1.0;
            // Có Spine Reveal: hình bật đủ 100%, mask lo phần hiện dần theo vệt cọ
            const targetAlpha = (this.spineReveal || this.showNewInstantly) ? 1.0 : progressAlpha;

            const hasTurnOnSettings = !!(this.slotName || (this.multipleTurnOnSlots && this.multipleTurnOnSlots.length > 0) || this.objectToTurnOn || (this.multipleObjectsToTurnOn && this.multipleObjectsToTurnOn.length > 0));

            if (hasTurnOnSettings) {
                // Gọi 1 lần duy nhất để tránh lag khi quét cọ
                if (!this.isAttachmentTurnedOn) {
                    if (this.slotName) {
                        this.targetCharacter.turnSlotAttachment(this.slotName, this.attachmentName);
                    }
                    if (this.multipleTurnOnSlots) {
                        for (const config of this.multipleTurnOnSlots) {
                            if (config && config.slotName) {
                                this.targetCharacter.turnSlotAttachment(config.slotName, config.attachmentName);
                            }
                        }
                    }
                    if (this.objectToTurnOn) {
                        this.objectToTurnOn.active = true;
                    }
                    if (this.multipleObjectsToTurnOn) {
                        for (const obj of this.multipleObjectsToTurnOn) {
                            if (obj) obj.active = true;
                        }
                    }
                    this.isAttachmentTurnedOn = true;
                }
                if (this.spineReveal) this.markRevealSlots(this.currentDrawTimes >= targetMaxDraws ? -1 : this.revealChannel);

                // Từ từ tăng Alpha mượt qua RAM
                if (this.cachedSlot) {
                    this.setSlotAlphaValue(this.cachedSlot, targetAlpha);
                } else if (this.slotName) {
                    this.targetCharacter.setSlotAlpha(this.slotName, targetAlpha);
                }

                if (this.cachedMultipleSlotsOn.length > 0) {
                    for (const slot of this.cachedMultipleSlotsOn) {
                        this.setSlotAlphaValue(slot, targetAlpha);
                    }
                } else if (this.multipleTurnOnSlots) {
                    for (const config of this.multipleTurnOnSlots) {
                        if (config && config.slotName) {
                            this.targetCharacter.setSlotAlpha(config.slotName, targetAlpha);
                        }
                    }
                }
            }

            // Xử lý cái cần tắt (nếu có nhập tên slot cần tắt)
            const hasTurnOffSettings = !!(this.slotNameToTurnOff || (this.multipleTurnOffSlots && this.multipleTurnOffSlots.length > 0) || this.objectToTurnOff || (this.multipleObjectsToTurnOff && this.multipleObjectsToTurnOff.length > 0));

            if (hasTurnOffSettings) {
                if (this.spineReveal && !this.turnOffOnlyWhenDone) {
                    // Có Spine Reveal: slot cũ giữ nguyên độ đậm, chỉ mất ở chỗ cọ đã đi qua
                    const done = this.currentDrawTimes >= targetMaxDraws;
                    this.markHideSlots(done ? -1 : this.revealChannel);
                } else if (!this.turnOffOnlyWhenDone) {
                    // Từ từ giảm Alpha của cái đang bị xóa đi
                    if (this.cachedSlotOff) {
                        this.setSlotAlphaValue(this.cachedSlotOff, 1.0 - progressAlpha);
                    } else if (this.slotNameToTurnOff) {
                        this.targetCharacter.setSlotAlpha(this.slotNameToTurnOff, 1.0 - progressAlpha);
                    }

                    if (this.cachedMultipleSlotsOff.length > 0) {
                        for (const slotOff of this.cachedMultipleSlotsOff) {
                            this.setSlotAlphaValue(slotOff, 1.0 - progressAlpha);
                        }
                    } else if (this.multipleTurnOffSlots) {
                        for (const slotNameOff of this.multipleTurnOffSlots) {
                            if (slotNameOff) {
                                this.targetCharacter.setSlotAlpha(slotNameOff, 1.0 - progressAlpha);
                            }
                        }
                    }
                }

                // Nếu đã quẹt xong thì tắt hẳn nó đi luôn cho nhẹ (chỉ gọi 1 lần)
                if (this.currentDrawTimes >= targetMaxDraws && !this.isAttachmentTurnedOff) {
                    if (this.slotNameToTurnOff) {
                        this.targetCharacter.turnSlotAttachment(this.slotNameToTurnOff, null);
                    }
                    if (this.multipleTurnOffSlots) {
                        for (const slotNameOff of this.multipleTurnOffSlots) {
                            if (slotNameOff) {
                                this.targetCharacter.turnSlotAttachment(slotNameOff, null);
                            }
                        }
                    }
                    if (this.objectToTurnOff) {
                        this.objectToTurnOff.active = false;
                    }
                    if (this.multipleObjectsToTurnOff) {
                        for (const obj of this.multipleObjectsToTurnOff) {
                            if (obj) obj.active = false;
                        }
                    }
                    this.isAttachmentTurnedOff = true;
                }
            }

            // Nếu đã quẹt đủ số lần yêu cầu thì đánh dấu là đã hoàn thành makeup
            if (this.currentDrawTimes >= targetMaxDraws) {
                if (!this.isApplied) {
                    this.isApplied = true;
                    if (this.spineReveal && this.revealChannel >= 0) {
                        this.spineReveal.release(this.revealChannel);
                        this.revealChannel = -1;
                    }
                    EventHandler.emitEvents(this.OnAppliedEvent);

                    const drawItemMgr = (globalThis as any).DrawItemManager?.Instance || (window as any).DrawItemManager?.Instance;
                    let isIdCompleteInMap = true;
                    if (drawItemMgr && typeof drawItemMgr.IsMakeupIDCompletedInCurrentMap === 'function') {
                        isIdCompleteInMap = drawItemMgr.IsMakeupIDCompletedInCurrentMap(this.requiredMakeupID);
                    }

                    if (isIdCompleteInMap) {
                        if (Ply_SoundManager.Ins != null) {
                            Ply_SoundManager.Ins.playFx(FxType.Happy);
                        }
                        if (CharacterManager.instance != null) {
                            CharacterManager.instance.playHappyAnim();
                        }

                        if (Ply_Pool.Ins != null) {
                            let spawnParent: Node | null = null;
                            if (drawItemMgr && typeof drawItemMgr.GetHeartSpawnPosForCurrentMap === 'function') {
                                spawnParent = drawItemMgr.GetHeartSpawnPosForCurrentMap();
                            }
                            
                            // Nếu không có spawnParent từ Map, dùng chính target này làm parent
                            if (!spawnParent) {
                                spawnParent = this.node;
                            }
                            
                            if (drawItemMgr && typeof drawItemMgr.SpawnHeartAt === 'function') {
                                drawItemMgr.SpawnHeartAt(spawnParent);
                            } else {
                                const heartUnit = Ply_Pool.Ins.spawn(PoolType.Heart, spawnParent.worldPosition);
                                if (heartUnit) {
                                    heartUnit.node.setParent(spawnParent, true);
                                    const prefab = Ply_Pool.Ins.getPrefab ? Ply_Pool.Ins.getPrefab(PoolType.Heart) : null;
                                    if (prefab) {
                                        heartUnit.node.setScale(prefab.data ? prefab.data.scale : heartUnit.node.scale);
                                    }
                                }
                            }
                        }
                    }

                    // Cho phép Makeup Target tính vào nhóm "đồ bắt buộc" của Heart Reward Groups.
                    if (drawItemMgr && typeof drawItemMgr.NotifyMakeupTargetApplied === 'function') {
                        drawItemMgr.NotifyMakeupTargetApplied(this.node);
                    }

                    // Đang ở giữa thao tác vẽ -> item vẫn nằm trên tay người chơi.
                    // Hoãn OnMapCompleted tới khi thả tay và item bay về Spawn Pos.
                    if (drawItemMgr && typeof drawItemMgr.CheckMapCompletion === 'function') {
                        drawItemMgr.CheckMapCompletion(true);
                    }

                    const handHintMgr = (globalThis as any).HandHintManager?.Instance || (window as any).HandHintManager?.Instance;
                    if (handHintMgr && typeof handHintMgr.CheckAndAdvanceHint === 'function') {
                        handHintMgr.CheckAndAdvanceHint();
                    }
                }
            }
        }
    }

    public ApplyMakeup(): void {
        this.applyMakeup();
    }

    /** Coi như đã tô xong mà không tim / tiếng (dùng khi nhảy map để test). slotsOnly: chỉ đổi hình trên nhân vật. */
    public completeInstantly(slotsOnly: boolean): void {
        if (this.isApplied && !slotsOnly) return;
        const c = this.targetCharacter;
        if (c) {
            const on = (slot: string, attachment: string) => { c.turnSlotAttachment(slot, attachment); c.setSlotAlpha(slot, 1); };
            if (this.slotName) on(this.slotName, this.attachmentName);
            for (const s of this.multipleTurnOnSlots) if (s && s.slotName) on(s.slotName, s.attachmentName);
            if (this.slotNameToTurnOff) c.turnSlotAttachment(this.slotNameToTurnOff, null);
            for (const s of this.multipleTurnOffSlots) if (s) c.turnSlotAttachment(s, null);
        }
        if (slotsOnly) {
            EventHandler.emitEvents(this.OnAppliedEvent.filter(e => e && !!e.target && !!e.target.getComponent(Character)));
            return;
        }
        this.isApplied = true;
        for (const n of [this.objectToTurnOn, ...this.multipleObjectsToTurnOn]) if (n) n.active = true;
        for (const n of [this.objectToTurnOff, ...this.multipleObjectsToTurnOff]) if (n) n.active = false;
        EventHandler.emitEvents(this.OnAppliedEvent);
    }

    public forceComplete(): void {
        if (this.isApplied || !this.targetCharacter) return;

        const targetMaxDraws = this.continuousMode ? this.continuousRequiredSeconds : this.requiredDrawTimes;
        this.currentDrawTimes = targetMaxDraws;
        this.isBeingHovered = false;
        this.applyMakeup(targetMaxDraws);
    }

    public ForceComplete(): void {
        this.forceComplete();
    }

    public onBrushExit(): void {
        this.isBeingHovered = false;
        this.lastRevealPos = null;
    }

    public OnBrushExit(): void {
        this.onBrushExit();
    }

    protected update(dt: number): void {
        if (this.showHintPath) {
            this.updateHintDebug();
        } else {
            this.removeHintDebug();
        }
    }

    protected onDisable(): void {
        this.removeHintDebug();
    }

    protected onDestroy(): void {
        this.removeHintDebug();
    }

    /**
     * Tự vẽ vòng tròn/quỹ đạo di chuyển của Hand Hint quanh điểm Makeup này
     */
    private updateHintDebug(): void {
        let gNode = this.node.getChildByName('__MakeupTargetHintDebug__');
        if (!gNode) {
            gNode = new Node('__MakeupTargetHintDebug__');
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

        const defaultRadius = (globalThis as any).HandHintManager?.Instance?.circleRadius ?? 100;
        const radius = this.hintCircleRadius > 0 ? this.hintCircleRadius : defaultRadius;

        // Vùng tròn di chuyển của bàn tay (HandHint)
        g.fillColor = new Color(255, 200, 0, 35);
        g.strokeColor = new Color(255, 200, 0, 230);
        g.lineWidth = 2.5;
        g.circle(0, 0, radius);
        g.fill();
        g.stroke();

        // Tâm điểm MakeupTarget
        g.fillColor = new Color(255, 100, 0, 240);
        g.strokeColor = new Color(255, 255, 255, 240);
        g.lineWidth = 1.5;
        g.circle(0, 0, 6);
        g.fill();
        g.stroke();

        // Chữ thập tâm
        g.strokeColor = new Color(255, 255, 255, 200);
        g.lineWidth = 1.5;
        g.moveTo(-10, 0);
        g.lineTo(10, 0);
        g.moveTo(0, -10);
        g.lineTo(0, 10);
        g.stroke();

        // Vẽ 4 mũi tên chỉ hướng quỹ đạo xoay tròn của HandHint (Top -> Left -> Bottom -> Right)
        g.strokeColor = new Color(255, 230, 0, 240);
        g.lineWidth = 2;
        const arrowLen = Math.min(15, radius * 0.25);

        // Đỉnh trên (0, radius): hướng sang trái
        g.moveTo(arrowLen, radius);
        g.lineTo(-arrowLen, radius);
        g.lineTo(-arrowLen + 6, radius + 5);
        g.moveTo(-arrowLen, radius);
        g.lineTo(-arrowLen + 6, radius - 5);

        // Đỉnh trái (-radius, 0): hướng xuống dưới
        g.moveTo(-radius, arrowLen);
        g.lineTo(-radius, -arrowLen);
        g.lineTo(-radius + 5, -arrowLen + 6);
        g.moveTo(-radius, -arrowLen);
        g.lineTo(-radius - 5, -arrowLen + 6);

        // Đỉnh dưới (0, -radius): hướng sang phải
        g.moveTo(-arrowLen, -radius);
        g.lineTo(arrowLen, -radius);
        g.lineTo(arrowLen - 6, -radius + 5);
        g.moveTo(arrowLen, -radius);
        g.lineTo(arrowLen - 6, -radius - 5);

        // Đỉnh phải (radius, 0): hướng lên trên
        g.moveTo(radius, -arrowLen);
        g.lineTo(radius, arrowLen);
        g.lineTo(radius + 5, arrowLen - 6);
        g.moveTo(radius, arrowLen);
        g.lineTo(radius - 5, arrowLen - 6);

        g.stroke();
    }

    private removeHintDebug(): void {
        const gNode = this.node.getChildByName('__MakeupTargetHintDebug__');
        if (gNode) gNode.destroy();

        const allDebugs = this.node.getComponentsInChildren(Graphics);
        for (const g of allDebugs) {
            if (g.node && g.node.name === '__MakeupTargetHintDebug__') {
                g.node.destroy();
            }
        }
    }
}
