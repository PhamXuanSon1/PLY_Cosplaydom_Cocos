'use strict';
/** Ghép prompt từ form. Không đọc ổ đĩa, để test được riêng. */

const lines = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

function fileList(label, text) {
    const items = lines(text);
    if (!items.length) return [];
    if (items.length === 1) return [`- ${label}: ${items[0]}`];
    return [`- ${label}:`, ...items.map((i) => `  - ${i}`)];
}

const YOUTUBE_RE = /https?:\/\/(?:[\w-]+\.)?(?:youtube\.com|youtu\.be)\/\S+/i;

/** Khi tool chạy AI: video đã được tách thành hình, AI chỉ việc đọc. */
function preparedVideoLines(videos) {
    return videos.flatMap((v) => [
        `- Video: ${v.source}`,
        `  - Đã tách thành hình ở ${v.dir}/: đọc index.md, xem hết sheets/ trước để nắm các màn, rồi mở frames/ ở đoạn có thao tác. Không cần mở link hay tách lại.`,
    ]);
}

function videoLines(text) {
    const out = fileList('Video', text);
    if (YOUTUBE_RE.test(text)) {
        out.push('  - Link YouTube: mở bằng trình duyệt trong app. Có quảng cáo (.ad-showing) thì chờ hết rồi mới tua. Tạm dừng, tua bằng video.currentTime, chờ hình hiện rồi chụp màn hình. Lượt đầu 5–10 giây một hình để nắm các màn, sau đó 1 giây một hình ở đoạn thao tác. Có ghi mốc thời gian thì chỉ xem đoạn đó. Không xem được thì báo mình gửi file .mp4, đừng đoán.');
    }
    return out;
}

function assetLines(asset) {
    if (!asset || !asset.exists) return [];
    const out = [`- Asset: ${asset.path}`];
    for (const s of asset.spines) out.push(`  - Spine xuất sẵn: ${s.file} (Spine ${s.version})`);
    for (const p of asset.projects) out.push(`  - File Spine gốc: ${p}`);
    if (asset.images.length) {
        const shown = asset.images.slice(0, 12).map((i) => `${i.dir} (${i.count})`).join(', ');
        const more = asset.images.length > 12 ? `, và ${asset.images.length - 12} thư mục khác` : '';
        out.push(`  - Ảnh rời: ${shown}${more}`);
    }
    return out;
}

/** Gom phần thư mục chung để danh sách script không lặp đường dẫn dài. */
function scriptLine(scripts) {
    const dirs = scripts.map((s) => s.split('/').slice(0, -1));
    let depth = 0;
    while (dirs.every((d) => d.length > depth && d[depth] === dirs[0][depth])) depth++;
    const names = scripts.slice(0, 8).map((s) => s.split('/').slice(depth).join('/')).join(', ');
    const more = scripts.length > 8 ? `, và ${scripts.length - 8} file khác` : '';
    return `  - Script riêng của level: ${dirs[0].slice(0, depth).join('/')}/ (${names}${more})`;
}

function ripperLines(ripperRoot, level) {
    if (!level) return [];
    const out = [`- Ripper: ${ripperRoot}`, `  - Level: ${level.scene}`];
    if (level.scripts.length) {
        out.push(scriptLine(level.scripts));
    } else {
        out.push('  - Level này không có script riêng, đọc thông số từng bước ngay trong file .unity');
    }
    out.push('  - Dùng để lấy vị trí, scale, slot, thời gian. Thân hàm trong script có thể đã mất: thứ tự hiệu ứng xem theo video.');
    return out;
}

function creativeList(form) {
    const out = [];
    if (form.hasIntro) out.push('HasIntro');
    if (form.noIntro) out.push('NoIntro');
    if (form.firstClick) {
        const intro = [form.hasIntro && 'HasIntro', form.noIntro && 'NoIntro'].filter(Boolean);
        out.push(`1stClickMap2${intro.length ? ` (${intro.join(' + ')})` : ''}`);
    }
    return out;
}

const briefFiles = (form) => [form.briefImage, form.brief.trim()].filter(Boolean).join('\n');

const verTag = (form) => `ver${form.number} ${form.name.trim()}`;
const planFile = (form) => `docs/PLAN_${form.branch.replace(/^Cosplaydom_/i, '') || `ver${form.number}`}.md`;

