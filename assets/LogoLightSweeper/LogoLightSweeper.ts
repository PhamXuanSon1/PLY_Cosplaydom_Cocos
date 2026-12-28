import {
    _decorator, Component, EffectAsset, Enum, Material, resources,
    Sprite, Tween, tween, UITransform, Vec4, view,
} from 'cc';

const { ccclass, disallowMultiple, property, requireComponent } = _decorator;
const EFFECT_PATH = 'LogoLightSweeper/LogoLightSweeper';

enum LogoPreset { Auto, Portrait, Landscape }
Enum(LogoPreset);

const PORTRAIT = { duration: 1.2, angle: 19 };
const LANDSCAPE = { duration: 0.9, angle: 12 };
const START_PAUSE = 0.15;
const END_PAUSE = 2;
const BAND_WIDTH = 0.18;
const BAND_INTENSITY = 0.75;
const BAND_SOFTNESS = 0.7;
const LIGHT_COLOR = new Vec4(1, 250 / 255, 235 / 255, 1);

@ccclass('LogoLightSweeper')
@requireComponent(Sprite)
@disallowMultiple(true)
export class LogoLightSweeper extends Component {
    @property({ type: LogoPreset, tooltip: 'Auto chọn preset logo theo hướng khung hình.' })
    preset = LogoPreset.Auto;

    private sprite: Sprite | null = null;
    private transform: UITransform | null = null;
    private originalMaterial: Material | null = null;
    private material: Material | null = null;
    private loading = false;
    private playingPreset: typeof PORTRAIT | null = null;
    private margin = 0.2;
    private readonly sweep = { position: -0.2 };
    private readonly uvX = new Vec4();
    private readonly uvY = new Vec4();
    private readonly savedUV: number[] = [];

    protected onLoad(): void {
        this.sprite = this.getComponent(Sprite);
        this.transform = this.getComponent(UITransform);
    }

    protected onEnable(): void {
        if (this.material) {
            this.Play();
            return;
        }
        if (this.loading) return;
        this.loading = true;
        resources.load(EFFECT_PATH, EffectAsset, (error, effect) => {
            if (!this.isValid) return;
            this.loading = false;
            if (error || !effect) {
                console.error('[LogoLightSweeper] Không nạp được shader. Kiểm tra assets/resources/LogoLightSweeper.', error);
                return;
            }
            const material = new Material();
            material.initialize({ effectAsset: effect });
            material.setProperty('bandWidth', BAND_WIDTH);
            material.setProperty('bandIntensity', BAND_INTENSITY);
            material.setProperty('bandSoftness', BAND_SOFTNESS);
            material.setProperty('lightColor', LIGHT_COLOR);
            this.material = material;
            if (this.enabledInHierarchy) this.Play();
        });
    }

    protected lateUpdate(): void {
        if (this.playingPreset && this.playingPreset !== this.resolvePreset()) this.Play();
        this.syncUV();
    }

    protected onDisable(): void {
        this.Stop();
        if (this.sprite?.isValid && this.sprite.customMaterial === this.material) {
            this.sprite.customMaterial = this.originalMaterial;
        }
    }

    protected onDestroy(): void {
        this.Stop();
        this.material?.destroy();
        this.material = null;
    }

    public Play(): void {
        if (!this.enabledInHierarchy || !this.sprite?.isValid || !this.material) return;
        Tween.stopAllByTarget(this.sweep);
        const preset = this.resolvePreset();
        this.playingPreset = preset;
        const tilt = Math.tan(preset.angle * Math.PI / 180)
            * (this.transform?.height ?? 1) / Math.max(1, this.transform?.width ?? 1);
        this.margin = BAND_WIDTH * 0.5 + Math.abs(tilt) * 0.5 + 0.02;
        this.material.setProperty('bandTilt', tilt);
        this.sweep.position = -this.margin;
        this.material.setProperty('sweepPosition', this.sweep.position);
        this.syncUV();
        if (this.sprite.customMaterial !== this.material) {
            this.originalMaterial = this.sprite.customMaterial;
            this.sprite.customMaterial = this.material;
        }

        tween(this.sweep)
            .delay(START_PAUSE)
            .to(preset.duration, { position: 1 + this.margin }, {
                easing: 'sineInOut',
                onUpdate: () => this.material?.setProperty('sweepPosition', this.sweep.position),
            })
            .delay(END_PAUSE)
            .call(() => this.Play())
            .start();
    }

    /** Gắn vào event (VD On Intro Finished của IntroLogo): để component tắt sẵn, logo bay vào chỗ xong mới bắt đầu quét sáng. */
    public StartSweep(): void {
        this.enabled = true;
    }

    public Stop(): void {
        Tween.stopAllByTarget(this.sweep);
        this.playingPreset = null;
        this.sweep.position = -this.margin;
        this.material?.setProperty('sweepPosition', this.sweep.position);
    }

    private resolvePreset(): typeof PORTRAIT {
        if (this.preset === LogoPreset.Portrait) return PORTRAIT;
        if (this.preset === LogoPreset.Landscape) return LANDSCAPE;
        const size = view.getVisibleSize();
        return size.width > size.height ? LANDSCAPE : PORTRAIT;
    }

    private syncUV(): void {
        const uv = this.sprite?.spriteFrame?.uv;
        if (!uv || !this.material || uv.every((value, i) => value === this.savedUV[i])) return;

        // Dùng UV thật của SpriteFrame để giữ đúng vệt quét khi ảnh nằm trong atlas.
        const ax = uv[2] - uv[0], ay = uv[3] - uv[1];
        const bx = uv[4] - uv[0], by = uv[5] - uv[1];
        const determinant = ax * by - ay * bx;
        if (Math.abs(determinant) < 1e-10) return;
        for (let i = 0; i < 8; i++) this.savedUV[i] = uv[i];
        this.uvX.set(by / determinant, -bx / determinant, (bx * uv[1] - by * uv[0]) / determinant, 0);
        this.uvY.set(-ay / determinant, ax / determinant, (ay * uv[0] - ax * uv[1]) / determinant, 0);
        this.material.setProperty('uvTransformX', this.uvX);
        this.material.setProperty('uvTransformY', this.uvY);
    }
}
