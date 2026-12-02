// Sinh file .anim (Cocos Creator 3.8) với VectorTrack scale/position, nội suy tuyến tính.
// Dùng:  node mkanim.js <spec.json>
// spec.json:
// {
//   "out": "F:/.../assets/1.Animations/<Ver>/IntroMap3.anim",
//   "name": "IntroMap3", "duration": 1.0, "wrapMode": 1,          // 1 = Normal, 2 = Loop
//   "tracks": [
//     { "node": "rapunzelSpine", "prop": "scale",    "keys": [[0,[0.38,0.38,1]],[1,[0.95,0.95,1]]] },
//     { "node": "rapunzelSpine", "prop": "position", "keys": [[0,[0,-695,0]],[1,[0,-3330,0]]] }
//   ]
// }
// "node" bỏ trống = animate chính node có Animation (vd clip Awake pop-in: scale 0 -> 1.2 -> 0.92 -> 1 trong 0.4s).
// Sau khi ghi: Editor.Message.request('asset-db','refresh-asset','db://assets/1.Animations/<Ver>') để import.
const fs = require('fs');
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

function key(v) {
  return { "__type__": "cc.RealKeyframeValue", "interpolationMode": 0, "tangentWeightMode": 0, "value": v,
    "rightTangent": 0, "rightTangentWeight": 1, "leftTangent": 0, "leftTangentWeight": 1, "easingMethod": 0, "__editorExtras__": null };
}

const a = [{ "__type__": "cc.AnimationClip", "_name": spec.name, "_objFlags": 0, "__editorExtras__": { "embeddedPlayerGroups": [] },
  "_native": "", "sample": 60, "speed": 1, "wrapMode": spec.wrapMode ?? 1, "enableTrsBlending": false,
  "_duration": spec.duration, "_hash": 0, "_tracks": [], "_exoticAnimation": null, "_events": [], "_embeddedPlayers": [] }];

for (const t of spec.tracks) {
  const ti = a.length;
  const tr = { "__type__": "cc.animation.VectorTrack", "_binding": { "__type__": "cc.animation.TrackBinding", "path": null, "proxy": null }, "_channels": [], "_nComponents": 3 };
  a.push(tr); a[0]._tracks.push({ "__id__": ti });
  const pi = a.length, paths = [];
  a.push({ "__type__": "cc.animation.TrackPath", "_paths": paths });
  tr._binding.path = { "__id__": pi };
  if (t.node) { const hi = a.length; a.push({ "__type__": "cc.animation.HierarchyPath", "path": t.node }); paths.push({ "__id__": hi }); }
  paths.push(t.prop);
  for (let c = 0; c < 4; c++) {
    const ci = a.length;
    a.push({ "__type__": "cc.animation.Channel", "_curve": { "__id__": ci + 1 } });
    a.push(c < 3
      ? { "__type__": "cc.RealCurve", "_times": t.keys.map(k => k[0]), "_values": t.keys.map(k => key(k[1][c])), "preExtrapolation": 1, "postExtrapolation": 1 }
      : { "__type__": "cc.RealCurve", "_times": [], "_values": [], "preExtrapolation": 1, "postExtrapolation": 1 });
    tr._channels.push({ "__id__": ci });
  }
}
fs.writeFileSync(spec.out, JSON.stringify(a, null, 2));
console.log('wrote', spec.out);
