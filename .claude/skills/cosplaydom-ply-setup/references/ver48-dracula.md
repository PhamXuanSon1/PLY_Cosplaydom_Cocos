# Mẫu ver48 Dracula (đã duyệt, 31/12/2026) – 3 màn: cởi đồ → rửa mặt + làm tóc → cạo râu / store

Đây là bản user đã duyệt sau nhiều vòng sửa. Ver mới cùng kiểu (cởi đồ, rửa mặt, vòi sen, máy rửa mặt, khăn, tông đơ, hộp tóc giả, kem tóc, lược, cạo râu)
thì **chép cấu hình ở đây**, chỉ đổi slot / ảnh / toạ độ theo spine mới. Phần dưới "Công thức scene" sinh tự động bằng
`scripts/scene-recipe.js` từ `PlayScene_3Man.scene` nhánh `Cosplaydom_ver48_Dracula`; muốn xem bản đầy đủ mới nhất:
`git show Cosplaydom_ver48_Dracula:assets/6.Scenes/PlayScene_3Man.scene > <scratch>/v48.scene && node .claude/skills/cosplaydom-ply-setup/scripts/scene-recipe.js <scratch>/v48.scene`.

## Nguồn ảnh (`assets/3.Sprites/Dracula/`, ripper `Level39.unity`)

| File ver | Lấy từ | Ghi chú |
|---|---|---|
| `old_glass/vest/sweater/shirt/trouser/shoe_L/shoe_R` | render mesh spine (`work/render.py`, 0,408 px/đv) | ripper không có ảnh full (`RemoveCloth/P1_*` m_Sprite 0, atlas 3/7 trang); vest tự dựng thêm mặt lưng |
| `tool_cape` / `drag_cape` | `Desk/Slot_0/Group1/SalonCape` `salon_cape_01` / `salon_cape_02` | Visual / Open |
| `tool_towel` / `drag_towel` | `TowelFace` `FaceTowel-1` / `FaceTowel-2` | Visual / Open |
| `tool_clipper` | `TongDer/Tex` `clipper` | |
| `tool_wax` / `drag_wax` | `HairWaxBox` `wax_hair_01` / `HairWax` `wax_hair_05` | hũ trên bàn / cục kem lúc cầm |
| `tool_comb` | `Comb` `Comb_4` | |
| `wigbox_bottom/front/lid`, `tool_wig` | `Wigbox` `box_01_7`, `Boxfront` `box_02_7`, `BoxLid` `box_03_7`, `Wig` `wig_01` | Item_WigBox theo mẫu ver47 |
| `tool_brush`, `tool_bowl`, `tool_eyepad`, `tool_mask`, `tool_razor` | `Slot_0/Group2/BeardCreamApply`, `BeardCream`, `BoxHightLight`, `BoxFacemask`… | màn 3, chỉ bày bàn |
| `fx_bubble_1/3` | `bubble-1`, `bubble-3` (ảnh hạt của `VFX_Face/SoapBubbleZone*`) | bọt mặt |
| `bg_bath`, `bg_final`, `photo_dracula` | nền `Scene_1/BG/BG_MakeUp`, `spine/Bg_final_phase.png`, chụp spine dáng kết | cạnh dài 696 |
| Âm `dracula_happy/angry.mp3` | `male_grow_correct_3` / `male_grow_wrong_4` (guid trong Level39) | `Ply_SoundManager.fxAudio.happy / wrong` |

## Những chỗ user đã bắt sửa (kết quả cuối, đừng làm lại kiểu cũ)

- Màn 2 **đủ 11 bước như video / ripper `Dracular_Phase1`** (khăn choàng → vòi sen ướt → sữa rửa mặt 2 chấm → máy rửa mặt ra bọt → vòi sen xả → khăn lau → tông đơ → mở nắp hộp → tóc giả → kem tóc 4 chấm → lược). Plan định bỏ vòi sen, user bắt thêm lại.
- Vòi sen 2 lần, khăn lau, lược: **mờ alpha cả slot** (`continuous`), không Spine Reveal. Máy rửa mặt (bọt hiện dần, kem mất dần) và tông đơ (tóc bạc mất dần, đầu trọc hiện dần): Spine Reveal.
- Ảnh lúc cầm khác ảnh trên bàn (khăn choàng, khăn lau). Kem tóc: cầm là cục kem (`drag_wax`) phóng to 1,4.
- Hộp tóc giả theo mẫu ver47: nắp là bước riêng (DragAwayToFade, BoxOpen fx 20), tóc giả Snap + `scaleOnDrag 1.8`, xong bật `Fx_Star`.
- Bọt mặt: 9 zone `ParticleSystem2D` chép từ `SoapBubbleZone` gốc, rơi thẳng xuống chậm, không xoay; chà tới đâu bật zone đó; xả nước thì tắt dần.
- Tiếng vui / giận đổi sang tiếng của level gốc.

