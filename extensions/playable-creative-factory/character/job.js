'use strict';
/*
 * Job "Nhân vật mới" (dựng một ver cosplay trong scene, không phải creative JSON):
 *   plan   → tách video, AI đọc brief / asset / ripper rồi viết docs/PLAN_<ver>.md. AI chỉ ghi được đúng file plan.
 *   revise → sửa plan theo góp ý
 *   build  → người dùng đã duyệt plan: sao lưu scene, AI dựng và chơi thử
 *   fix    → sửa lỗi sau khi dựng
 * Hồ sơ từng ver ở <project>/.pcf/characters/<nhánh>/: record.json (phiên AI, kết quả), inputs/, video/, backup/, logs/.
 * Trạng thái (this.s) cùng dạng với core/runner.js nên panel Creative Factory hiện được tiến độ và nút Dừng.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const U = require('../core/util');
const { runClaude, stopChild, usageVerdict } = require('../core/claude');
const { prepareVideo } = require('./video');
const prompt = require('./prompt');

const ACTIONS = {
    plan: { label: 'Tạo plan', session: 'plan' },
    revise: { label: 'Sửa plan', session: 'plan' },
    build: { label: 'Dựng nhân vật', session: 'build' },
    fix: { label: 'Sửa lỗi', session: 'build' },
};
const MCP = 'cocos-ply-cosplaydom';
/** Tool Cocos chỉ đọc, dùng được lúc lập plan. */
const MCP_READ = ['get_scene_info', 'get_hierarchy', 'get_project_info', 'get_editor_state', 'get_recent_logs', 'list_assets', 'list_scenes',
    'inspect_asset', 'inspect_asset_dependencies', 'inspect_prefab', 'inspect_prefab_instance', 'capture_scene_screenshot'].map((t) => `mcp__${MCP}__${t}`);
const EDIT_TOOLS = ['Edit', 'Write', 'MultiEdit'];
const BRANCH_RE = /^[\w.-]+$/;

const recordDir = (project, branch) => path.join(project, '.pcf', 'characters', branch);
const recordFile = (project, branch) => path.join(recordDir(project, branch), 'record.json');
const lines = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

function readRecord(project, branch) {
    return Object.assign({ sessions: {}, last: null }, U.readJson(recordFile(project, branch), {}));
}

/** Tên slot, skin, animation trong file spine nhị phân: AI không đọc trực tiếp .skel được. */
function spineNames(file) {
    const text = fs.readFileSync(file).toString('latin1');
    return [...new Set(text.match(/[A-Za-z][\w ./-]{2,60}/g) || [])];
}

/** Thư mục có thật không, chờ tối đa 3 giây (đường dẫn mạng \\server có thể treo). */
function dirExists(p) {
    return Promise.race([
        fs.promises.stat(p).then((s) => s.isDirectory(), () => false),
        new Promise((r) => setTimeout(() => r(false), 3000)),
    ]);
}

class CharacterJob {
    /** @param {{project, action, form, note, model, effort, mcpUrl}} o */
    constructor(o) {
        this.o = o;
        this.child = null;
        this.stopped = false;
        this.dir = recordDir(o.project, o.form.branch);
        this.s = {
            kind: 'character', action: o.action, branch: o.form.branch, name: o.form.name,
            status: 'idle', phase: '', phaseLabel: '', percent: 0, message: '', error: '', warning: '',
            startedAt: 0, endedAt: 0, logs: [], project: o.project, job: '', report: '', rounds: [], created: [], requests: [],
        };
    }

    log(line) {
        const l = new Date().toTimeString().slice(0, 8) + ' ' + line;
        this.s.logs.push(l);
        if (this.s.logs.length > 800) this.s.logs.shift();
        try { fs.appendFileSync(path.join(this.dir, 'logs', 'job.log'), l + '\n'); } catch (e) { /* bỏ qua */ }
    }

    phase(label, from, to) {
        this.range = [from, to];
        this.s.phaseLabel = label;
        this.s.percent = from;
        this.s.message = '';
        this.log('== ' + label);
    }

    progress(pct, msg) {
        const [a, b] = this.range;
        this.s.percent = Math.max(this.s.percent, Math.round((a + (b - a) * Math.max(0, Math.min(100, pct)) / 100) * 10) / 10);
        if (msg) this.s.message = msg;
    }

    stop() { this.stopped = true; stopChild(this.child); this.log('Đang dừng theo yêu cầu…'); }
    checkStop() { if (this.stopped) throw new Error('__stopped__'); }
    addRequest() { return null; } // góp ý gửi sau khi xong (Sửa plan / Sửa lỗi)

    save(patch) {
        const r = Object.assign(readRecord(this.o.project, this.o.form.branch), patch);
        U.writeJson(recordFile(this.o.project, this.o.form.branch), r);
    }

