'use strict';

const fs = require('fs');
const path = require('path');
const scan = require('../../character/scan');
const prompt = require('../../character/prompt');
const brief = require('../../character/brief');
const image = require('./image');

const md = require('./md');

const PKG = 'playable-creative-factory';
/** Khoá lưu form và thư mục cache, giữ tên cũ để không mất dữ liệu đã nhập. */
const STORE = 'cosplaydom-prompt';
const TEXT_FIELDS = ['brief', 'video', 'reference', 'store', 'diff', 'fixes', 'note'];
const CHECK_FIELDS = ['hasIntro', 'noIntro', 'firstClick'];
/** Các ô được điền từ ảnh brief, và được trả lại khi Hoàn tác. */
const BRIEF_FIELDS = ['maps', 'store', 'reference', 'hasIntro', 'noIntro', 'diff'];
const DEFAULT_CHARACTER = {
    number: 0, briefImage: '', asset: '', level: '', scene: '', brief: '', video: '', reference: 'ver45 Poppy 3 màn',
    store: 'chạm bất kỳ ở màn cuối', diff: '', fixes: '', note: '', hasIntro: true, noIntro: true, firstClick: false,
    maps: ['', '', ''],
};

exports.template = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
exports.style = fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8');

const IDS = ['name', 'number', 'branch', 'brief', 'video', 'asset', 'assetInfo', 'level', 'levelInfo', 'scene', 'reference',
    'hasIntro', 'noIntro', 'firstClick', 'store', 'maps', 'addMap', 'removeMap', 'diff', 'assetRoot', 'ripperRoot',
    'warnings', 'fixBox', 'fixes', 'out', 'copy', 'hint', 'makePlan', 'approve', 'runFix', 'openPlan', 'openBoard', 'noteBox', 'note', 'revise',
    'runBox', 'fill', 'pct', 'phase', 'stop', 'msg', 'logBox', 'log', 'error', 'doc', 'promptBox', 'model', 'effort', 'refresh', 'pickBrief', 'pickVideo', 'pickAsset', 'pickRoot', 'pickRipper',
    'imageBox', 'thumb', 'imageStatus', 'pickImage', 'readImage', 'stopImage', 'undoImage', 'clearImage'];
exports.$ = Object.fromEntries([['app', '#app'], ...IDS.map((id) => [id, '#' + id])]);

function loadStore() {
    try {
        return { roots: {}, characters: {}, last: '', ...JSON.parse(localStorage.getItem(STORE) || '{}') };
    } catch (e) {
        return { roots: {}, characters: {}, last: '' };
    }
}

function option(value, text) {
    const el = document.createElement('option');
    el.value = value;
    el.textContent = text;
    return el;
}