# Công thức scene `PlayScene_3Man.scene`

hasMapIntro=true · testStartMap=2 · storeFromMap=0 · introObjects=[Intro,TextBottom] · slideNodes=[Dracula,BG_Makeup,BG_Dress,Table] · fadeNodes=[Item Map 2,Item Map 3,Shower Map 2]
makeupIDs=[water,rinse,hair_water,hair_rinse,cleanser,wash_machine,towel,foundation,sponge,concealer,contour,blend,blush,eyeshadow,mascara,brow,lipstick,shampoo,scalp,hair_towel,dryer,comb,cut,dye,curl,craft_draw,craft_cut,craft_sew,eyeliner,clipper,wax,beard_cream] · heartMode=1 · totalItemsRequired=[StorePopupTrigger=11,ProgressTrackingManager=18]
Nhóm tim: Coi do[Old_Glass,Old_Vest,Old_Sweater,Old_Shirt,Old_Trouser,Old_Shoe_L,Old_Shoe_R] Rua mat[Cape,Shower_Wet,Cleanser,Device,Shower_Rinse,Towel] Lam toc[Clipper,WigBox_Lid,Wig,Wax,Comb]
Tiếng vui/giận: happy=dracula_happy.mp3 wrong=dracula_angry.mp3

## Map 1: Màn 1: cởi đồ
objects=[Dracula,BG_Dress,ItemMap1,LogoLeft,Install]
- pose DraculaSpine pos(0,-777) scale 0.34
- pose View pos(0,212) scale 0.866
- On Map Start: DraculaSpine.Character.turnOffSlotAttachments("salon_cape;makeup_water;makeup_cleasner_blend;cleasner_apply_1;cleasner_apply_2;hair_02;hair_03;wig_03;cos_wig_04;wax_hair_02;wax_hair_03;wax_hair_04;wax_hair_05;beard_cream1;beard_cream2") ; DraculaSpine.Character.turnOnSlotAttachments("hair1, set base/hair1; makeup_dirty, makeup/dirty; hair_beard_Up, head/hair_beard_Up; hair_beard_down, head/hair_beard_down")
- Hint: delay=0.5 · order=[Old_Glass,Old_Vest,Old_Sweater,Old_Shirt,Old_Trouser,Old_Shoe_L,Old_Shoe_R]
- completeDelay 0.3 · OnMapCompleted: GameManager.GameManager.TurnOnNextMap

### Món (7)
1. **Old_Glass** — DragAwayToFade · `Dracula/DraculaSpine/ItemMap1/Old_Glass` pos(6.3,4007.7,0) scale 1.00
   - collider=[600×484@(0,94.3)] · fadeOnRelease · followSpeed=30
   - children=[Visual°]
   - OnGrabEvent: Visual.ActiveColliderVsNode.activeObj ; DraculaSpine.Character.turnOffSlotAttachments("base_glass")
   - OnCancelEvent: Visual.ActiveColliderVsNode.deactiveObj ; DraculaSpine.Character.turnOnSlotAttachments("base_glass, base/base_glass")
   - ảnh: Visual=old_glass.png
2. **Old_Vest** — DragAwayToFade · `Dracula/DraculaSpine/ItemMap1/Old_Vest` pos(39.5,3016.8,0) scale 1.00
   - collider=[1721×1676@(0,0)] · fadeOnRelease · followSpeed=30
   - children=[Visual°]
   - OnGrabEvent: Visual.ActiveColliderVsNode.activeObj ; DraculaSpine.Character.turnOffSlotAttachments("base_comp_L;base_comp_R;base_comp_arm_L;base_comp_arm_R")
   - OnCancelEvent: Visual.ActiveColliderVsNode.deactiveObj ; DraculaSpine.Character.turnOnSlotAttachments("base_comp_L, set base/base_comp_L; base_comp_R, set base/base_comp_L; base_comp_arm_L, set base/base_comp_arm_L; base_comp_arm_R, set base/base_comp_arm_L")
   - ảnh: Visual=old_vest.png
