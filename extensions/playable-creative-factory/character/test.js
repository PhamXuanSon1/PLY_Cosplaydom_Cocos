'use strict';
/** node character/test.js - không cần Cocos, không cần file ripper, không gọi AI. */
const assert = require('assert');
const scan = require('./scan');
const prompt = require('./prompt');

assert.strictEqual(scan.normalize('110. Porcelain Queen'), 'porcelainqueen');
assert.strictEqual(scan.normalize('Thần đèn'), 'thanden');
assert.ok(scan.score('Yzma', 'yzma') === 100);
assert.ok(scan.score('Freya', 'freyja') > 0, 'lệch 1 chữ vẫn khớp');
assert.ok(scan.score('Poppy', 'mascotpoppyplaytime') > 0);
assert.strictEqual(scan.score('Elsa', 'yzma'), 0);
assert.strictEqual(scan.score('', 'yzma'), 0);

const versions = [
    { branch: 'Cosplaydom_ver46_yzma', name: 'yzma', number: 46, key: 'yzma' },
    { branch: 'Cosplaydom_ver36_Freyja', name: 'Freyja', number: 36, key: 'freyja' },
];
assert.deepStrictEqual(scan.versionFor('Yzma', versions), { number: 46, branch: 'Cosplaydom_ver46_yzma', exists: true, from: '' });
assert.strictEqual(scan.versionFor('Freya', versions).number, 36);
assert.deepStrictEqual(scan.versionFor('Thần Tài', versions), { number: 47, branch: 'Cosplaydom_ver47_than_tai', exists: false, from: 'Cosplaydom_ver46_yzma' });
assert.strictEqual(scan.versionFor('Yzma', versions, 50).branch, 'Cosplaydom_ver50_yzma', 'số tự nhập được ưu tiên');

const form = {
    name: 'Yzma', number: 46, branch: 'Cosplaydom_ver46_yzma', branchExists: true, branchFrom: '',
    briefImage: '', brief: '', video: 'a.mp4\nb.mp4', ripperRoot: 'R', asset: null, archive: '',
    level: { scene: 'L/Level1.unity', scripts: ['S/A/One.cs', 'S/A/B/Two.cs'] },
    scene: 'PlayScene_3Man', reference: '', store: '', maps: ['Áo\nQuần', '', ''], diff: '', fixes: '1. Lỗi A\n- Lỗi B',
    hasIntro: true, noIntro: false, firstClick: true,
};
const plan = prompt.buildPlan(form);
assert.ok(plan.startsWith('/cosplaydom-ply-setup Làm ver46 Yzma.'));
assert.ok(plan.includes('S/A/ (One.cs, B/Two.cs)'));
assert.ok(plan.includes('ưu tiên: video > ripper'), 'chỉ xếp hạng nguồn đang có');
assert.ok(plan.includes('- Màn 1:\n  - Áo\n  - Quần\n- Màn 2: theo brief'));
assert.ok(plan.includes('docs/PLAN_ver46_yzma.md'));
assert.ok(!plan.includes('undefined'));
assert.ok(prompt.buildBuild(form).includes('1stClickMap2 (HasIntro)'));
assert.ok(prompt.buildFix(form).includes('1. Lỗi A\n2. Lỗi B'));

const project = { spine: '4.2', dirtyScenes: [], currentBranch: 'Cosplaydom_ver46_yzma' };
const asset = { exists: true, spines: [{ file: 'a.json', version: '3.8.99' }] };
assert.ok(prompt.warnings({ ...form, asset }, project).some((w) => w.includes('Spine 4.2')));
assert.ok(prompt.warnings({ ...form, archive: 'x.rar' }, project).some((w) => w.includes('x.rar chưa giải nén')));

const tube = prompt.buildPlan({ ...form, video: 'https://youtu.be/abc?si=x (0:30 - 3:10)' });
assert.ok(tube.includes('- Video: https://youtu.be/abc?si=x (0:30 - 3:10)\n  - Link YouTube:'));
assert.ok(!plan.includes('Link YouTube'), 'file trên máy không cần hướng dẫn YouTube');

console.log('OK');

