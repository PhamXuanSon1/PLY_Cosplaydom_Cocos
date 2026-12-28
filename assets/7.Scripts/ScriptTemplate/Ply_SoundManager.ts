import { _decorator, AudioClip, AudioSource, Node, Enum, CCFloat, CCInteger } from 'cc';
import { Ply_Singleton } from './Ply_Singleton';
const { ccclass, property } = _decorator;

/**
 * Enum cac loai hieu ung am thanh (FX).
 */
export enum FxType {
    Click = 0,
    Happy = 1,
    Wrong = 2,
    Spray = 3,
    Brush = 4,
    Correct = 5,
    Pop = 6,
    Comb = 7,
    Scissors = 8,
    Curling = 9,
    /** Tieng phat khi mot DrawItem loai SnapToTarget dinh dung vao target. */
    Snap = 10,
    /** Tieng tich tac dong ho dem nguoc (ClockTimer). */
    Clock = 11,
    /** Tieng nuoc (rua mat, voi nuoc...). */
    Water = 12,
    /** Tieng correct thu 2 (bien the khac cua Correct). */
    Correct2 = 13,
    /** Tieng nuoc chay cua voi sen (loop khi cam voi sen). */
    WaterShower = 14,
    /** Bop kem / sua rua mat / dau goi. */
    Cream = 15,
    /** Lau khan. */
    Towel = 16,
    /** May say toc (loop). */
    Dryer = 17,
    /** May rua mat (loop). */
    WashMachine = 18,
    /** Lap lanh khi cham phan. */
    Magic = 19,
    /** Mo nap hop. */
    BoxOpen = 20,
    /** Ve but tren vai. */
    Marker = 21,
    /** Cat vai. */
    CutPaper = 22,
    /** Khau kim. */
    Sew = 23,
    /** Mac / coi do. */
    Cloth = 24,
}
Enum(FxType);

/**
 * So luong FxType. Cac mang fxSources/queuedCount/queueTimers duoc danh index
 * bang gia tri enum nen phai dai bang so phan tu cua enum - truoc day hard-code
 * 10, them mot loai moi la tran mang.
 *
 * LUU Y: gia tri so cua tung FxType duoc luu thang vao scene/prefab
 * (Complete FX Type, Loop FX To Play...). Chi duoc THEM vao CUOI enum, khong
 * duoc chen vao giua, neu khong moi tham chieu cu se tro sai am thanh.
 */
const FX_TYPE_COUNT = Object.keys(FxType).filter((k) => isNaN(Number(k))).length;

/**
 * Cau hinh du lieu am thanh.
 * Tuong duong voi class SoundData trong Unity gom AudioClip, volume va repeatCount.
 */
@ccclass('SoundData')
class SoundData {
    @property(AudioClip)
    clip: AudioClip | null = null;

    @property({ type: CCFloat, range: [0, 1], slide: true })
    volume: number = 1;

    @property(CCInteger)
    repeatCount: number = 1;
}

/**
 * Cau hinh FX Audio - chua tat ca du lieu am thanh hieu ung.
 * Moi truong tuong ung voi mot gia tri trong enum FxType.
 */
@ccclass('FxAudio')
class FxAudio {
    @property(SoundData)
    clickBox: SoundData = new SoundData();

    @property(SoundData)
    happy: SoundData = new SoundData();

    @property(SoundData)
    wrong: SoundData = new SoundData();

    @property(SoundData)
    spray: SoundData = new SoundData();

    @property(SoundData)
    brush: SoundData = new SoundData();

    @property(SoundData)
    correct: SoundData = new SoundData();

    @property(SoundData)
    pop: SoundData = new SoundData();

    @property(SoundData)
    comb: SoundData = new SoundData();

    @property(SoundData)
    scissors: SoundData = new SoundData();

    @property(SoundData)
    curling: SoundData = new SoundData();

    @property(SoundData)
    snap: SoundData = new SoundData();

    @property(SoundData)
    clock: SoundData = new SoundData();

    @property(SoundData)
    water: SoundData = new SoundData();

    @property(SoundData)
    correct2: SoundData = new SoundData();

    @property(SoundData)
    waterShower: SoundData = new SoundData();

    @property(SoundData)
    cream: SoundData = new SoundData();

    @property(SoundData)
    towel: SoundData = new SoundData();

    @property(SoundData)
    dryer: SoundData = new SoundData();

    @property(SoundData)
    washMachine: SoundData = new SoundData();

    @property(SoundData)
    magic: SoundData = new SoundData();

    @property(SoundData)
    boxOpen: SoundData = new SoundData();

    @property(SoundData)
    marker: SoundData = new SoundData();

    @property(SoundData)
    cutPaper: SoundData = new SoundData();

    @property(SoundData)
    sew: SoundData = new SoundData();