3. **Old_Sweater** — DragAwayToFade · `Dracula/DraculaSpine/ItemMap1/Old_Sweater` pos(40.1,3061.9,0) scale 1.00
   - unlock=[Old_Vest] · collider=[1640×1422@(0,0)] · fadeOnRelease · followSpeed=30
   - children=[Visual°]
   - OnGrabEvent: Visual.ActiveColliderVsNode.activeObj ; DraculaSpine.Character.turnOffSlotAttachments("base_lend;base_lend_shirt_L;base_lend_shirt_R")
   - OnCancelEvent: Visual.ActiveColliderVsNode.deactiveObj ; DraculaSpine.Character.turnOnSlotAttachments("base_lend, set base/base_lend; base_lend_shirt_L, set base/base_lend_shirt_L; base_lend_shirt_R, set base/base_lend_shirt_L")
   - ảnh: Visual=old_sweater.png
4. **Old_Shirt** — DragAwayToFade · `Dracula/DraculaSpine/ItemMap1/Old_Shirt` pos(41.7,3093.9,0) scale 1.00
   - unlock=[Old_Sweater] · collider=[1572×1442@(0,0)] · fadeOnRelease · followSpeed=30
   - children=[Visual°]
   - OnGrabEvent: Visual.ActiveColliderVsNode.activeObj ; DraculaSpine.Character.turnOffSlotAttachments("base_shirt;base_shirt_arm_L;base_shirt_arm_R;base_shirt_upper_L;base_shirt_upper_R")
   - OnCancelEvent: Visual.ActiveColliderVsNode.deactiveObj ; DraculaSpine.Character.turnOnSlotAttachments("base_shirt, set base/base_shirt; base_shirt_arm_L, set base/base_shirt_arm_L; base_shirt_arm_R, set base/base_shirt_arm_L; base_shirt_upper_L, set base/shirt_upper_L_base; base_shirt_upper_R, set base/shirt_upper_L_base")
   - ảnh: Visual=old_shirt.png
5. **Old_Trouser** — DragAwayToFade · `Dracula/DraculaSpine/ItemMap1/Old_Trouser` pos(4,1452.5,0) scale 1.00
   - unlock=[Old_Shirt] · collider=[993×1690@(0,-127.5)] · fadeOnRelease · followSpeed=30
   - children=[Visual°]
   - OnGrabEvent: Visual.ActiveColliderVsNode.activeObj ; DraculaSpine.Character.turnOffSlotAttachments("base_trouser")
   - OnCancelEvent: Visual.ActiveColliderVsNode.deactiveObj ; DraculaSpine.Character.turnOnSlotAttachments("base_trouser, set base/base_trouser")
   - ảnh: Visual=old_trouser.png
6. **Old_Shoe_L** — DragAwayToFade · `Dracula/DraculaSpine/ItemMap1/Old_Shoe_L` pos(-186.9,230,0) scale 1.00
   - unlock=[Old_Trouser] · collider=[480×555@(0,0)] · fadeOnRelease · followSpeed=30
   - children=[Visual°]
   - OnGrabEvent: Visual.ActiveColliderVsNode.activeObj ; DraculaSpine.Character.turnOffSlotAttachments("base_Shoe_L")
   - OnCancelEvent: Visual.ActiveColliderVsNode.deactiveObj ; DraculaSpine.Character.turnOnSlotAttachments("base_Shoe_L, set base/base_Shoe_L")
   - ảnh: Visual=old_shoe_L.png
7. **Old_Shoe_R** — DragAwayToFade · `Dracula/DraculaSpine/ItemMap1/Old_Shoe_R` pos(175.8,228.7,0) scale 1.00
   - unlock=[Old_Trouser] · collider=[480×555@(0,0)] · fadeOnRelease · followSpeed=30
   - children=[Visual°]
   - OnGrabEvent: Visual.ActiveColliderVsNode.activeObj ; DraculaSpine.Character.turnOffSlotAttachments("base_Shoe_R")
   - OnCancelEvent: Visual.ActiveColliderVsNode.deactiveObj ; DraculaSpine.Character.turnOnSlotAttachments("base_Shoe_R, set base/base_Shoe_L")
   - ảnh: Visual=old_shoe_R.png