    async run() {
        const { action } = this.o;
        this.s.status = 'running';
        this.s.startedAt = Date.now();
        let result = '';
        try {
            fs.mkdirSync(path.join(this.dir, 'logs'), { recursive: true });
            result = await this.pipeline();
            this.s.status = 'done';
            this.s.percent = 100;
            this.s.message = 'Hoàn tất';
        } catch (e) {
            if (this.stopped) {
                this.s.status = 'stopped';
                this.s.message = 'Đã dừng.';
            } else {
                this.s.status = 'failed';
                this.s.error = String(e && e.message || e);
                this.log('LỖI: ' + this.s.error);
            }
        } finally {
            this.child = null;
            try { require('../tools/reap').reapAll(); } catch (e) { /* bỏ qua */ }
            this.s.endedAt = Date.now();
            try { this.save({ last: { action, status: this.s.status, error: this.s.error, result, at: new Date().toISOString() } }); } catch (e) { /* bỏ qua */ }
        }
    }

    async pipeline() {
        const { action, note } = this.o;
        this.phase('Chuẩn bị', 0, 5);
        this.claudePath = U.findClaude();
        if (!this.claudePath) throw new Error('Không tìm thấy Claude Code (claude). Cài rồi chạy "claude auth login".');
        const form = await this.prepareInputs();
        const planPath = path.join(this.o.project, prompt.planFile(form));
        if (action !== 'plan' && !fs.existsSync(planPath)) throw new Error('Chưa có plan ' + prompt.planFile(form) + '. Bấm Tạo plan trước.');

        if (action === 'plan' || action === 'revise') {
            const before = fs.existsSync(planPath) ? fs.statSync(planPath).mtimeMs : 0;
            const text = action === 'plan' ? prompt.buildPlan(form) : prompt.buildRevise(form, note);
            this.phase(ACTIONS[action].label, 35, 100);
            const result = await this.claude(text, form, planPath);
            const after = fs.existsSync(planPath) ? fs.statSync(planPath).mtimeMs : 0;
            if (!after || after === before) throw new Error('AI chưa ghi được plan. ' + result.slice(0, 600));
            return result;
        }

        if (action === 'build') {
            await this.useBranch(form);
            this.backupScene(form);
        }
        this.phase(ACTIONS[action].label, 5, 100);
        return this.claude(action === 'build' ? prompt.buildBuild(form, note) : prompt.buildFix(form), form, '');
    }

    /** Chép brief vào hồ sơ ver, tách video, ghi tên slot spine. Trả về form trỏ tới các bản đã chuẩn bị. */
    async prepareInputs() {
        const { form, action, project } = this.o;
        const rel = (p) => path.relative(project, p).split(path.sep).join('/');
        const inputs = path.join(this.dir, 'inputs');
        fs.mkdirSync(inputs, { recursive: true });
        const copy = (file) => {
            if (!fs.existsSync(file)) throw new Error('Không thấy file brief: ' + file);
            const dst = path.join(inputs, path.basename(file));
            fs.copyFileSync(file, dst);
            return rel(dst);
        };
        const prepared = { videos: [], spineNames: '' };
        const out = Object.assign({}, form, { auto: true, prepared, briefImage: form.briefImage ? copy(form.briefImage) : '', brief: lines(form.brief).map(copy).join('\n') });

        if (form.asset && form.asset.exists) {
            const text = form.asset.spines.filter((s) => /\.skel/i.test(s.file)).map((s) => `# ${s.file}\n${spineNames(path.join(form.asset.path, s.file)).join('\n')}`).join('\n\n');
            if (text) { const f = path.join(inputs, 'spine-names.txt'); fs.writeFileSync(f, text); prepared.spineNames = rel(f); }
        }

        const videos = lines(form.video);
        for (let i = 0; i < videos.length; i++) {
            const dir = path.join(this.dir, 'video', crypto.createHash('sha1').update(videos[i]).digest('hex').slice(0, 10));
            const done = fs.existsSync(path.join(dir, 'index.md'));
            if (!done && action !== 'plan') continue; // plan đã xem video rồi, dựng không cần tách lại
            if (!done) {
                this.phase('Xem video ' + (i + 1) + '/' + videos.length, 5 + 30 * i / videos.length, 5 + 30 * (i + 1) / videos.length);
                await prepareVideo(videos[i], dir, {
                    ffmpeg: U.findFfmpeg(project), stopped: () => this.stopped,
                    report: (msg, pct) => this.progress(pct, msg), onSpawn: (c) => { this.child = c; },
                });
                this.child = null;
                this.checkStop();
            }
            prepared.videos.push({ source: videos[i], dir: rel(dir) });
        }
        return out;
    }

    async useBranch(form) {
        const git = (args) => U.run('git', args, { cwd: this.o.project, timeout: 60000 });
        const current = (await git(['branch', '--show-current'])).out.trim();
        if (current === form.branch) return;
        if (form.branchExists) throw new Error(`Project đang ở nhánh ${current}, ver này ở nhánh ${form.branch}. Chuyển nhánh rồi bấm Duyệt lại.`);
        if (current !== form.branchFrom) throw new Error(`Nhánh ${form.branch} cần tách từ ${form.branchFrom}, project đang ở ${current}. Chuyển nhánh rồi bấm Duyệt lại.`);
        const r = await git(['switch', '-c', form.branch]);
        if (r.code !== 0) throw new Error('Không tạo được nhánh ' + form.branch + ': ' + r.err.trim());
        this.log('Đã tạo nhánh ' + form.branch);
    }

