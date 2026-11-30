import { _decorator, Component, Node, sp, Sprite, SpriteFrame, Vec3, UITransform } from 'cc';
import { EDITOR } from 'cc/env';
const { ccclass, property, executeInEditMode } = _decorator;

/**
 * Gắn 1 ảnh (SpriteFrame) vào 1 xương Spine theo TÊN xương.
 * Ảnh đi theo vị trí / xoay / scale của xương khi chạy animation.
 *
 * Cách dùng:
 *  1. Add component này lên node có sp.Skeleton (vd: SantaTopSpine).
 *  2. Nhập Bone Name (vd "I-BODY2c"), kéo ảnh vào Sprite Frame.
 *  3. Chỉnh vị trí: kéo/xoay/scale trực tiếp node "Image" trên Scene,
 *     hoặc gõ Offset / Image Scale / Angle trong Inspector (2 chiều đồng bộ).
 *
 * LƯU Ý: Offset tính theo HỆ TRỤC CỦA XƯƠNG (đã xoay theo xương),
 * không phải trục X/Y của màn hình.
 *
 * Gọi từ code:
 *  comp.setImage(frame);
 *  comp.attach('I-BODY2c', frame);
 *  comp.detach();
 */
@ccclass('SpineBoneAttach')
@executeInEditMode
export class SpineBoneAttach extends Component {

    @property({ type: sp.Skeleton, tooltip: 'Để trống = lấy sp.Skeleton trên chính node này' })
    public skeleton: sp.Skeleton | null = null;

    @property({ tooltip: 'Tên xương, vd: I-BODY2c' })
    public boneName: string = 'I-BODY2c';

    @property({ type: SpriteFrame, tooltip: 'Ảnh cần gắn vào xương' })
    public spriteFrame: SpriteFrame | null = null;

    @property({ tooltip: 'Lệch vị trí so với xương (theo trục của xương). Có thể kéo node Image trên Scene thay vì gõ.' })
    public offset: Vec3 = new Vec3();

    @property({ tooltip: 'Scale ảnh' })
    public imageScale: Vec3 = new Vec3(1, 1, 1);

    @property({ tooltip: 'Xoay ảnh (độ), so với xương' })
    public angle: number = 0;

    // Node socket do component này quản lý (lưu vào scene để không tạo trùng)
    @property({ type: Node, visible: false })
    private _socketNode: Node | null = null;

    private _imageNode: Node | null = null;
    private _lastKey = '';

    protected start(): void {
        this.attach();
    }

    protected update(): void {
        if (!EDITOR) return;

        // 1. Người dùng kéo/xoay/scale node Image trên Scene -> ghi ngược vào Inspector
        if (this._imageNode && this._imageNode.isValid) {
            const n = this._imageNode;
            if (!n.position.equals(this.offset)) this.offset = n.position.clone();
            if (!n.scale.equals(this.imageScale)) this.imageScale = n.scale.clone();
            if (n.angle !== this.angle) this.angle = n.angle;
        }

        // 2. Người dùng sửa trong Inspector -> áp lại
        const key = this.makeKey();
        if (key !== this._lastKey) {
            this.attach();
        }
    }

    /** Đổi ảnh đang gắn */
    public setImage(frame: SpriteFrame | null): void {
        this.spriteFrame = frame;
        this.attach();
    }

    /** Gắn ảnh vào xương (có thể truyền tên xương / ảnh mới) */
    public attach(boneName?: string, frame?: SpriteFrame | null): void {
        if (boneName) this.boneName = boneName;
        if (frame !== undefined) this.spriteFrame = frame;
        this._lastKey = this.makeKey();

        const ske = this.getSkeleton();
        if (!ske || !this.boneName) return;

        const path = this.findBonePath(ske, this.boneName);
        if (!path) return; // đang gõ dở tên xương -> chưa làm gì

        // 1. Node socket: PHẢI là con trực tiếp của node Spine
        let socket = this._socketNode;
        if (!socket || !socket.isValid) {
            socket = new Node();
            socket.layer = ske.node.layer;
            ske.node.addChild(socket);
            this._socketNode = socket;
        } else if (socket.parent !== ske.node) {
            socket.setParent(ske.node);
        }
        socket.name = `Socket_${this.boneName}`;

        // 2. Node ảnh: con của socket (socket bị engine ghi transform xương mỗi frame)
        let image = socket.getChildByName('Image');
        if (!image) {
            image = new Node('Image');
            image.layer = ske.node.layer;
            image.addComponent(UITransform);
            image.addComponent(Sprite);
            socket.addChild(image);
        }
        this._imageNode = image;

        const sprite = image.getComponent(Sprite) || image.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.RAW;
        sprite.spriteFrame = this.spriteFrame;
        image.setPosition(this.offset);
        image.setScale(this.imageScale);
        image.angle = this.angle;

        // 3. Đăng ký socket: bỏ socket cũ của mình + mọi socket hỏng (target đã xoá / không còn là con trực tiếp)
        const sockets = (ske.sockets || []).filter(s =>
            s && s.target && s.target.isValid && s.target.parent === ske.node && s.target !== socket);
        sockets.push(new sp.SpineSocket(path, socket));
        ske.sockets = sockets;
    }

    /** Gỡ ảnh khỏi xương (gọi tay khi cần, KHÔNG tự gọi trong onDestroy
     *  vì Editor hủy/tạo lại component mỗi lần reload script) */
    public detach(): void {
        const ske = this.getSkeleton();
        const socket = this._socketNode;
        if (ske) {
            ske.sockets = (ske.sockets || []).filter(s =>
                s && s.target && s.target.isValid && s.target !== socket);
        }
        if (socket && socket.isValid) socket.destroy();
        this._socketNode = null;
        this._imageNode = null;
    }

    private getSkeleton(): sp.Skeleton | null {
        return this.skeleton || this.getComponent(sp.Skeleton);
    }

    private makeKey(): string {
        return [this.boneName, this.spriteFrame ? this.spriteFrame.uuid : '',
            this.offset.toString(), this.imageScale.toString(), this.angle].join('|');
    }

    // Socket cần path đầy đủ "root/.../I-BODY2c" -> dò từ tên xương
    private findBonePath(ske: sp.Skeleton, boneName: string): string | null {
        const paths: string[] = (ske as any).querySockets ? (ske as any).querySockets() : [];
        for (const p of paths) {
            if (p === boneName || p.endsWith('/' + boneName)) return p;
        }
        const json: any = ske.skeletonData && (ske.skeletonData as any).skeletonJson;
        if (json && Array.isArray(json.bones)) {
            const parent: Record<string, string> = {};
            for (const b of json.bones) parent[b.name] = b.parent;
            if (!(boneName in parent)) return null;
            const chain: string[] = [];
            let cur: string | undefined = boneName;
            while (cur) { chain.unshift(cur); cur = parent[cur]; }
            return chain.join('/');
        }
        return null;
    }
}
