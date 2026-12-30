import { _decorator, Component, director, Director, Node, sp } from 'cc';
import { SlotAttachmentPair } from '../Data/SlotAttachmentPair';
const { ccclass, property } = _decorator;

@ccclass('Character')
export class Character extends Component {

    @property({ type: sp.Skeleton,
                tooltip: "Spine skeleton component của nhân vật"
    })
    public spineSkeleton: sp.Skeleton | null = null;

    // Lưu lại trạng thái ép buộc của các slot (slotName -> attachmentName)
    private forcedAttachments: Map<string, string> = new Map();

    protected start(): void {
        if(!this.spineSkeleton){
            this.spineSkeleton = this.getComponent(sp.Skeleton);
        }
    }
    
    protected onEnable(): void {
        // Spine áp animation SAU update() -> nếu ép attachment trong update thì animation (VD: happy có key cos_lip)
        // sẽ đè lại, slot bị tắt lại hiện ra. Áp ngay trước khi vẽ để trạng thái bật/tắt của người chơi luôn thắng.
        director.on(Director.EVENT_BEFORE_DRAW, this.applyForcedAttachments, this);
    }

    protected onDisable(): void {
        director.off(Director.EVENT_BEFORE_DRAW, this.applyForcedAttachments, this);
    }

    // áp dụng lại các attachment đã ép buộc cho các slot
    public applyForcedAttachments(): void {
        if(!this.spineSkeleton) return;
        const skeleton = (this.spineSkeleton as any)._skeleton;
        // Cảm xúc (SpineEmotionController) đang ép slot nào thì Character nhường slot đó
        const emotion: any = this.getComponent("SpineEmotionController");

        for(const [slotName, attachmentName] of this.forcedAttachments.entries()){
            try{
                if (skeleton && typeof skeleton.findSlot === 'function' && !skeleton.findSlot(slotName)) {
                    continue;
                }
                if (emotion && typeof emotion.hasOverride === 'function' && emotion.hasOverride(slotName)) {
                    continue;
                }
                // LƯU Ý: binding native (wasm) của Spine chỉ nhận std::string.
                // Truyền null sẽ ném BindingError, nên dùng chuỗi rỗng để gỡ attachment.
                this.spineSkeleton.setAttachment(slotName, attachmentName ?? '');
            } catch (error) {
                // Bỏ qua log warning ở update loop để tránh spam console
            }
        }
    }

    //Thay đổi attachment cho 1 slot cụ thể và lưu vào trạng thái ép buộc 
    public turnSlotAttachment(slotName: string, attachmentName: string | null = null): void {
        if(!this.spineSkeleton){
            this.spineSkeleton = this.getComponent(sp.Skeleton);
        }
        if(!this.spineSkeleton) return;

        try{
            const skeleton = (this.spineSkeleton as any)._skeleton;
            // Kiểm tra an toàn xem slot có thực sự tồn tại trong bộ Spine này không
            if (skeleton && typeof skeleton.findSlot === 'function') {
                const slot = skeleton.findSlot(slotName);
                if (!slot) {
                    // Slot không tồn tại trong Skeleton này -> bỏ qua an toàn
                    return;
                }
            }

            // Nếu attachmentName rỗng/null -> dùng chuỗi rỗng để Spine gỡ attachment khỏi slot.
            // KHÔNG truyền null: binding native (wasm) chỉ nhận std::string
            // -> "BindingError: Cannot pass non-string to std::string".
            const targetAttachment = (!attachmentName || attachmentName.trim() === '') ? '' : attachmentName;
            this.spineSkeleton.setAttachment(slotName, targetAttachment);

            // Lưu lại trạng thái ép buộc ('' nghĩa là tắt slot)
            this.forcedAttachments.set(slotName, targetAttachment);
        } catch (error) {
            console.error(`Lỗi khi thay đổi attachment cho slot "${slotName}" với attachment "${attachmentName}":`, error);
        }
    }

    // Bật danh sách các cặp Slot-Attachment.
    // Hỗ trợ 2 kiểu gọi:
    //  - Từ code:         truyền mảng SlotAttachmentPair[]
    //  - Từ EventHandler: truyền chuỗi "slot/attachment, slot/attachment" (Cocos đưa CustomEventData vào dưới dạng string)
    public turnOnSlotAttachments(pairs: SlotAttachmentPair[] | string): void {
        if(!this.spineSkeleton) return;

        if(typeof pairs === 'string'){
            this.applySlotDataString(pairs, true);
            return;
        }

        for(const pair of pairs){
            if(pair.isEnabled){
                this.turnSlotAttachment(pair.slotName, pair.attachmentName);
            }
        }
    }


    //Tắt danh sách các cặp Slot-Attachment (nhận mảng hoặc chuỗi "slot, slot" / "slot/attachment, ..." từ EventHandler)
    public turnOffSlotAttachments(pairs: SlotAttachmentPair[] | string): void {
        if(!this.spineSkeleton) return;

        if(typeof pairs === 'string'){
            this.applySlotDataString(pairs, false);
            return;
        }

        for(const pair of pairs){
            if(pair.isEnabled){
                this.turnSlotAttachment(pair.slotName, null); // Tắt attachment bằng cách đặt null
            }
        }
    }