function mapLines(form) {
    const maps = form.maps.map((m) => lines(m));
    if (!maps.some((m) => m.length)) return ['- Theo brief và video.'];
    return maps.map((m, i) => (m.length > 1
        ? `- Màn ${i + 1}:\n${m.map((l) => `  - ${l}`).join('\n')}`
        : `- Màn ${i + 1}: ${m[0] || 'theo brief'}`));
}

const diffLines = (form) => lines(form.diff).map((l) => `- ${l.replace(/^-\s*/, '')}`);

/** Brief chữ để gửi người khác xem hoặc duyệt, không kèm đường dẫn trên máy. */
function buildBrief(form) {
    const creatives = creativeList(form);
    const diff = diffLines(form);
    return [
        `BRIEF ${verTag(form)}`,
        '',
        `- Số màn: ${form.maps.length}`,
        ...(creatives.length ? [`- Creative: ${creatives.join(', ')}`] : []),
        ...(form.store.trim() ? [`- Ra store: ${form.store.trim()}`] : []),
        '',
        'KỊCH BẢN',
        ...mapLines(form),
        ...(diff.length ? ['', 'LƯU Ý', ...diff] : []),
    ].join('\n');
}

function buildPlan(form) {
    const steps = mapLines(form);
    const sources = [
        ...fileList('Brief', briefFiles(form)),
        ...(form.prepared ? preparedVideoLines(form.prepared.videos) : videoLines(form.video)),
        ...assetLines(form.asset),
        ...(form.prepared && form.prepared.spineNames ? [`  - Tên slot, attachment, animation trong file .skel (tool đã lấy sẵn, có lẫn vài chuỗi rác): ${form.prepared.spineNames}`] : []),
        ...ripperLines(form.ripperRoot, form.level),
    ];
    const order = [briefFiles(form) && 'brief', form.video.trim() && 'video', form.level && 'ripper'].filter(Boolean);
    const creatives = creativeList(form);
    const out = [
        `/cosplaydom-ply-setup Làm ${verTag(form)}.`,
        '',
        'NGUỒN',
        ...sources,
        ...(order.length > 1 ? [`- Khi nguồn lệch nhau, ưu tiên: ${order.join(' > ')}.`] : []),
        '',
        'LÀM BẢN NÀO',
        form.branchExists
            ? `- Nhánh git: ${form.branch} (đã có)`
            : `- Nhánh git: ${form.branch} (chưa có, tách từ ${form.branchFrom})`,
        `- Scene: ${form.scene}, ${form.maps.length} màn${form.reference.trim() ? `, khung giống ${form.reference.trim()}` : ''}`,
        ...(creatives.length ? [`- Creative: ${creatives.join(', ')}`] : []),
        ...(form.store.trim() ? [`- Ra store: ${form.store.trim()}`] : []),
        '',
        'KỊCH BẢN',
        ...(form.briefImage && form.maps.some((m) => m.trim())
            ? ['(Tóm từ ảnh brief. Lệch với ảnh thì theo ảnh. Bước ghi "(đề xuất)" không có trong ảnh, cần đối chiếu video / ripper.)'] : []),
        ...steps,
    ];
    const diff = diffLines(form);
    if (diff.length) out.push('', 'KHÁC VER TRƯỚC / LƯU Ý', ...diff);
    out.push(
        '',
        'LƯỢT NÀY CHỈ LẬP PLAN, chưa sửa scene, asset hay script.',
        `Viết ${planFile(form)} gồm:`,
        '- Bảng từng bước theo màn: món, thao tác, slot spine, thông số, âm thanh.',
        '- Asset còn thiếu và cách xử lý.',
        '- Chỗ các nguồn lệch nhau và bạn chọn theo nguồn nào.',
    );
    if (form.auto) out.push('', ...PLAN_RULES, ...progressRule);
    else out.push('Chỗ nào chưa rõ mà ảnh hưởng gameplay thì hỏi mình, còn lại theo mặc định trong skill.');
    return out.join('\n');
}