### Target (0)

## Map 2: Màn 2: rửa mặt + làm tóc
objects=[Dracula,Table,BG_Makeup,Item Map 2,Map2Targets,LogoLeft,Install,Shower Map 2]
- pose DraculaSpine pos(0,-3336) scale 0.85
- On Map Start: DraculaSpine.Character.turnOffSlotAttachments("base_glass;base_comp_L;base_comp_R;base_comp_arm_L;base_comp_arm_R;base_lend;base_lend_shirt_L;base_lend_shirt_R;base_shirt;base_shirt_arm_L;base_shirt_arm_R;base_shirt_upper_L;base_shirt_upper_R;base_trouser;base_Shoe_L;base_Shoe_R") ; DraculaSpine.Character.turnOnSlotAttachments("hair1, set base/hair1; makeup_dirty, makeup/dirty; hair_beard_Up, head/hair_beard_Up; hair_beard_down, head/hair_beard_down")
- Hint: delay=1 · order=[Cape,Shower_Wet,Cleanser,Device,Shower_Rinse,Towel,Clipper,WigBox_Lid,Wig,Wax,Comb]
- completeDelay 0 · OnMapCompleted: GameManager.GameManager.TurnOnNextMap

### Món (11)
1. **Cape** — Snap · `Scene/Table/Item Map 2/Cape` pos(-360,510,0) scale 1.00
   - collider=[200×201@(0,0)] · snap=Snap_Cape · hintTo=Snap_Cape · followSpeed=30
   - scaleOnDrag=1.4 · children=[Visual,Open°]
   - OnCompleteEvent: DraculaSpine.Character.turnOnSlotAttachments("salon_cape, cos/salon_cape")
   - ảnh: Visual=tool_cape.png, Open=drag_cape.png
2. **Shower_Wet** — DirectDraw · `ScaleGameplay/Scene/Shower Map 2/Shower_Wet` pos(250,660,0) scale 1.00
   - makeupID=water · unlock=[Cape] · collider=[200×403@(0,0),110×560@(0,480)] · tip=TipPoint · hintTo=Hint_Shower · followSpeed=0
   - children=[Pipe,Visual,TipPoint]
   - OnGrabEvent: WaterStreamPTC-001.cc.ParticleSystem2D.resetSystem ; WaterStreamPTC-001.cc.ParticleSystem2D.resetSystem ; DraculaSpine.Character.closeEyes
   - OnDropEvent: WaterStreamPTC-001.cc.ParticleSystem2D.stopSystem ; WaterStreamPTC-001.cc.ParticleSystem2D.stopSystem ; DraculaSpine.Character.openEyes
   - ảnh: Pipe=voi_sen_pipe.png, Visual=shower_head.png
3. **Cleanser** — DirectDraw · `Scene/Table/Item Map 2/Cleanser` pos(110,531,0) scale 1.00
   - makeupID=cleanser · unlock=[Shower_Wet] · collider=[150×242@(0,0)] · hitAtTip · tip=TipPoint · dragOffset=(0,40) · followSpeed=30
   - DragRotation=-135 · children=[Visual,TipPoint]
   - ảnh: Visual=tool_cleanser.png
4. **Device** — DirectDraw · `Scene/Table/Item Map 2/Device` pos(-300,268,0) scale 1.00
   - makeupID=wash_machine · unlock=[Cleanser] · collider=[275×150@(0,0)] · hitAtTip · tip=TipPoint · dragOffset=(60,40) · faceFx=Fx_Foam · followSpeed=30
   - DragRotation=110 · children=[Visual,TipPoint]
   - OnGrabEvent: DraculaSpine.Character.closeEyes
   - OnDropEvent: DraculaSpine.Character.openEyes
   - OnCompleteEvent: Act_HideWet.ActiveColliderVsNode.deactiveObj ; Act_SwapShower.ActiveColliderVsNode.activeObj
   - ảnh: Visual=tool_device.png