    @property(SoundData)
    cloth: SoundData = new SoundData();
}

/**
 * Quan ly am thanh duoc chuyen tu Unity Ply_SoundManager.
 * 
 * Cac diem khac biet chinh so voi Unity:
 * - Dung AudioSource component cua Cocos thay vi Unity AudioSource
 * - Dung schedule va callback kiem tra hang cho thay vi Coroutine
 * - Nhac nen (BGM) dung component AudioSource rieng gan qua Inspector
 * - Am thanh FX phat qua AudioSource.playOneShot() hoac play()
 */
@ccclass('Ply_SoundManager')
export class Ply_SoundManager extends Ply_Singleton {

    public static Ins: Ply_SoundManager | null = null;

    @property(FxAudio)
    fxAudio: FxAudio = new FxAudio();

    @property(AudioSource)
    bgm1: AudioSource | null = null;

    private fxSources: (AudioSource | null)[] = new Array(FX_TYPE_COUNT).fill(null);
    private queuedCount: number[] = new Array(FX_TYPE_COUNT).fill(0);
    private queueTimers: (number | null)[] = new Array(FX_TYPE_COUNT).fill(null);
    /** Cac AudioSource phu de phat chong (repeatCount) cho tung FxType. */
    private fxRepeatSources: AudioSource[][] = new Array(FX_TYPE_COUNT).fill(null).map(() => []);

    private isMute: boolean = false;

    onLoad() {
        super.onLoad();
        Ply_SoundManager.Ins = this;
    }

    start() {
        this.playBGM1();
    }

    /**
     * Phat am thanh hieu ung ngay lap tuc.
     * Neu dang phat, no se phat lai tu dau.
     */
    public playFx(fxType: FxType) {
        if (this.isMute) return;

        const data = this.getSoundData(fxType);
        if (!data || !data.clip) return;

        const index = fxType as number;
        if (!this.fxSources[index]) {
            this.fxSources[index] = this.createAudioSource(`SoundFX_${FxType[fxType]}`);
        }

        const source = this.fxSources[index]!;
        source.clip = data.clip;
        source.volume = data.volume;
        source.loop = false;
        source.play();
        this.playRepeats(fxType, data, false);
    }

    /**
     * Phat am thanh hieu ung theo hang cho.
     * Neu dang phat, dua toi da 1 lan vao hang cho.
     * Neu ang ranh, phat ngay va bat dau kiem tra hang cho.
     */
    public playFxQueued(fxType: FxType) {
        if (this.isMute) return;

        const data = this.getSoundData(fxType);
        if (!data || !data.clip) return;

        const index = fxType as number;
        if (!this.fxSources[index]) {
            this.fxSources[index] = this.createAudioSource(`SoundFX_Queued_${FxType[fxType]}`);
        }

        const source = this.fxSources[index]!;
        source.clip = data.clip;
        source.volume = data.volume;
        source.loop = false;

        if (source.playing) {
            // Neu đang phat, chi cho vao hang cho toi da 1 lan
            this.queuedCount[index] = 1;
        } else {
            // Neu ranh thi phat luon
            source.play();
            this.playRepeats(index as FxType, data, false);

            // Bat dau qua trinh kiem tra hang cho
            this.startQueueCheck(index);
        }
    }

    /**
     * Kiem tra hang cho dinh ky va phat am thanh tiep theo.
     * Thay the cho CheckQueueRoutine dung Coroutine trong Unity.
     */
    private startQueueCheck(index: number) {
        if (this.queueTimers[index] !== null) {
            this.unschedule(this.checkQueueCallback.bind(this, index));
        }

        const callback = () => {
            const source = this.fxSources[index];
            if (!source) {
                this.unschedule(callback);
                this.queueTimers[index] = null;
                return;
            }

            if (!source.playing) {
                if (this.queuedCount[index] > 0) {
                    this.queuedCount[index] = 0;
                    source.play();
                    const data = this.getSoundData(index as FxType);
                    if (data) this.playRepeats(index as FxType, data, false);
                } else {
                    this.unschedule(callback);
                    this.queueTimers[index] = null;
                }
            }
        };

        this.schedule(callback, 0.016);
    }

    private checkQueueCallback(index: number) {
        // Callback giu tham chieu
    }

    /**
     * Phat am thanh hieu ung lặp lai (loop).
     */
    public playLoopFx(fxType: FxType) {
        if (this.isMute) return;

        const data = this.getSoundData(fxType);
        if (!data || !data.clip) return;

        const index = fxType as number;
        if (!this.fxSources[index]) {
            this.fxSources[index] = this.createAudioSource(`SoundFX_Loop_${FxType[fxType]}`);
        }

        const source = this.fxSources[index]!;
        source.clip = data.clip;
        source.volume = data.volume;
        source.loop = true;
        source.play();
        this.playRepeats(fxType, data, true);
    }