const PLAN_RULES = [
    'CÁCH VIẾT PLAN (người duyệt đọc ngay trong tool, không phải lập trình viên)',
    '- Mở đầu bằng mục "## Tóm tắt": mỗi màn 1–2 câu, nói người chơi làm gì.',
    '- Tiếng Việt dễ hiểu. Tên slot, thông số kỹ thuật chỉ để trong bảng.',
    '- Đang chạy tự động, không có ai trả lời giữa chừng: đừng dừng lại để hỏi. Chỗ chưa rõ mà ảnh hưởng gameplay thì ghi vào mục cuối "## Cần bạn trả lời", đánh số, mỗi câu kèm phương án sẽ làm nếu không được trả lời. Không có câu nào thì bỏ mục này.',
    '- Chỉ ghi được đúng file plan. Lệnh khác bị chặn thì bỏ qua, không tìm cách vòng.',
];
const progressRule = ['- Mỗi khi sang việc mới, in một dòng riêng: PCF_PROGRESS: <0-100> | <đang làm gì>'];

/** Sửa plan theo góp ý của người duyệt. */
function buildRevise(form, note) {
    return [
        `Người duyệt góp ý cho ${planFile(form)}:`,
        '',
        note.trim(),
        '',
        'Sửa thẳng trong file plan đó, giữ nguyên phần không bị góp ý. Câu nào ở mục "Cần bạn trả lời" đã được trả lời thì đưa kết luận vào plan và bỏ câu đó.',
        'Vẫn chỉ lập plan, chưa sửa scene, asset hay script. Trả lời cuối: liệt kê ngắn những chỗ đã đổi.',
        '',
        ...PLAN_RULES,
        ...progressRule,
    ].join('\n');
}

const TOOLS = 'extensions/playable-creative-factory';

/** Chơi thử là phần tốn thời gian nhất của một lượt dựng / sửa. */
const speedRules = (form) => {
    const out = `.pcf/characters/${form.branch}/playtest`;
    return [
        '- Không có trình duyệt trong app. Lấy địa chỉ preview từ tool get_preview_mode, rồi chơi thử bằng lệnh có sẵn, KHÔNG tự viết kịch bản kéo thả:',
        `  - Một món: \`node ${TOOLS}/character/autotest.js --url <địa chỉ preview> --out ${out}/<tên> --map 2 --item Eyeliner\` (khoảng 10 giây; các món trước tự coi như đã xong).`,
        '  - Nhiều món liền nhau: `--item EyeBrush,Eyeliner`. Trọn màn: bỏ --item. Từ đầu tới store: bỏ cả --map. Màn hình ngang: thêm --landscape.',
        '  - Lệnh in món nào đã xong, lỗi JS, và ghép ảnh lúc đang làm / lúc xong từng món vào <out>/sheet.png: chỉ cần đọc một ảnh đó.',
        `- Chỉ khi autotest không trả lời được câu hỏi (đo số liệu, xem nhịp animation) mới dùng \`node ${TOOLS}/tools/playtest.js\` với bước {"eval": ...} (xem --help), thêm --sheet, và --speed 3 nếu không xem nhịp.`,
        '- Làm cho nhanh mà vẫn đủ:',
        '  - Sửa hết các mục cùng màn trong ít lệnh execute_javascript nhất có thể, lưu scene một lần, rồi mới chơi thử. Các việc không phụ thuộc nhau thì gọi tool cùng một lượt.',
        '  - Lỗi ở một món thì thử riêng món đó. Mỗi màn bị ảnh hưởng chơi trọn một lần ở cuối, chỉ chơi lại màn nào vừa sửa thêm.',
        '  - Các lần thử không phụ thuộc nhau thì chạy song song trong cùng một lệnh (tối đa 3, mỗi lần một thư mục --out). Đừng lưu scene khi đang chơi thử: preview sẽ tải lại giữa chừng.',
    ];
};