5. **Shower_Rinse** (tắt sẵn) — DirectDraw · `ScaleGameplay/Scene/Shower Map 2/Shower_Rinse` pos(250,660,0) scale 1.00
   - makeupID=rinse · unlock=[Device] · collider=[200×403@(0,0),110×560@(0,480)] · tip=TipPoint · hintTo=Hint_Shower · followSpeed=0
   - children=[Pipe,Visual,TipPoint]
   - OnGrabEvent: WaterStreamPTC-001.cc.ParticleSystem2D.resetSystem ; WaterStreamPTC-001.cc.ParticleSystem2D.resetSystem ; DraculaSpine.Character.closeEyes
   - OnDropEvent: WaterStreamPTC-001.cc.ParticleSystem2D.stopSystem ; WaterStreamPTC-001.cc.ParticleSystem2D.stopSystem ; DraculaSpine.Character.openEyes
   - ảnh: Pipe=voi_sen_pipe.png, Visual=shower_head.png
6. **Towel** — DirectDraw · `Scene/Table/Item Map 2/Towel` pos(-120,487,0) scale 1.00
   - makeupID=towel · unlock=[Shower_Rinse] · collider=[250×160@(0,0)] · hitAtTip · tip=TipPoint · dragOffset=(-40,40) · followSpeed=30
   - DragRotation=-15 · children=[Visual,TipPoint,Open°]
   - ảnh: Visual=tool_towel.png, Open=drag_towel.png
7. **Clipper** — DirectDraw · `Scene/Table/Item Map 2/Clipper` pos(350,456,0) scale 1.00
   - makeupID=clipper · unlock=[Towel] · collider=[283×150@(0,0)] · hitAtTip · tip=TipPoint · dragOffset=(-60,40) · faceFx=Fx_HairBits · followSpeed=30
   - DragRotation=-55 · children=[Visual,TipPoint]
   - OnGrabEvent: DraculaSpine.Character.closeEyes
   - OnDropEvent: DraculaSpine.Character.openEyes
   - OnCompleteEvent: Clipper.ActiveColliderVsNode.activeObj
   - ảnh: Visual=tool_clipper.png
8. **WigBox_Lid** — DragAwayToFade · `Table/Item Map 2/Item_WigBox/WigBox_Lid` pos(0,28,0) scale 1.00
   - unlock=[Clipper] · collider=[260×160@(0,0)] · fadeOnRelease · dragOffset=(0,20) · completeFx=20 · followSpeed=30
   - children=[Visual]
   - ảnh: Visual=wigbox_lid.png
9. **Wig** — Snap · `Table/Item Map 2/Item_WigBox/Wig` pos(0,12,0) scale 1.00
   - unlock=[WigBox_Lid] · collider=[260×180@(0,0)] · snap=Snap_Wig · hintTo=Snap_Wig · followSpeed=30
   - scaleOnDrag=1.8 · children=[Visual]
   - OnCompleteEvent: DraculaSpine.Character.turnOffSlotAttachments("hair_03") ; DraculaSpine.Character.turnOnSlotAttachments("wig_03, cos/wig_03") ; Fx_Star.ActiveColliderVsNode.activeObj
   - ảnh: Visual=tool_wig.png
10. **Wax** — DirectDraw · `Table/Item Map 2/Item_WaxBox/Wax` pos(0,50,0) scale 1.00
   - makeupID=wax · unlock=[Wig] · collider=[160×180@(0,-50)] · hitAtTip · tip=TipPoint · dragOffset=(0,40) · followSpeed=30
   - DragRotation=-15 · scaleOnDrag=1.4 · children=[Visual,TipPoint]
   - ảnh: Visual=drag_wax.png
11. **Comb** — DirectDraw · `Scene/Table/Item Map 2/Comb` pos(300,265,0) scale 1.00
   - makeupID=comb · unlock=[Wax] · collider=[283×150@(0,0)] · hitAtTip · tip=TipPoint · dragOffset=(60,40) · followSpeed=30
   - DragRotation=125 · children=[Visual,TipPoint]
   - OnGrabEvent: DraculaSpine.Character.closeEyes
   - OnDropEvent: DraculaSpine.Character.openEyes
   - ảnh: Visual=tool_comb.png