    /**
     * Phat chong them (repeatCount - 1) ban sao cung luc de tang am luong (giong Unity).
     * Dung AudioSource rieng cho tung ban sao thay vi playOneShot: playOneShot tren web
     * load clip bat dong bo & khong dam bao phat, nen truoc day repeat khong co tac dung.
     */
    private playRepeats(fxType: FxType, data: SoundData, loop: boolean) {
        const index = fxType as number;
        const extra = Math.max(0, Math.floor(data.repeatCount) - 1);
        if (extra <= 0) return;

        let pool = this.fxRepeatSources[index];
        if (!pool) pool = this.fxRepeatSources[index] = [];
        for (let i = 0; i < extra; i++) {
            if (!pool[i]) pool[i] = this.createAudioSource(`SoundFX_${FxType[fxType]}_Repeat${i + 1}`);
            const extraSource = pool[i];
            extraSource.clip = data.clip;
            extraSource.volume = data.volume;
            extraSource.loop = loop;
            extraSource.play();
        }
    }

    private stopRepeats(index: number) {
        const pool = this.fxRepeatSources[index];
        if (pool) for (const src of pool) if (src) src.stop();
    }

    /**
     * Dung mot am thanh hieu ung cu the.
     */
    public stopFx(fxType: FxType) {
        const index = fxType as number;
        if (index >= 0 && index < this.fxSources.length && this.fxSources[index]) {
            this.fxSources[index]!.stop();
        }
        this.stopRepeats(index);
    }

    /**
     * Phat nhac nen.
     */
    public playBGM1() {
        if (this.isMute) return;
        if (this.bgm1 && !this.bgm1.playing) {
            this.bgm1.play();
        }
    }

    /**
     * Phat nhac nen (alias cho playBGM1).
     */
    public playBGM2() {
        this.playBGM1();
    }

    /**
     * Lay SoundData tuong ung voi FxType.
     */
    private getSoundData(type: FxType): SoundData | null {
        switch (type) {
            case FxType.Click: return this.fxAudio.clickBox;
            case FxType.Happy: return this.fxAudio.happy;
            case FxType.Wrong: return this.fxAudio.wrong;
            case FxType.Spray: return this.fxAudio.spray;
            case FxType.Brush: return this.fxAudio.brush;
            case FxType.Correct: return this.fxAudio.correct;
            case FxType.Pop: return this.fxAudio.pop;
            case FxType.Comb: return this.fxAudio.comb;
            case FxType.Scissors: return this.fxAudio.scissors;
            case FxType.Curling: return this.fxAudio.curling;
            case FxType.Snap: return this.fxAudio.snap;
            case FxType.Clock: return this.fxAudio.clock;
            case FxType.Water: return this.fxAudio.water;
            case FxType.Correct2: return this.fxAudio.correct2;
            case FxType.WaterShower: return this.fxAudio.waterShower;
            case FxType.Cream: return this.fxAudio.cream;
            case FxType.Towel: return this.fxAudio.towel;
            case FxType.Dryer: return this.fxAudio.dryer;
            case FxType.WashMachine: return this.fxAudio.washMachine;
            case FxType.Magic: return this.fxAudio.magic;
            case FxType.BoxOpen: return this.fxAudio.boxOpen;
            case FxType.Marker: return this.fxAudio.marker;
            case FxType.CutPaper: return this.fxAudio.cutPaper;
            case FxType.Sew: return this.fxAudio.sew;
            case FxType.Cloth: return this.fxAudio.cloth;
            default: return null;
        }
    }

    /**
     * Tat tieng chi rieng cac am thanh FX.
     */
    public muteFx() {
        this.isMute = true;
        for (let i = 0; i < this.fxSources.length; i++) {
            if (this.fxSources[i]) {
                this.fxSources[i]!.stop();
            }
            this.stopRepeats(i);
        }
    }

    /**
     * Tat toan bo am thanh (BGM + FX).
     */
    public mute() {
        this.isMute = true;
        if (this.bgm1) this.bgm1.stop();
        for (let i = 0; i < this.fxSources.length; i++) {
            if (this.fxSources[i]) {
                this.fxSources[i]!.stop();
            }
            this.stopRepeats(i);
        }
    }

    /**
     * Bat lai am thanh.
     */
    public unmute() {
        this.isMute = false;
    }

    /**
     * Tao mot AudioSource component moi tren node con.
     */
    private createAudioSource(name: string): AudioSource {
        const audioNode = new Node(name);
        audioNode.setParent(this.node);
        return audioNode.addComponent(AudioSource);
    }

    onDestroy() {
        super.onDestroy();
        if (Ply_SoundManager.Ins === this) {
            Ply_SoundManager.Ins = null;
        }
    }
}