    /**
     * Parse chuỗi CustomEventData rồi bật/tắt từng slot.
     * Định dạng: "slotName, attachmentName" cho 1 cặp; nhiều cặp ngăn nhau bằng dấu ';'.
     * Ví dụ: "Hair_F/Added_Bangs, Hair/Added_Bangs; Item_F/Set_K_Headband, Item/Headband"
     * Nếu bỏ phần attachment (không có dấu phẩy) thì mặc định attachment = tên slot.
     *
     * LƯU Ý: tên slot & attachment của Spine có thể chứa dấu '/', nên KHÔNG dùng '/' làm dấu phân cách.
     * @param turnOn true = bật (gán attachment), false = tắt (gán null)
     */
    private applySlotDataString(data: string, turnOn: boolean): void {
        const pairs = data.split(';');
        for(const rawPair of pairs){
            // Chỉ tách ở dấu phẩy ĐẦU TIÊN: trước là slot, sau là attachment (để tên chứa '/' không bị vỡ).
            const commaIdx = rawPair.indexOf(',');
            const slotName = (commaIdx >= 0 ? rawPair.substring(0, commaIdx) : rawPair).trim();
            if(!slotName) continue;

            const attachmentName = commaIdx >= 0 ? rawPair.substring(commaIdx + 1).trim() : '';
            this.turnSlotAttachment(slotName, turnOn ? (attachmentName || slotName) : null);
        }
    }


    @property({ tooltip: "Animation nhắm mắt (để trống = không dùng). Gọi closeEyes / openEyes từ On Grab / On Drop của item." })
    public eyeCloseAnim: string = '';
    @property({ tooltip: "Animation mở mắt lại" })
    public eyeOpenAnim: string = '';
    private eyesClosed: boolean = false;

    @property({ tooltip: "Spine không có anim nhắm mắt: tên bone kéo mí mắt (VD Eyes_ctrl). Để trống = không dùng." })
    public eyeCloseBone: string = '';
    @property({ tooltip: "Độ dịch bone (đơn vị spine, trục y của bone cha) khi nhắm mắt. VD -60." })
    public eyeCloseOffsetY: number = -60;
    @property({ tooltip: "Thời gian nhắm / mở mắt (giây) khi dùng bone." })
    public eyeCloseDuration: number = 0.12;
    private eyeBoneBaseY: number | null = null;
    private eyeBoneK = 0;

    /** Nhắm mắt (chạy trên track riêng nên không ảnh hưởng idle / cảm xúc). */
    public closeEyes(): void {
        if (!this.spineSkeleton || this.eyesClosed) return;
        if (this.eyeCloseAnim) {
            this.eyesClosed = true;
            this.spineSkeleton.setAnimation(2, this.eyeCloseAnim, false);
        } else if (this.eyeCloseBone) {
            this.eyesClosed = true;
        }
    }

    public openEyes(): void {
        if (!this.spineSkeleton || !this.eyesClosed) return;
        this.eyesClosed = false;
        if (this.eyeOpenAnim) this.spineSkeleton.setAnimation(2, this.eyeOpenAnim, false);
    }

    protected update(dt: number): void {
        if (!this.eyeCloseBone || !this.spineSkeleton) return;
        const goal = this.eyesClosed ? 1 : 0;
        if (this.eyeBoneK === goal && this.eyeBoneBaseY === null) return;
        const k: any = (this.spineSkeleton as any)._skeleton;
        const bone = k && typeof k.findBone === 'function' ? k.findBone(this.eyeCloseBone) : null;
        if (!bone) return;
        if (this.eyeBoneBaseY === null) this.eyeBoneBaseY = bone.y;
        const step = this.eyeCloseDuration > 0 ? dt / this.eyeCloseDuration : 1;
        this.eyeBoneK = goal > this.eyeBoneK ? Math.min(goal, this.eyeBoneK + step) : Math.max(goal, this.eyeBoneK - step);
        bone.y = (this.eyeBoneBaseY as number) + this.eyeCloseOffsetY * this.eyeBoneK;
    }

    /**
     * Tạo dáng kết: chạy anim đầu 1 lần rồi lặp anim sau. CustomEventData = "End game, End game idle".
     * Anim tạo dáng tự đổi tay / áo / phụ kiện nên bỏ hết các slot đang ép để không đè lên anim.
     */
    public playEndPose(customEventData: string): void {
        if (!this.spineSkeleton) return;
        const names = (customEventData || '').split(',').map(s => s.trim()).filter(s => !!s);
        if (names.length === 0) return;
        this.forcedAttachments.clear();
        this.openEyes();
        this.spineSkeleton.setAnimation(0, names[0], names.length === 1);
        if (names.length > 1) this.spineSkeleton.addAnimation(0, names[1], true);
    }

    // Tắt 1 slot cụ thể
    public turnOffSlotAttachment(slotName: string): void {
        if(!this.spineSkeleton) return;
        this.turnSlotAttachment(slotName, null); // Tắt attachment bằng cách đặt null
    }


    //Chỉnh độ trong suốt (Alpha 0..1) của 1 Slot
    public setSlotAlpha(slotName: string, alpha: number): void {
        if(!this.spineSkeleton){
            this.spineSkeleton = this.getComponent(sp.Skeleton);
        }
        if(!this.spineSkeleton) return;

        const skeleton = (this.spineSkeleton as any)._skeleton;
        const slot = this.spineSkeleton.findSlot(slotName) || (skeleton ? skeleton.findSlot(slotName) : null);
        if(slot){
            if (slot.color) {
                slot.color.a = alpha;
            } else if (typeof slot.a !== 'undefined') {
                slot.a = alpha;
            }
        } else {
            console.warn(`Không tìm thấy slot "${slotName}" trong Spine Skeleton để chỉnh độ trong suốt.`);
        }
    }
}