### Target (12)
- **T_Water** `Dracula/DraculaSpine/Map2Targets/T_Water` pos(0,3990,0) · makeupID=water · collider=[620×700] · continuous 2s · on=[makeup_water:makeup/water]
- **T_Cleanser_L** `Dracula/DraculaSpine/Map2Targets/T_Cleanser_L` pos(-149,3915,0) · makeupID=cleanser · collider=[238×192] · drawTimes=1 · on=[cleasner_apply_1:makeup/cleasner_apply]
- **T_Cleanser_R** `Dracula/DraculaSpine/Map2Targets/T_Cleanser_R` pos(152,3913.5,0) · makeupID=cleanser · collider=[236×191] · drawTimes=1 · on=[cleasner_apply_2:makeup/cleasner_apply]
- **T_Device** `Dracula/DraculaSpine/Map2Targets/T_Device` pos(2.5,3975,0) · makeupID=wash_machine · collider=[545×630] · drawTimes=1 · on=[makeup_cleasner_blend:makeup/soap] · off=[cleasner_apply_1,cleasner_apply_2] · SpineReveal
  - OnAppliedEvent: Foam_Face.FoamLayer.fill
- **T_Rinse** `Dracula/DraculaSpine/Map2Targets/T_Rinse` pos(0,3990,0) · makeupID=rinse · collider=[620×700] · continuous 2s · off=[makeup_cleasner_blend]
- **T_Towel** `Dracula/DraculaSpine/Map2Targets/T_Towel` pos(2.5,3975,0) · makeupID=towel · collider=[545×630] · continuous 1.5s · off=[makeup_water,makeup_dirty]
- **T_Shave** `Dracula/DraculaSpine/Map2Targets/T_Shave` pos(15,4240,0) · makeupID=clipper · collider=[690×480] · drawTimes=1 · on=[hair_03:set base/hair_03] · off=[hair1] · SpineReveal
- **T_Wax_1** `Dracula/DraculaSpine/Map2Targets/T_Wax_1` pos(159,4336,0) · makeupID=wax · collider=[186×164] · continuous 0.5s · on=[wax_hair_02:makeup/wax_hair_02]
- **T_Wax_2** `Dracula/DraculaSpine/Map2Targets/T_Wax_2` pos(-87,4325.5,0) · makeupID=wax · collider=[206×163] · continuous 0.5s · on=[wax_hair_03:makeup/wax_hair_03]
- **T_Wax_3** `Dracula/DraculaSpine/Map2Targets/T_Wax_3` pos(113,4397.5,0) · makeupID=wax · collider=[178×160] · continuous 0.5s · on=[wax_hair_04:makeup/wax_hair_04]
- **T_Wax_4** `Dracula/DraculaSpine/Map2Targets/T_Wax_4` pos(-85,4398,0) · makeupID=wax · collider=[160×160] · continuous 0.5s · on=[wax_hair_05:makeup/wax_hair_05]
- **T_Comb** `Dracula/DraculaSpine/Map2Targets/T_Comb` pos(5,4210,0) · makeupID=comb · collider=[690×460] · continuous 1.5s · on=[cos_wig_04:cos/wig_04] · off=[wig_03,wax_hair_02,wax_hair_03,wax_hair_04,wax_hair_05]

## Map 3: Màn 3: cạo râu, chạm là ra store
objects=[Dracula,Table,BG_Makeup,Item Map 3,Map3Targets,LogoLeft,Install] · openStore
- pose DraculaSpine pos(0,-3336) scale 0.85
- On Map Start: DraculaSpine.Character.turnOffSlotAttachments("makeup_dirty;makeup_cleasner_blend;cleasner_apply_1;cleasner_apply_2;hair1;hair_03;wig_03;wax_hair_02;wax_hair_03;wax_hair_04;wax_hair_05") ; DraculaSpine.Character.turnOnSlotAttachments("salon_cape, cos/salon_cape; cos_wig_04, cos/wig_04; hair_beard_Up, head/hair_beard_Up; hair_beard_down, head/hair_beard_down")
- Hint: delay=1 · order=[Brush]
- completeDelay 0.5 · OnMapCompleted: GameManager.GameManager.TurnOnNextMap