/** Cách làm việc khi AI chạy từ tool chứ không phải trong app có trình duyệt. */
const autoWorkRules = (form) => [
    '',
    'ĐANG CHẠY TỰ ĐỘNG TỪ CREATIVE FACTORY',
    '- Không có ai trả lời giữa chừng: đừng hỏi, chọn theo plan rồi ghi lại trong báo cáo.',
    ...speedRules(form),
    '- Scene đã được sao lưu trước khi dựng. Không commit, không đổi nhánh, không xoá file không phải do bạn tạo.',
    '- Lệnh git làm đổi lịch sử hoặc file (commit, push, reset, checkout...) bị chặn có chủ ý. Gặp lệnh bị chặn thì bỏ đúng lệnh đó, không tìm cách vòng, làm tiếp các việc khác trong plan và ghi vào báo cáo. Tạo và sửa file bằng tool Write / Edit.',
    '- Báo cáo cuối: tiếng Việt, ngắn, chia theo màn: đã làm, đã test, chưa làm được.',
    ...progressRule,
];

/** note: góp ý người duyệt ghi kèm lúc bấm Duyệt. */
function buildBuild(form, note = '') {
    const creatives = creativeList(form);
    return [
        `/cosplaydom-ply-setup Plan ${verTag(form)} đã duyệt, dựng theo ${planFile(form)}.`,
        '',
        `- Làm trên nhánh ${form.branch}, scene ${form.scene}.`,
        '- Làm lần lượt từng màn: dựng xong thì lưu scene, chơi thử màn đó, ổn rồi mới sang màn sau.',
        '- Xong hết: chơi từ đầu tới lúc ra store trên preview, thử xoay ngang / dọc.',
        ...(creatives.length ? [`- Thêm vào Creative Board: ${creatives.join(', ')}.`] : []),
        '- Báo rõ cái nào đã test, cái nào chưa, kèm ảnh chụp từng màn.',
        '- Chưa commit, chờ mình xem.',
        ...(note.trim() ? ['', 'GHI CHÚ KHI DUYỆT (ưu tiên hơn plan)', note.trim()] : []),
        ...(form.auto ? autoWorkRules(form) : []),
    ].join('\n');
}

function buildFix(form) {
    const items = lines(form.fixes);
    return [
        `/cosplaydom-ply-setup Sửa ${verTag(form)}, scene ${form.scene}:`,
        '',
        ...(items.length
            ? items.map((l, i) => `${i + 1}. ${l.replace(/^(\d+[.)]|-)\s*/, '')}`)
            : ['1. (chưa nhập lỗi nào ở ô "Cần sửa")']),
        '',
        'Chỉ sửa các mục trên. Sửa xong chơi lại đúng màn đó để kiểm tra, báo kết quả theo từng số.',
        ...(form.auto ? autoWorkRules(form) : []),
    ].join('\n');
}

/** Việc người dùng nên xử lý trước khi gửi prompt. */
function warnings(form, project) {
    const out = [];
    if (!form.name.trim()) return ['Nhập tên nhân vật để bắt đầu.'];
    if (!briefFiles(form) && !form.video.trim()) out.push('Chưa có brief và video. Cần ít nhất một trong hai.');
    else if (!form.video.trim()) out.push('Chưa có video: thứ tự hiệu ứng sẽ phải đoán.');
    if (!form.asset) out.push(form.archive ? `${form.archive} chưa giải nén, nên chưa có thư mục asset.` : 'Chưa chọn thư mục asset.');
    else {
        if (!form.asset.exists) out.push('Thư mục asset không tồn tại.');
        else if (!form.asset.spines.length) out.push('Thư mục asset không có file spine xuất sẵn (.json / .skel kèm .atlas).');
        const wrong = form.asset.spines.filter((s) => project.spine && /^\d/.test(s.version) && !s.version.startsWith(project.spine));
        if (wrong.length) {
            out.push(`Project đang bật Spine ${project.spine} nhưng ${wrong.map((s) => `${s.file} là ${s.version}`).join(', ')}. Cần xuất lại đúng bản.`);
        }
    }
    if (!form.level) out.push('Chưa chọn level trong ripper.');
    if (!form.hasIntro && !form.noIntro) out.push('Chưa chọn creative HasIntro / NoIntro.');
    if (project.dirtyScenes.includes(form.scene)) out.push(`${form.scene}.scene đang có thay đổi chưa commit. Nên commit hoặc bỏ trước khi dựng.`);
    if (form.branchExists && form.branch !== project.currentBranch) out.push(`Đang đứng ở nhánh ${project.currentBranch}, không phải ${form.branch}.`);
    return out;
}

module.exports = { buildBrief, buildPlan, buildRevise, buildBuild, buildFix, warnings, planFile };