    backupScene(form) {
        const src = path.join(this.o.project, 'assets', '6.Scenes', form.scene + '.scene');
        if (!fs.existsSync(src)) throw new Error('Không thấy scene ' + form.scene);
        const dst = path.join(this.dir, 'backup', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19), form.scene + '.scene');
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
        this.save({ backup: dst });
        this.log('Đã sao lưu scene: ' + dst);
    }

    settings(form, planPath) {
        const deny = [];
        for (const sh of ['Bash', 'PowerShell']) for (const c of ['push', 'commit', 'reset', 'checkout', 'restore', 'clean', 'stash', 'switch']) deny.push(`${sh}(git ${c}:*)`, `${sh}(git ${c})`);
        for (const d of [form.asset && form.asset.path, form.ripperRoot].filter(Boolean)) for (const t of EDIT_TOOLS) deny.push(`${t}(${U.ruleAbs(d)}/**)`);
        const allow = ['Read', 'Glob', 'Grep', 'Skill', 'TodoWrite'];
        const target = planPath ? U.ruleAbs(planPath) : U.ruleAbs(this.o.project) + '/**';
        for (const t of EDIT_TOOLS) allow.push(`${t}(${target})`);
        allow.push(...(planPath ? MCP_READ : [`mcp__${MCP}__*`]));
        return { permissions: { allow, deny } };
    }

    /** planPath có giá trị = phiên lập plan: mọi thứ ngoài danh sách cho phép đều bị chặn. */
    async claude(text, form, planPath) {
        const kind = ACTIONS[this.o.action].session;
        const sessions = readRecord(this.o.project, form.branch).sessions;
        // Dựng thì nối tiếp phiên plan để AI nhớ những gì đã đọc; tạo plan mới thì bắt đầu phiên mới
        const resume = this.o.action === 'plan' ? '' : this.o.action === 'build' ? sessions.plan : sessions[kind] || sessions.plan;
        const dirs = [form.asset && form.asset.path, form.level && form.ripperRoot, /^(\\\\|[A-Za-z]:)/.test(form.reference) ? form.reference.trim() : ''].filter(Boolean);
        const addDirs = [];
        for (const d of dirs) if (await dirExists(d)) addDirs.push(d);
        const start = (from) => runClaude({
            claude: this.claudePath, cwd: this.o.project, prompt: text, model: this.o.model, effort: this.o.effort,
            addDirs, extraPath: U.toolDirs(this.o.project), settings: this.settings(form, planPath),
            permissionMode: planPath ? 'dontAsk' : 'auto',
            extraArgs: ['--strict-mcp-config', '--mcp-config', JSON.stringify({ mcpServers: { [MCP]: { type: 'http', url: this.o.mcpUrl } } })],
            resume: from || undefined, sessionId: from ? undefined : U.uuid(),
            logFile: path.join(this.dir, 'logs', this.o.action + '.jsonl'),
            onProgress: (pct, msg) => this.progress(pct, msg), onLog: (l) => this.log(l), onUsage: (i) => { this.usage = i; }, onSpawn: (c) => { this.child = c; },
        });
        let r = await start(resume);
        if (!r.ok && resume && !this.stopped && /No conversation found/i.test(r.error || '')) {
            this.log('Phiên cũ không còn, mở phiên mới.');
            r = await start('');
        }
        this.child = null;
        if (r.sessionId) this.save({ sessions: Object.assign({}, sessions, { [kind]: r.sessionId }) });
        this.checkStop();
        if (!r.ok) {
            const why = usageVerdict(this.usage);
            throw new Error(/authenticat|OAuth|log ?in/i.test(r.error || '') ? 'Claude Code chưa đăng nhập. Mở terminal chạy "claude auth login" rồi thử lại.' : why || r.error || 'Claude lỗi');
        }
        return (r.result || '').replace(/^PCF_PROGRESS:.*$/gm, '').trim();
    }
}

function validate(o) {
    const f = o.form || {};
    if (!ACTIONS[o.action]) return 'Việc không hợp lệ: ' + o.action;
    if (!String(f.name || '').trim()) return 'Nhập tên nhân vật trước.';
    if (!BRANCH_RE.test(f.branch || '')) return 'Tên nhánh không hợp lệ: ' + f.branch;
    if (!f.scene) return 'Chưa chọn scene.';
    if (o.action === 'plan' && !f.briefImage && !lines(f.brief).length && !lines(f.video).length && !(f.maps || []).some((m) => m.trim())) return 'Cần ít nhất ảnh brief, video, hoặc kịch bản từng màn.';
    if (o.action === 'revise' && !String(o.note || '').trim()) return 'Nhập góp ý trước.';
    if (o.action === 'fix' && !lines(f.fixes).length) return 'Nhập lỗi cần sửa trước.';
    return '';
}

module.exports = { CharacterJob, validate, readRecord, recordDir, spineNames };