### Món (1)
1. **Brush** — DirectDraw · `Scene/Table/Item Map 3/Brush` pos(-110,442,0) scale 1.00
   - makeupID=beard_cream · collider=[230×150@(0,0)] · hitAtTip · tip=TipPoint · dragOffset=(60,40) · followSpeed=30
   - DragRotation=-15 · children=[Visual,TipPoint]
   - ảnh: Visual=tool_brush.png

### Target (1)
- **T_Beard** `Dracula/DraculaSpine/Map3Targets/T_Beard` pos(0,3730,0) · makeupID=beard_cream · collider=[600×450] · continuous 1.5s · on=[beard_cream1:makeup/beard_cream1,beard_cream2:makeup/beard_cream2]

## FX
- `ScaleGameplay/Scene/Dracula/DraculaSpine` [SpineMaskReveal]
- `Dracula/DraculaSpine/Map2Targets/Fx_HairBits` (tắt) [cc.ParticleSystem2D,FollowNode] · follow=TipPoint · tex=fx_hair.png · total=26 · rate=70 · life=1.1±0.3 · angle=270±50 · speed=120±30 · gravity=(0,-500) · size=40±14→34 · spin=0±180→0±360 · posVar=(70,14) · posType=1
- `Shower Map 2/Shower_Wet/TipPoint/WaterStreamPTC-001` [cc.ParticleSystem2D] · tex=water_drop_long.png · total=999999 · rate=400 · life=1±0 · angle=-82.2±30.1 · speed=388.3±0 · gravity=(12.9,-1168) · size=20±0→15 · spin=0±0→0±0 · posVar=(181.6,31.8) · posType=0
- `Shower_Wet/TipPoint/WaterStreamPTC-001/WaterStreamPTC-001` [cc.ParticleSystem2D] · tex=Smoke.png · total=999999 · rate=18 · life=3.6±0.6 · angle=-71.3±56.7 · speed=60±20 · gravity=(-3,-45) · size=150±200→150 · spin=0±0→0±0 · posVar=(100.1,31.8) · posType=0
- `Shower Map 2/Shower_Rinse/TipPoint/WaterStreamPTC-001` [cc.ParticleSystem2D] · tex=water_drop_long.png · total=999999 · rate=400 · life=1±0 · angle=-82.2±30.1 · speed=388.3±0 · gravity=(12.9,-1168) · size=20±0→15 · spin=0±0→0±0 · posVar=(181.6,31.8) · posType=0
- `Shower_Rinse/TipPoint/WaterStreamPTC-001/WaterStreamPTC-001` [cc.ParticleSystem2D] · tex=Smoke.png · total=999999 · rate=18 · life=3.6±0.6 · angle=-71.3±56.7 · speed=60±20 · gravity=(-3,-45) · size=150±200→150 · spin=0±0→0±0 · posVar=(100.1,31.8) · posType=0
- `Dracula/DraculaSpine/Map2Targets/Fx_Foam` (tắt) [FollowNode,FoamStamp] · follow=TipPoint
- `Dracula/DraculaSpine/Map2Targets/Foam_Face` [FoamLayer] · rinse=T_Rinse r=120 rate=8
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_0` [cc.ParticleSystem2D] · tex=fx_bubble_1.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_1` [cc.ParticleSystem2D] · tex=fx_bubble_3.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_2` [cc.ParticleSystem2D] · tex=fx_bubble_1.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_3` [cc.ParticleSystem2D] · tex=fx_bubble_3.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_4` [cc.ParticleSystem2D] · tex=fx_bubble_1.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_5` [cc.ParticleSystem2D] · tex=fx_bubble_3.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_6` [cc.ParticleSystem2D] · tex=fx_bubble_1.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_7` [cc.ParticleSystem2D] · tex=fx_bubble_3.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Foam_Face/SoapBubbleZone_8` [cc.ParticleSystem2D] · tex=fx_bubble_1.png · total=20 · rate=0 · life=2.5±0.5 · angle=-90±0 · speed=12±4 · gravity=(0,-6) · size=157±31→120 · spin=0±0→0±0 · posVar=(85,85) · posType=1
- `DraculaSpine/Map2Targets/Fx_Star/Particle2D-001` [cc.ParticleSystem2D] · tex=fx_star_yellow.png · total=10 · rate=30 · life=0.7±0 · angle=360±360 · speed=200±0 · gravity=(0,0) · size=80±0→50 · spin=0±20→0±20 · posVar=(10,10) · posType=0