// Ảnh brief
const brief = require('./brief');
const { cuts } = require('../panel/character/image');
const answer = {
    readable: true, summary: 's', character: 'Yzma', store: '', intro: 'none', reference: 'ver4 sailor', notes: ['Nền tím'], questions: ['Tóc nào?'],
    maps: [{ steps: [{ text: 'Cởi  áo\n', fromImage: true }, { text: 'Cởi giày', fromImage: false }] }, { steps: [] }],
};
const fields = brief.toFormFields(answer);
assert.deepStrictEqual(fields.maps, ['Cởi áo\nCởi giày (đề xuất)'], 'bỏ màn rỗng, đánh dấu bước tự đề xuất');
assert.deepStrictEqual([fields.intro, fields.reference], ['none', 'ver4 sailor']);
assert.strictEqual(fields.diff, 'Nền tím\nChưa rõ: Tóc nào?');
assert.throws(() => brief.toFormFields({ ...answer, readable: false }), /Không đọc được/);
assert.ok(brief.friendlyError('Failed to authenticate: OAuth session expired').includes('claude auth login'));
const withImage = prompt.buildPlan({ ...form, briefImage: 'C:/b.png' });
assert.ok(withImage.includes('- Brief: C:/b.png') && withImage.includes('Tóm từ ảnh brief') && withImage.includes('brief > video > ripper'));
assert.ok(!prompt.buildBrief({ ...form, briefImage: 'C:/b.png' }).includes('C:/'), 'brief chữ không lộ đường dẫn máy');
for (const size of [1501, 2400, 5000]) {
    const c = cuts(size, 1500);
    assert.strictEqual(c[c.length - 1] + 1500, size, 'phủ tới mép cuối');
    for (let i = 1; i < c.length; i++) assert.ok(c[i] - c[i - 1] <= 1500 - 120, 'mép chồng nhau');
}
console.log('OK ảnh brief');

// Chạy AI từ tool
const auto = { ...form, auto: true, prepared: { videos: [{ source: 'https://youtu.be/abcdef', dir: '.pcf/x' }], spineNames: '.pcf/n.txt' }, asset: { exists: true, path: 'A', spines: [], projects: [], images: [] } };
const autoPlan = prompt.buildPlan(auto);
assert.ok(autoPlan.includes('Đã tách thành hình ở .pcf/x/') && autoPlan.includes('.pcf/n.txt') && autoPlan.includes('## Cần bạn trả lời'));
assert.ok(!autoPlan.includes('trình duyệt trong app') && !autoPlan.includes('thì hỏi mình'));
assert.ok(prompt.buildBuild(auto, 'Bỏ mi giả').includes('GHI CHÚ KHI DUYỆT (ưu tiên hơn plan)\nBỏ mi giả'));
assert.ok(prompt.buildBuild(auto).includes('playtest.js') && !prompt.buildBuild(form).includes('playtest.js'));
assert.ok(prompt.buildFix(auto).includes('autotest.js') && !prompt.buildFix(form).includes('autotest.js'));

const video = require('./video');
assert.deepStrictEqual(video.parseYoutube('https://youtu.be/e3kpRpLuQ2Y?si=x (0:30 - 3:10)'), { id: 'e3kpRpLuQ2Y', url: 'https://www.youtube.com/watch?v=e3kpRpLuQ2Y', from: 30, to: 190 });
assert.strictEqual(video.parseYoutube('https://www.youtube.com/watch?v=4ttbcQL31Gk&pp=y').id, '4ttbcQL31Gk');
assert.strictEqual(video.parseYoutube('https://www.youtube.com/shorts/abcdefghijk').id, 'abcdefghijk');
assert.strictEqual(video.parseYoutube('D:/a.mp4'), null);
assert.strictEqual(video.timeline(0, 171.2).times.length, 172);
assert.ok(video.timeline(0, 3600).times.length <= 240);
const bmp = Buffer.alloc(10 * 6 * 4); for (let y = 0; y < 6; y++) for (let x = 3; x < 7; x++) bmp.fill(200, (y * 10 + x) * 4, (y * 10 + x) * 4 + 3);
assert.deepStrictEqual(video.contentBox(bmp, 10, 6), { x: 3, y: 0, width: 4, height: 6 });

const { validate } = require('./job');
assert.strictEqual(validate({ action: 'plan', form }), '');
assert.ok(validate({ action: 'plan', form: { ...form, branch: '../x' } }).includes('nhánh'));
assert.ok(validate({ action: 'revise', form, note: ' ' }));
console.log('OK chạy AI');
