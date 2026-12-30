import { _decorator, Component, director, Director, sp } from 'cc';
const { ccclass, property, requireComponent } = _decorator;

/**
 * Ép trạng thái slot cho 1 spine không có Character (VD: spine trước / sau ở màn intro).
 * Tư thế gốc của spine có slot hiện sẵn không mong muốn (VD Yzma có cos_lip) thì tắt ở đây.
 * Áp ngay trước khi vẽ mỗi khung để animation không bật lại.
 */
@ccclass('SpineStartSlots')
@requireComponent(sp.Skeleton)
export class SpineStartSlots extends Component {
    @property({ tooltip: 'Các slot cần tắt, cách nhau bằng dấu ; (VD: cos_lip;base_bodysuit)' })
    public hideSlots: string = '';

    @property({ tooltip: 'Các slot cần bật: "slot, attachment; slot2, attachment2"' })
    public showSlots: string = '';

    private skel: sp.Skeleton | null = null;
    private pairs: [string, string][] = [];

    protected onLoad(): void {
        this.skel = this.getComponent(sp.Skeleton);
        this.pairs = [];
        for (const s of (this.hideSlots || '').split(';')) {
            const n = s.trim();
            if (n) this.pairs.push([n, '']);
        }
        for (const raw of (this.showSlots || '').split(';')) {
            const i = raw.indexOf(',');
            if (i < 0) continue;
            const slot = raw.substring(0, i).trim();
            const att = raw.substring(i + 1).trim();
            if (slot && att) this.pairs.push([slot, att]);
        }
    }

    protected onEnable(): void {
        director.on(Director.EVENT_BEFORE_DRAW, this.apply, this);
    }

    protected onDisable(): void {
        director.off(Director.EVENT_BEFORE_DRAW, this.apply, this);
    }

    private apply(): void {
        if (!this.skel || !this.pairs.length) return;
        const k: any = (this.skel as any)._skeleton;
        for (const [slot, att] of this.pairs) {
            try {
                if (k && typeof k.findSlot === 'function' && !k.findSlot(slot)) continue;
                this.skel.setAttachment(slot, att);
            } catch (e) { /* slot không tồn tại */ }
        }
    }
}