exports.methods = {
    save() {
        const key = scan.normalize(this.name);
        if (key) {
            this.store.characters[key] = this.data;
            this.store.last = this.name;
        }
        try { localStorage.setItem(STORE, JSON.stringify(this.store)); } catch (e) { /* chỉ để tiện */ }
    },

    /** Đọc lại project, thư mục asset và ripper. */
    async loadSources(refresh) {
        const token = (this.loadToken = (this.loadToken || 0) + 1);
        const { assetRoot, ripperRoot } = this.store.roots;
        this.$.refresh.disabled = true;
        this.$.levelInfo.textContent = 'Đang quét ripper...';
        try {
            const project = await scan.projectInfo(Editor.Project.path);
            const levels = await scan.ripperLevels(Editor.Project.path, ripperRoot, {
                refresh,
                onProgress: (done, total) => {
                    if (token === this.loadToken) this.$.levelInfo.textContent = `Đang quét ripper ${done}/${total}...`;
                },
            });
            if (token !== this.loadToken) return;
            this.project = project;
            this.levels = levels;
            Object.assign(this, scan.assetFolders(assetRoot));
            this.$.scene.replaceChildren(...project.scenes.map((s) => option(s, s)));
            this.showCharacter();
        } catch (e) {
            console.error(`[${PKG}]`, e);
            this.$.levelInfo.textContent = 'Quét lỗi: ' + e.message;
        } finally {
            if (token === this.loadToken) this.$.refresh.disabled = false;
        }
    },

    /** Nạp dữ liệu đã lưu của nhân vật vào form, chỗ trống thì tự dò theo tên. */
    showCharacter() {
        const saved = this.store.characters[scan.normalize(this.name)];
        this.data = { ...DEFAULT_CHARACTER, ...saved, maps: [...((saved && saved.maps) || DEFAULT_CHARACTER.maps)] };
        for (const f of TEXT_FIELDS) this.$[f].value = this.data[f];
        for (const f of CHECK_FIELDS) this.$[f].checked = this.data[f];
        const { scenes } = this.project;
        this.$.scene.value = scenes.includes(this.data.scene) ? this.data.scene
            : scenes.includes('PlayScene_3Man') ? 'PlayScene_3Man' : scenes[0] || '';

        this.fillSelect(this.$.asset, this.folders, this.data.asset, 'path', (f) => f.name);
        this.fillSelect(this.$.level, this.levels, this.data.level, 'scene', (l) => `${l.name} (${path.basename(l.scene, '.unity')})`);
        this.renderMaps();
        this.renderImage();
        this.render();
    },

    fillSelect(select, items, saved, valueKey, label) {
        const ranked = scan.rank(this.name, items);
        const matches = ranked.filter((i) => i.score > 0);
        const rest = ranked.filter((i) => i.score === 0);
        const nodes = [option('', items.length ? '(chưa chọn)' : '(không tìm thấy, xem lại đường dẫn bên dưới)')];
        for (const [title, group] of [['Khớp tên', matches], ['Tất cả', rest]]) {
            if (!group.length) continue;
            const el = document.createElement('optgroup');
            el.label = title;
            el.append(...group.map((i) => option(i[valueKey], label(i))));
            nodes.push(el);
        }
        // Thư mục chọn tay nằm ngoài thư mục gốc
        if (saved && !items.some((i) => i[valueKey] === saved)) nodes.push(option(saved, saved));
        select.replaceChildren(...nodes);
        select.value = saved || (matches[0] ? matches[0][valueKey] : '');
    },

    renderMaps() {
        this.$.maps.replaceChildren(...this.data.maps.map((text, i) => {
            const label = document.createElement('label');
            label.className = 'field';
            label.textContent = `Màn ${i + 1}`;
            const area = document.createElement('textarea');
            area.rows = 2;
            area.value = text;
            area.addEventListener('input', () => { this.data.maps[i] = area.value; this.save(); this.render(); });
            label.append(area);
            return label;
        }));
        this.$.removeMap.disabled = this.data.maps.length <= 1;
    },

    form() {
        const ver = scan.versionFor(this.name, this.project.versions, this.data.number);
        const assetPath = this.$.asset.value;
        if (!this.assetCache || this.assetCache.path !== assetPath) {
            this.assetCache = assetPath ? scan.inspectAsset(assetPath) : null;
        }
        const archive = assetPath ? null : scan.rank(this.name, this.archives).find((a) => a.score > 0);
        return {
            ...this.data,
            name: this.name, number: ver.number, branch: ver.branch, branchExists: ver.exists, branchFrom: ver.from,
            scene: this.$.scene.value, asset: this.assetCache, archive: archive ? archive.name : '',
            level: this.levels.find((l) => l.scene === this.$.level.value) || null,
            ripperRoot: this.store.roots.ripperRoot,
        };
    },

    render() {
        if (!this.project) return;
        const form = this.form();
        const named = !!this.name.trim();
        if (this.$.number !== this.$.number.getRootNode().activeElement) this.$.number.value = named ? form.number : '';
        this.$.branch.textContent = !named ? ''
            : form.branchExists ? `Nhánh ${form.branch} (đã có)` : `Nhánh mới ${form.branch}, tách từ ${form.branchFrom}`;
        this.$.assetInfo.textContent = form.asset
            ? `${form.asset.spines.map((s) => `${s.file} · Spine ${s.version}`).join(', ') || 'Không có spine xuất sẵn'} · ${form.asset.imageCount} ảnh rời`
            : '';
        this.$.levelInfo.textContent = form.level
            ? (form.level.scripts.length ? form.level.scripts.map((s) => path.basename(s)).join(', ') : 'Level không có script riêng')
            : '';
        this.$.warnings.replaceChildren(...prompt.warnings(form, this.project).map((w) => {
            const li = document.createElement('li');
            li.textContent = w;
            return li;
        }));
        for (const b of this.$.app.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === this.tab);
        const build = { brief: prompt.buildBrief, plan: prompt.buildPlan, build: prompt.buildBuild, fix: prompt.buildFix }[this.tab];
        this.$.out.textContent = named ? build(form) : '';
        this.branchName = named ? form.branch : '';
        this.planPath = named ? path.join(Editor.Project.path, prompt.planFile(form)) : '';
        this.renderRun();
    },

    // ------------------------------------------------------------ tạo plan, duyệt, dựng, sửa

    /** Hỏi trạng thái job mỗi giây. Job chạy ở process chính nên đóng panel vẫn chạy tiếp. */
    async poll() {
        try { this.run = await Editor.Message.request(PKG, 'character-state', this.branchName); } catch (e) { return; }
        const job = this.run.job;
        const key = job ? `${job.startedAt}:${job.status}` : '';
        if (this.runKey !== undefined && key !== this.runKey && job && job.status !== 'running' && job.branch === this.branchName) {
            if (job.status === 'done' && job.action === 'revise') this.setNote('');
            if (job.status === 'done' && job.action === 'build') this.setNote('');
            this.loadSources(false); // nhánh, scene có thể vừa đổi
        }
        this.runKey = key;
        this.renderRun();
    },

    setNote(text) {
        this.$.note.value = this.data.note = text;
        this.save();
    },

    renderRun() {
        const { job, other, record } = this.run || {};
        const named = !!this.name.trim();
        const running = !!(job && job.status === 'running');
        const mine = !!(job && job.branch === this.branchName);
        const busy = running || !!other;
        let plan = '';
        try { plan = this.planPath ? fs.readFileSync(this.planPath, 'utf8') : ''; } catch (e) { /* chưa có plan */ }
        const on = (id, show, enabled = true) => { this.$[id].hidden = !show; this.$[id].disabled = !enabled; };
        const last = record && record.last;
        const tab = this.tab;

        this.$.hint.textContent = !named ? 'Nhập tên nhân vật trước.' : {
            plan: plan ? 'Đọc plan bên dưới. Ổn thì bấm Duyệt & dựng, chưa ổn thì ghi góp ý.' : 'AI đọc brief, video, asset, ripper rồi viết plan từng bước. Chưa sửa gì trong game.',
            build: !plan ? 'Chưa có plan. Tạo plan ở tab 1 trước.' : 'AI dựng từng màn trong scene theo plan rồi chơi thử. Scene được sao lưu trước khi dựng.',
            fix: 'Chơi thử, thấy lỗi thì ghi vào đây. AI chỉ sửa đúng các mục này.',
            brief: 'Bản chữ để gửi người khác xem.',
        }[tab];
        on('makePlan', tab === 'plan', named && !busy);
        this.$.makePlan.textContent = plan ? 'Tạo lại plan' : 'Tạo plan';
        this.$.makePlan.classList.toggle('primary', !plan);
        on('approve', tab !== 'fix' && tab !== 'brief' && !!plan, !busy);
        on('openPlan', tab === 'plan' && !!plan);
        on('openBoard', tab === 'build' || tab === 'fix');
        on('runFix', tab === 'fix', named && !busy);
        on('revise', true, !busy && !!this.$.note.value.trim());
        this.$.noteBox.hidden = !(tab === 'plan' && plan);
        this.$.fixBox.hidden = tab !== 'fix';

        this.$.runBox.hidden = !running && !other;
        if (running) {
            const sec = Math.round((Date.now() - job.startedAt) / 1000);
            this.$.fill.style.width = job.percent + '%';
            this.$.pct.textContent = Math.round(job.percent) + '%';
            this.$.phase.textContent = `${mine ? '' : job.name + ' · '}${job.phaseLabel} · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
            this.$.msg.textContent = job.message;
            const log = job.logs.join('\n');
            if (this.$.log.textContent !== log) {
                const stick = this.$.log.scrollHeight - this.$.log.scrollTop - this.$.log.clientHeight < 40;
                this.$.log.textContent = log;
                if (stick) this.$.log.scrollTop = this.$.log.scrollHeight;
            }
        } else if (other) {
            this.$.fill.style.width = '0';
            this.$.pct.textContent = '';
            this.$.phase.textContent = other;
            this.$.msg.textContent = '';
        }
        this.$.stop.hidden = !running;
        this.$.logBox.hidden = !running;

        const inTab = (a) => ({ plan: ['plan', 'revise'], build: ['build'], fix: ['fix'], brief: [] }[tab]).includes(a);
        this.$.error.textContent = this.startError
            || (last && !(running && mine) && inTab(last.action) && last.status !== 'done' ? last.error || 'Lần chạy gần nhất đã bị dừng.' : '');
        const text = tab === 'plan' ? plan : last && last.status === 'done' && inTab(last.action) ? last.result : '';
        if (this.docText !== text) {
            this.docText = text;
            this.$.doc.innerHTML = md.toHtml(text);
        }
        this.$.promptBox.open = this.$.promptBox.open || tab === 'brief';
    },

    async startRun(action) {
        this.startError = '';
        this.save();
        const r = await Editor.Message.request(PKG, 'character-start', {
            action, form: this.form(), note: this.$.note.value, model: this.$.model.value, effort: this.$.effort.value,
        }).catch((e) => ({ ok: false, error: e.message }));
        if (r.ok && action !== 'plan' && action !== 'revise') this.tab = action;
        this.startError = r.ok ? '' : r.error;
        await this.poll();
        this.render();
    },

    // ------------------------------------------------------------ ảnh brief

    renderImage(message, isError) {
        const file = this.data.briefImage;
        const busy = !!this.reading;
        const exists = !!file && fs.existsSync(file);
        this.$.thumb.hidden = !exists;
        if (exists) this.$.thumb.src = image.fileUrl(file);
        this.$.readImage.hidden = !exists || busy;
        this.$.clearImage.hidden = !file || busy;
        this.$.pickImage.disabled = busy;
        this.$.stopImage.hidden = !busy;
        this.$.undoImage.hidden = busy || !this.undo || this.undo.key !== scan.normalize(this.name);
        this.$.imageBox.classList.toggle('error', !!isError);
        this.$.imageStatus.textContent = message
            || (busy ? `Đang đọc ảnh${this.reading.name ? ` của ${this.reading.name}` : ''}...`
                : file && !exists ? `Không còn ảnh: ${file}`
                    : exists ? path.basename(file)
                        : 'Dán (Ctrl+V), thả hoặc chọn 1 ảnh brief. Claude đọc ảnh và điền kịch bản từng màn bên dưới.');
    },

    /** Nhận 1 ảnh (đường dẫn hoặc Blob từ clipboard) rồi đọc luôn. */
    async setImage(source) {
        if (this.reading || !this.project) return;
        try {
            const file = typeof source === 'string' ? source
                : await image.saveBlob(source, path.join(Editor.Project.path, 'temp', STORE, 'briefs'));
            this.data.briefImage = file;
            this.save();
            this.render();
            await this.readImage();
        } catch (e) {
            this.renderImage(e.message, true);
        }
    },

    async readImage() {
        if (this.reading) return;
        const key = scan.normalize(this.name);
        const file = this.data.briefImage;
        const job = (this.reading = { name: this.name.trim(), cancel() { this.cancelled = true; } });
        this.renderImage();
        const started = Date.now();
        const ticker = setInterval(() => {
            this.$.imageStatus.textContent = `Đang đọc ảnh${job.name ? ` của ${job.name}` : ''}... ${Math.round((Date.now() - started) / 1000)}s`;
        }, 1000);
        let message = '';
        let failed = false;
        try {
            const images = await image.prepare(file);
            if (job.cancelled) throw Object.assign(new Error('Đã dừng.'), { cancelled: true });
            const { asset, level, ripperRoot } = this.form();
            const run = brief.readBrief({ images, name: job.name, asset, level, ripperRoot, cwd: path.join(Editor.Project.path, 'temp', STORE) });
            job.cancel = run.cancel;
            const fields = brief.toFormFields(await run.promise);
            message = this.applyBrief(key, file, fields);
        } catch (e) {
            message = e.message;
            failed = !e.cancelled;
        } finally {
            clearInterval(ticker);
            this.reading = null;
        }
        this.renderImage(message, failed);
    },

    /** Ghi kết quả vào đúng nhân vật lúc bắt đầu đọc, kể cả khi người dùng đã chuyển sang tên khác. */
    applyBrief(key, file, fields) {
        const current = scan.normalize(this.name) === key;
        const data = current ? this.data : this.store.characters[key];
        if (!data) return 'Đã đổi tên nhân vật trong lúc đọc, bấm Đọc lại.';
        const before = Object.fromEntries(BRIEF_FIELDS.map((f) => [f, data[f]]));
        data.maps = fields.maps;
        if (fields.store) data.store = fields.store;
        if (fields.reference) data.reference = fields.reference;
        if (fields.intro !== 'unknown') {
            data.hasIntro = fields.intro !== 'none';
            data.noIntro = fields.intro !== 'has';
        }
        data.diff = fields.diff;
        let target = data;
        if (!key && fields.character) {
            // Chưa nhập tên: lấy tên trong ảnh, giữ dữ liệu đã lưu trước đó của nhân vật này nếu có
            this.name = this.$.name.value = fields.character;
            const newKey = scan.normalize(fields.character);
            const read = Object.fromEntries(BRIEF_FIELDS.map((f) => [f, data[f]]));
            target = { ...(this.store.characters[newKey] || data), ...read, briefImage: file };
            key = newKey;
        }
        this.undo = { key, before };
        if (current) {
            this.data = target;
            this.save();
            this.showCharacter();
        } else {
            this.save();
        }
        const guesses = fields.maps.join('\n').split('\n').filter((l) => l.endsWith('(đề xuất)')).length;
        return `Đã tạo brief ${fields.maps.length} màn.${guesses ? ` ${guesses} bước ghi "(đề xuất)" không có trong ảnh, xem lại giúp mình.` : ''}`;
    },

    undoBrief() {
        Object.assign(this.data, this.undo.before);
        this.undo = null;
        this.save();
        this.showCharacter();
    },

    async pick(field, { type, extensions, multi }) {
        const res = await Editor.Dialog.select({
            title: 'Chọn', type, multi: !!multi, path: this.store.roots.assetRoot,
            ...(extensions ? { filters: [{ name: 'File', extensions }] } : {}),
        });
        const files = (res && res.filePaths) || [];
        if (!files.length) return;
        if (field === 'briefImage') {
            this.setImage(files[0]);
        } else if (field === 'assetRoot' || field === 'ripperRoot') {
            this.setRoot(field, files[0]);
        } else if (field === 'asset') {
            this.data.asset = files[0];
            this.fillSelect(this.$.asset, this.folders, files[0], 'path', (f) => f.name);
            this.save();
            this.render();
        } else {
            const old = this.$[field].value.trim();
            this.$[field].value = this.data[field] = [...(old ? [old] : []), ...files].join('\n');
            this.save();
            this.render();
        }
    },

    setRoot(field, value) {
        const roots = this.store.roots;
        roots[field] = value.trim();
        // Đổi thư mục asset thì ripper thường nằm ngay trong đó
        const nested = path.join(roots.assetRoot, scan.RIPPER_SUB);
        if (field === 'assetRoot' && scan.isDir(nested)) roots.ripperRoot = nested;
        this.$.assetRoot.value = roots.assetRoot;
        this.$.ripperRoot.value = roots.ripperRoot;
        this.save();
        this.loadSources(false);
    },

    async copyPrompt() {
        const text = this.$.out.textContent;
        try {
            Editor.Clipboard.write('text', text);
        } catch (e) {
            await navigator.clipboard.writeText(text);
        }
        this.$.copy.textContent = 'Đã copy';
        clearTimeout(this.copyTimer);
        this.copyTimer = setTimeout(() => { this.$.copy.textContent = 'Copy'; }, 1500);
    },
};

exports.ready = function () {
    this.store = loadStore();
    this.store.roots = {
        assetRoot: scan.DEFAULT_ASSET_ROOT,
        ripperRoot: path.join(scan.DEFAULT_ASSET_ROOT, scan.RIPPER_SUB),
        ...this.store.roots,
    };
    this.name = this.store.last;
    this.tab = 'plan';
    this.data = { ...DEFAULT_CHARACTER };
    this.reading = null;
    this.undo = null;
    this.renderImage();
    this.levels = [];
    this.folders = [];
    this.archives = [];

    const $ = this.$;
    $.name.value = this.name;
    $.assetRoot.value = this.store.roots.assetRoot;
    $.ripperRoot.value = this.store.roots.ripperRoot;

    // Không để phím gõ trong ô nhập rơi xuống phím tắt của editor (Delete, Ctrl+D...)
    $.app.addEventListener('keydown', (e) => e.stopPropagation());

    $.name.addEventListener('input', () => {
        this.name = $.name.value;
        if (this.project) this.showCharacter();
    });
    $.number.addEventListener('input', () => { this.data.number = Number($.number.value) || 0; this.save(); this.render(); });
    for (const f of TEXT_FIELDS) $[f].addEventListener('input', () => { this.data[f] = $[f].value; this.save(); this.render(); });
    for (const f of CHECK_FIELDS) $[f].addEventListener('change', () => { this.data[f] = $[f].checked; this.save(); this.render(); });
    for (const f of ['asset', 'level', 'scene']) $[f].addEventListener('change', () => { this.data[f] = $[f].value; this.save(); this.render(); });
    for (const f of ['assetRoot', 'ripperRoot']) $[f].addEventListener('change', () => this.setRoot(f, $[f].value));

    $.addMap.addEventListener('click', () => { this.data.maps.push(''); this.save(); this.renderMaps(); this.render(); });
    $.removeMap.addEventListener('click', () => { this.data.maps.pop(); this.save(); this.renderMaps(); this.render(); });
    for (const b of $.app.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { this.tab = b.dataset.tab; this.startError = ''; this.render(); });
    $.makePlan.addEventListener('click', () => this.startRun('plan'));
    $.revise.addEventListener('click', () => this.startRun('revise'));
    $.approve.addEventListener('click', () => this.startRun('build'));
    $.runFix.addEventListener('click', () => this.startRun('fix'));
    $.stop.addEventListener('click', () => Editor.Message.request(PKG, 'stop'));
    $.openPlan.addEventListener('click', () => Editor.Message.request(PKG, 'open-path', this.planPath));
    $.openBoard.addEventListener('click', () => Editor.Message.request(PKG, 'open-board'));
    for (const f of ['model', 'effort']) {
        $[f].value = this.store[f] || '';
        $[f].addEventListener('change', () => { this.store[f] = $[f].value; this.save(); });
    }
    this.timer = setInterval(() => this.poll(), 1000);
    $.copy.addEventListener('click', () => this.copyPrompt());
    $.refresh.addEventListener('click', () => { this.assetCache = null; this.loadSources(true); });
    $.pickImage.addEventListener('click', () => this.pick('briefImage', { type: 'file', extensions: image.EXTENSIONS }));
    $.readImage.addEventListener('click', () => this.readImage());
    $.stopImage.addEventListener('click', () => { if (this.reading) this.reading.cancel(); });
    $.undoImage.addEventListener('click', () => this.undoBrief());
    $.clearImage.addEventListener('click', () => { this.data.briefImage = ''; this.save(); this.renderImage(); this.render(); });
    $.app.addEventListener('paste', (e) => {
        const found = image.fromTransfer(e.clipboardData);
        if (!found) return; // chữ thường: để ô nhập tự dán
        e.preventDefault();
        this.setImage(found);
    });
    $.imageBox.addEventListener('dragover', (e) => { e.preventDefault(); $.imageBox.classList.add('over'); });
    $.imageBox.addEventListener('dragleave', () => $.imageBox.classList.remove('over'));
    $.imageBox.addEventListener('drop', (e) => {
        e.preventDefault();
        $.imageBox.classList.remove('over');
        const found = image.fromTransfer(e.dataTransfer);
        if (found) this.setImage(found);
        else this.renderImage('File vừa thả không phải ảnh PNG, JPG hoặc WebP.', true);
    });
    $.pickBrief.addEventListener('click', () => this.pick('brief', { type: 'file', multi: true }));
    $.pickVideo.addEventListener('click', () => this.pick('video', { type: 'file', multi: true, extensions: ['mp4', 'mov', 'webm', 'mkv', 'avi'] }));
    $.pickAsset.addEventListener('click', () => this.pick('asset', { type: 'directory' }));
    $.pickRoot.addEventListener('click', () => this.pick('assetRoot', { type: 'directory' }));
    $.pickRipper.addEventListener('click', () => this.pick('ripperRoot', { type: 'directory' }));

    this.loadSources(false);
};

exports.close = function () {
    clearInterval(this.timer);
    clearTimeout(this.copyTimer);
    if (this.reading) this.reading.cancel();
};
