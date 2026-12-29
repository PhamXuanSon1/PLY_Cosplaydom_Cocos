import { _decorator, CCFloat, Component, easing, Node, UITransform, Vec3, view } from 'cc';
const { ccclass, property } = _decorator;

/**
 * Gắn vào node logo. Đang ở màn intro thì logo nằm GIỮA bề ngang màn hình, vào màn chơi thì trượt về chỗ đặt trong scene.
 * Máy có tai thỏ thì hạ logo xuống dưới phần bị che (cả màn intro lẫn màn chơi).
 * Tính lại mỗi frame nên xoay ngang / dọc vẫn đúng giữa. IntroLogo bay tới đúng chỗ logo đang đứng.
 */
/** Cạnh dài màn hình (px CSS) của iPhone có Dynamic Island. iPhone dài khác (tỉ lệ > 2) là loại tai thỏ. */
const ISLAND_SCREENS = [852, 874, 912, 932, 956];

/**
 * Phần trên màn hình bị tai thỏ / Dynamic Island / camera đục lỗ che (px CSS), 0 nếu không có hoặc đang cầm ngang.
 * Webview quảng cáo thường không báo vùng an toàn (cần viewport-fit=cover), nên không đọc được thì đoán theo cỡ màn hình,
 * và chỉ khi game phủ kín màn: mạng đã chừa sẵn thanh trạng thái thì không hạ thêm.
 */
function topCutout(): number {
    if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) return 0;
    const w = window.innerWidth, h = window.innerHeight;
    if (!w || h <= w) return 0;

    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';
    document.body.appendChild(probe);
    const inset = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    probe.remove();
    if (inset > 0) return inset;

    const long = Math.max(screen.width, screen.height), short = Math.min(screen.width, screen.height);
    if (long / short < 2 || h < long - 4) return 0;
    const ua = navigator.userAgent;
    if (/iPhone/i.test(ua)) return ISLAND_SCREENS.indexOf(Math.round(long)) >= 0 ? 54 : 40;
    return /Android/i.test(ua) ? 32 : 0;
}

@ccclass('LogoDock')
export class LogoDock extends Component {
    @property({ type: Node, displayName: 'Intro Node', tooltip: 'Node màn intro. Node này đang bật = đang ở intro.' })
    public introNode: Node | null = null;

    @property({ type: Node, displayName: 'Screen Center', tooltip: 'Node nằm giữa màn hình (Canvas).' })
    public screenCenter: Node | null = null;

    @property({ type: CCFloat, min: 0, displayName: 'Slide Duration', tooltip: 'Thời gian trượt từ giữa về chỗ của logo khi vào màn chơi (giây).' })
    public slideDuration: number = 0.5;

    @property({ displayName: 'Avoid Notch', tooltip: 'Máy có tai thỏ / Dynamic Island: hạ logo xuống cho khỏi bị che.' })
    public avoidNotch: boolean = true;

    @property({ type: CCFloat, min: 0, displayName: 'Notch Gap', tooltip: 'Khoảng hở giữa phần bị che và mép trên logo (đơn vị thiết kế).', visible: function (this: LogoDock) { return this.avoidNotch; } })
    public notchGap: number = 12;

    private readonly home = new Vec3();
    private readonly p = new Vec3();
    private k = 0; // 1 = giữa màn hình, 0 = chỗ đặt trong scene
    private age = 0;
    private homeScaleY = 1; // cỡ gốc: IntroLogo làm logo nảy lúc đáp nên không đọc cỡ hiện tại
    private drop = 0; // đang hạ logo xuống bao nhiêu
    private screenKey = '';

    protected onLoad(): void {
        this.home.set(this.node.position);
        this.homeScaleY = Math.abs(this.node.scale.y);
    }

    protected lateUpdate(dt: number): void {
        const inIntro = !!this.introNode && this.introNode.activeInHierarchy;
        this.age += dt;
        // Lúc mới mở GameManager còn đang chọn màn: đặt thẳng, không trượt
        if (inIntro || this.age < 0.3 || this.slideDuration <= 0) this.k = inIntro ? 1 : 0;
        else this.k = Math.max(0, this.k - dt / this.slideDuration);

        let x = this.home.x;
        const parent = this.node.parent;
        if (this.k > 0 && this.screenCenter && parent) {
            parent.inverseTransformPoint(this.p, this.screenCenter.worldPosition);
            x += (this.p.x - x) * easing.cubicInOut(this.k);
        }
        this.updateDrop();
        const y = this.home.y - this.drop;
        const now = this.node.position;
        if (Math.abs(now.x - x) > 0.01 || Math.abs(now.y - y) > 0.01) this.node.setPosition(x, y, now.z);
    }

    /** Chỉ tính lại khi cỡ màn hình đổi. Node cha (LogoTop) luôn nằm ở mép trên màn hình. */
    private updateDrop(): void {
        if (!this.avoidNotch || typeof window === 'undefined') { this.drop = 0; return; }
        const size = view.getVisibleSize();
        const key = window.innerWidth + 'x' + window.innerHeight + '/' + size.width + 'x' + size.height;
        if (key === this.screenKey) return;
        this.screenKey = key;
        const cut = topCutout();
        const ui = this.node.getComponent(UITransform);
        const top = -(this.home.y + (ui ? ui.height * (1 - ui.anchorY) * this.homeScaleY : 0)); // mép trên logo cách mép màn hình
        this.drop = cut > 0 ? Math.max(0, cut * size.height / window.innerHeight + this.notchGap - top) : 0;
    }
}
