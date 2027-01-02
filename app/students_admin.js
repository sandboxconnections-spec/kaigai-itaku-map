// 学生（CrossBorder 調査アプリ の運営）— SandBoxConnections（admin）だけが見るタブ
// 指示書 v1.1 段階3：S-2 ログイン番号の発行・初期化／C-1 毎朝の活動報告（録音は運営だけが聞ける）／C-2 帰国日と締切・遅れ／C-3 調査課題の確認／C-4 出張申請の承認・差し戻し／C-6 学習キット／C-7 学生の記録（録音・写真・位置の地図）
import { stName } from './st_words.js';
import { typeOf } from './mkt_types.js';
import { alertMap } from './record_alerts.js';
import { esc } from './worldmap.js';
import { mountNotices } from './notices_admin.js';
import { mountExpenses } from './expenses_admin.js';
import { curFY, groupByCompany, surveyLabel } from './company_pick.js';
import { monday, shift, weekDays, weekRows } from './report_week.js';
import { remindHtml, setupText } from './remind.js';
import { askFrom, buildMeeting, emptyDraft, formItems, meetingsHtml, parseForm, readDraft } from './meetings.js';
import { consentLabel, keepUntil } from './consent.js';
import { FLOW, monthRange, monthSummary, toText } from './student_month.js';

const $ = (s, r = document) => r.querySelector(s);
const ST = { ctx: null, loaded: false, wired: false, students: [], links: [], deadlines: [], materials: [], subs: [], projects: [], companies: [], pick: null, reports: [], todayRep: [], repSid: '', repMode: 'week', repFrom: '', repWk: {}, progress: [], template: [], planCount: {}, taskSid: '', det: null, mapDay: '', view: 'day', trips: [], tripLinks: {} };
const PKINDS = ['机上調査', '店頭調査', 'インタビュー'];
const REVIEW = ['未確認', '確認済み', '差し戻し'];
const today = () => new Date().toISOString().slice(0, 10);
const daysTo = (d) => (d ? Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 86400000) : null);
const md = (d) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '');
const rid = (p) => p + Math.random().toString(16).slice(2, 12);
const studentApp = () => new URL(ST.ctx?.demo ? 'student/?demo' : 'student/', location.href.split('?')[0].split('#')[0]).href;

// ---------------------------------------------------------------------------
const db = {
  async load() {
    const c = ST.ctx;
    if (c.demo) {
      ST.pushReady = { stD1: 1 };   // デモ：学生Aだけ通知がオン（架空）
      ST.remind ||= { enabled: false, hour: 18, sent14: 6, back14: 5, rows: [{ student_id: 'stD1', state: 'done', missed: 0, sent_at: null, result: '' }, { student_id: 'stD2', state: 'nopush', missed: 2, sent_at: null, result: '' }] };
      const p = await fetch('data/projects_sample.json').then((r) => r.json()).catch(() => ({ projects: [] }));
      ST.projects = (p.projects || []).map((x) => ({ id: x.id, client_name: x.client_name, company_id: x.company_id || '', product_name: x.product_name || '', country: x.country || '', stage: x.stage || '', fiscal_year: x.fiscal_year ?? curFY() }));
      ST.companies = (await fetch('data/companies_sample.json').then((r) => r.json()).catch(() => ({}))).companies || [];
      if (!ST.students.length) {
        ST.students = [{ id: 'stD1', login_no: '2400001', display_name: '学生A', active: true, return_date: addDays(40), timezone: 'Asia/Bangkok' }];
        if (ST.projects[0]) ST.links = [{ project_id: ST.projects[0].id, student_id: 'stD1' }];
        if (ST.projects.some((x) => x.id === 'pjs8')) ST.links.push({ project_id: 'pjs8', student_id: 'stD2' });   // デモ：昨年度の調査についてしまった例
        ST.deadlines = [{ id: 'sdD1', student_id: 'stD1', title: '中間報告', due_on: addDays(12) }];
        ST.materials = [{ id: 'lmD1', country: 'タイ', title: 'タイの基礎情報（国・地域別に見る）', source: 'ジェトロ', url: 'https://www.jetro.go.jp/world/asia/th/', summary: '人口・経済の規模、日本からの輸出の主な品目、規制の入口を確かめる。', sort: 0, active: true }];
        ST.subs = [{ id: 'lsD1', student_id: 'stD1', country: 'タイ', body: '人口は約7000万人。日本食の店は［電話伏せ字］が多い（例）。', masked: true, status: '未確認', review_note: '', created_at: new Date().toISOString() }];
        ST.students.push({ id: 'stD2', login_no: '2400002', display_name: '学生B', active: true, return_date: addDays(40), timezone: 'Asia/Bangkok' });
        ST.reports = [
          { id: 'drD1', student_id: 'stD1', report_date: today(), body: '昨日はスーパー2店の店頭調査をしました。本日は輸入業者への聞き取りです。来週チェンマイの展示会に行きたいです。', is_off: false, audio_path: 'demo', audio_seconds: 48, transcribed_by: '端末の音声入力', masked: false, created_at: new Date().toISOString() },
          { id: 'drD0', student_id: 'stD1', report_date: addDays(-1), body: '本日は休み', is_off: true, audio_path: '', audio_seconds: null, transcribed_by: '文字で入力', masked: false, created_at: new Date(Date.now() - 86400000).toISOString() },
        ];
      }
      if (!ST.template.length) {
        ST.template = [{ id: 'ptD1', kind: '机上調査', target: '', topic: '市場の大きさ・規制・競合を、公開の統計とジェトロの情報で確かめる', goal: 3, sort: 10 },
          { id: 'ptD2', kind: '店頭調査', target: '小売店・バイヤー', topic: '同じ分野の日本の商品と現地の商品の、売場・価格・輸入者を記録する', goal: 5, sort: 20 },
          { id: 'ptD3', kind: 'インタビュー', target: '消費者', topic: '使う場面・買う理由・払ってよい価格を聞く', goal: 5, sort: 30 },
          { id: 'ptD4', kind: 'インタビュー', target: '輸入業者・卸', topic: '取り扱いの条件（量・価格・必要な書類）を聞く', goal: 2, sort: 40 }];
        ST.progress = [{ student_id: 'stD1', done: 1, remaining: 4, current_kind: '机上調査', current_status: '提出済み', next_due: addDays(5), days_left: 5, late: true },
          { student_id: 'stD2', done: 0, remaining: 2, current_kind: '前提知識', current_status: '取り組み中', next_due: null, days_left: null, late: false }];
        if (ST.projects[0]) ST.planCount = { [ST.projects[0].id]: 4 };
      }
      if (!ST.trips.length) ST.trips = [{ id: 'trD1', student_id: 'stD1', destination: 'チェンマイ', trip_date: addDays(5), trip_date_end: addDays(7), costs: [{ item: '交通費', amount: 1500 }, { item: '宿泊費', amount: 2400 }], total: 3900, currency: 'THB', purpose: '輸入業者の購買担当に会って取扱条件を確かめる', task_label: '店頭調査（サンプル醸造）', status: '申請中', review_note: '', created_at: new Date().toISOString() }];
      ST.todayRep = ST.students.filter((s) => s.active).map((s) => ({ student_id: s.id, local_date: today(), reported: ST.reports.some((r) => r.student_id === s.id && r.report_date === today()) }));
      // デモ：学生Bは3日前を最後に報告がない（架空）
      if (!ST.reports.some((r) => r.student_id === 'stD2')) ST.reports.push({ id: 'drD2', student_id: 'stD2', report_date: addDays(-3), body: '本日は市場で価格を記録します。', is_off: false, audio_path: '', audio_seconds: null, transcribed_by: '文字で入力', written_at: new Date(Date.now() - 3 * 86400000).toISOString(), masked: false, created_at: new Date(Date.now() - 2 * 86400000).toISOString() });
      // デモ：週の表の見本（架空）。学生Aの、この2週の報告
      const demoRep = ['昨日は輸入統計を調べました。本日はデパートの食品売り場で、みその値札を撮ります。', '昨日は値札を12枚撮りました。本日は写真の整理と、価格の表づくりです。', '昨日は価格の表を作りました。本日は日本食の店で店長に聞き取りをします。明日は市場に行きたいです。', '昨日の聞き取りでは、甘口がよく売れると聞きました。本日は市場で4店を見ます。'];
      for (let n = 2; n <= 12; n++) if (n !== 6 && !ST.reports.some((r) => r.student_id === 'stD1' && r.report_date === addDays(-n))) ST.reports.push({ id: 'drW' + n, student_id: 'stD1', report_date: addDays(-n), body: demoRep[n % 4], is_off: false, audio_path: n % 3 ? '' : 'demo', audio_seconds: n % 3 ? null : 52, transcribed_by: n % 3 ? '文字で入力' : '端末の音声入力', masked: false, created_at: new Date(Date.now() - n * 86400000).toISOString() });
      ST.gaps = ST.students.filter((s) => s.active).map((s) => {
        const last = ST.reports.filter((r) => r.student_id === s.id && r.report_date < today()).map((r) => r.report_date).sort().pop();
        const todayDone = ST.reports.some((r) => r.student_id === s.id && r.report_date === today());
        const missed = last ? Math.round((Date.parse(addDays(-1)) - Date.parse(last)) / 86400000) : 0;
        return { student_id: s.id, local_date: today(), last_report: last, missed_days: missed, todayDone };
      }).filter((g) => g.last_report && !g.todayDone && g.missed_days >= 2);
      ST.oldAudio = [{ id: 'spD9', student_id: 'stD1', audio_path: 'demo', captured_at: addDays(-380) }];
      return;
    }
    const sb = c.sb;
    const [s, l, d, m, b] = await Promise.all([
      sb.from('students').select('*').order('login_no'),
      sb.from('project_students').select('*'),
      sb.from('student_deadlines').select('*').order('due_on'),
      sb.from('learning_materials').select('*').order('country').order('sort'),
      sb.from('learning_submissions').select('*').order('created_at', { ascending: false }),
    ]);
    for (const r of [s, l, d, m, b]) if (r.error) throw new Error(r.error.message.includes('does not exist') ? 'データベースの更新（v12）がまだ流れていない。' : r.error.message);
    ST.students = s.data; ST.links = l.data; ST.deadlines = d.data; ST.materials = m.data; ST.subs = b.data;
    await this.loadProjects();
    const pr = await sb.rpc('push_ready_students');   // v21：通知を受け取れる学生（無ければ出さない）
    ST.pushReady = pr.error ? null : Object.fromEntries((pr.data || []).map((x) => [x.student_id, x.devices]));
    await this.loadRemind();
    await this.loadReports();
    await this.loadTasks();
  },
  // 企業と、その年度・国ごとの調査。「参加企業」の画面で足したあとでも古いままにならないよう、タブを開くたびに読む
  // 報告がまだの学生への自動のお知らせ（v43・無ければ欄を出さない）
  async loadRemind() { if (ST.ctx.demo) return; const r = await ST.ctx.sb.rpc('report_remind_view'); ST.remind = r.error ? null : r.data; },
  async setRemind(enabled, hour) {
    if (ST.ctx.demo) { Object.assign(ST.remind, { enabled, hour }); return; }
    const { error } = await ST.ctx.sb.rpc('set_report_remind', { p_enabled: enabled, p_hour: hour }); if (error) throw new Error(error.message); await this.loadRemind();
  },
  async loadProjects() {
    if (ST.ctx.demo) return;
    const sb = ST.ctx.sb;
    const [p, c] = await Promise.all([sb.from('projects').select('id,client_name,company_id,product_name,country,stage,fiscal_year').order('client_name'), sb.from('companies').select('id,name,name_norm')]);
    if (p.error) throw new Error(p.error.message);
    ST.projects = p.data; ST.companies = c.error ? [] : c.data;
  },
  async loadTasks() {
    if (ST.ctx.demo) return;
    const sb = ST.ctx.sb;
    const [pg, tp, pi] = await Promise.all([sb.rpc('student_progress_summary'), sb.from('research_plan_template').select('*').order('sort'), sb.from('research_plan_items').select('project_id')]);
    ST.taskReady = !pg.error && !tp.error;
    ST.progress = pg.error ? [] : pg.data; ST.template = tp.error ? [] : tp.data;
    ST.planCount = {}; for (const r of pi.data || []) ST.planCount[r.project_id] = (ST.planCount[r.project_id] || 0) + 1;
    await this.loadTrips(); await this.loadOldAudio();
  },
  // 消す期限（記録した日から1年）を過ぎた、聞き取りの録音
  async loadOldAudio() {
    const r = await ST.ctx.sb.from('student_record_private').select('id,student_id,audio_path,captured_at').neq('audio_path', '').lt('captured_at', addDays(-364)).order('captured_at').limit(200);
    ST.oldAudio = r.error ? [] : r.data.filter((p) => keepUntil(p.captured_at) < today());
  },
  // ファイルを消してから、場所の記録を空にする（先に空にすると、残ったファイルを探せなくなる）
  async delAudio(id, path) {
    if (!ST.ctx.demo) {
      const sb = ST.ctx.sb; const r = await sb.storage.from('student-audio').remove([path]);
      if (r.error) throw new Error(r.error.message);
      if (!r.data?.length && !(await sb.storage.from('student-audio').createSignedUrl(path, 60)).error) throw new Error('ファイルが残っている。運営のログインか確かめる。');
      const u = await sb.from('student_record_private').update({ audio_path: '' }).eq('id', id).select('id').single(); if (u.error) throw new Error(u.error.message);
    }
    ST.oldAudio = (ST.oldAudio || []).filter((p) => p.id !== id); const p = ST.det?.priv?.find((x) => x.id === id); if (p) p.audio_path = '';
  },
  async loadTrips() {
    if (ST.ctx.demo) return;
    const sb = ST.ctx.sb;
    const [t, a, b] = await Promise.all([
      sb.from('trip_requests').select('*').order('created_at', { ascending: false }).limit(200),
      sb.from('research_records').select('trip_id').not('trip_id', 'is', null),
      sb.from('field_observations').select('trip_id').not('trip_id', 'is', null),
    ]);
    ST.tripReady = !t.error; ST.trips = t.error ? [] : t.data;
    ST.tripLinks = {}; for (const r of [...(a.data || []), ...(b.data || [])]) ST.tripLinks[r.trip_id] = (ST.tripLinks[r.trip_id] || 0) + 1;
  },
  // 学生1人分の課題・記録・録音・写真・位置（位置・録音・写真は admin だけが読める表から）
  async loadDetail(sid) {
    if (ST.ctx.demo) {
      const t = new Date(); const at = (h, m) => { const d = new Date(t); d.setHours(h, m, 0, 0); return d.toISOString(); };
      ST.det = { sid,
        tasks: [{ seq: 1, task_key: 'learning', kind: '前提知識', target: '', client_name: '', status: '確認済み', record_count: 1, goal: 1, review_note: '', is_current: false },
          { seq: 2, task_key: 'rpD1', kind: '机上調査', target: '', client_name: ST.projects[0]?.client_name || '', status: sid === 'stD1' ? '提出済み' : '取り組み中', record_count: 3, goal: 3, review_note: '', is_current: true },
          { seq: 3, task_key: 'rpD2', kind: '店頭調査', target: '小売店・バイヤー', client_name: ST.projects[0]?.client_name || '', status: '未開放', record_count: 0, goal: 5, review_note: '', is_current: false }],
        records: [{ id: 'rrD1', kind: 'インタビュー', respondent: '30代女性・会社員', findings: '輸入品は高いが品質を信頼している', quotes: '日本のみそは高いけど、味が安定しているから買います。', consent: { recording: true }, status: '未確認', review_note: '', created_at: at(10, 12), source: '調査アプリ', plan_item_id: 'rpD2' },
          { id: 'rrD3', kind: '机上調査', respondent: '', findings: '【資料・見本の写真】\nジェトロの国別資料のスクリーンショット（例）', quotes: '', status: '未確認', review_note: '', created_at: at(9, 30), source: '調査アプリ', plan_item_id: 'rpD1' },
          { id: 'rrD2', kind: 'やり取り', respondent: '輸入業者の購買担当', findings: '件名: 見積もり\n［宛名］\n最小ロットは500箱です。', quotes: '', status: '未確認', review_note: '', created_at: at(15, 40), source: '調査アプリ', plan_item_id: 'rpD1' }],
        photos: [{ id: 'oD1', product_name: '米菓 しょうゆ味', brand: '見本', price: 89, currency: 'THB', importer_name: 'Sample (Thailand) Co., Ltd.', note: '', created_at: at(13, 5), plan_item_id: 'rpD2', review_status: '未確認', review_note: '' }],
        priv: [{ id: 'spD1', record_table: 'research_records', record_id: 'rrD1', audio_path: 'demo', photo_paths: [], lat: 13.7466, lng: 100.5393, accuracy_m: 15, local_date: today(), captured_at: at(10, 12) },
          { record_table: 'research_records', record_id: 'rrD3', audio_path: '', photo_paths: ['demo'], lat: null, lng: null, accuracy_m: null, local_date: today(), captured_at: at(9, 30) },
          { record_table: 'field_observations', record_id: 'oD1', audio_path: '', photo_paths: ['demo'], lat: 13.7563, lng: 100.5018, accuracy_m: 30, local_date: today(), captured_at: at(13, 5) }] };
      return;
    }
    const sb = ST.ctx.sb;
    const [t, r, o, v] = await Promise.all([
      sb.rpc('student_tasks', { p_student_id: sid }),
      sb.from('research_records').select('*').eq('student_id', sid).order('created_at', { ascending: false }).limit(200),
      sb.from('field_observations').select('*').eq('student_id', sid).order('created_at', { ascending: false }).limit(200),
      sb.from('student_record_private').select('*').eq('student_id', sid).order('captured_at', { ascending: false }).limit(500),
    ]);
    for (const x of [t, r, o, v]) if (x.error) throw new Error(x.error.message);
    ST.det = { sid, tasks: t.data, records: r.data, photos: o.data, priv: v.data };
    // 写真の確認の欄（v17）がまだ無い本番では、欄を出さない
    ST.photoReview = !(o.data.length && !('review_status' in o.data[0]));
  },
  async signed(bucket, path) {
    if (ST.ctx.demo) throw new Error('デモには元のファイルがない。');
    const { data, error } = await ST.ctx.sb.storage.from(bucket).createSignedUrl(path, 600);
    if (error) throw new Error(error.message);
    return data.signedUrl;
  },
  // 調査の型（v36）があれば、標準の計画の代わりに型の計画を入れる。列が無いとき・型が未定のときは null
  async typeOfProject(pid) { if (ST.ctx.demo) return null; const { data, error } = await ST.ctx.sb.from('projects').select('survey_type').eq('id', pid).maybeSingle(); return error ? null : typeOf(data); },
  async applyType(pid, ty) {
    const sb = ST.ctx.sb; const have = await sb.from('research_plan_items').select('id').eq('project_id', pid).limit(1); if (have.error) throw new Error(have.error.message); if (have.data.length) return 0;
    const { error } = await sb.from('research_plan_items').insert(ty.plan.map((x, i) => ({ project_id: pid, step: x.step, kind: x.kind, target: x.target, topic: x.topic, goal: x.goal, sort: i }))); if (error) throw new Error(error.message);
    return ty.plan.length;
  },
  async rpc(name, args) {
    if (ST.ctx.demo) return 4;
    const { data, error } = await ST.ctx.sb.rpc(name, args); if (error) throw new Error(error.message); return data;
  },
  async loadReports() {
    if (ST.ctx.demo) return;
    const [r, t, g] = await Promise.all([
      ST.ctx.sb.from('daily_reports').select('*').order('report_date', { ascending: false }).order('created_at', { ascending: false }).limit(300),
      ST.ctx.sb.rpc('student_report_today'),
      ST.ctx.sb.rpc('student_report_gaps'),
    ]);
    ST.gaps = g.error ? [] : g.data;   // v19 が無ければ出さない
    ST.repReady = !r.error && !t.error;
    ST.reports = r.error ? [] : r.data; ST.todayRep = t.error ? [] : t.data;
  },
  // 週の表：開いた週の分だけを読む（全部の一覧は新しい300件までなので、前の週が欠けないように別に読む）
  async loadWeek(from) {
    const to = shift(from, 6);
    if (ST.ctx.demo) { ST.repWk[from] = ST.reports.filter((r) => r.report_date >= from && r.report_date <= to); return; }
    const { data, error } = await ST.ctx.sb.from('daily_reports').select('*').gte('report_date', from).lte('report_date', to).order('report_date').limit(1000);
    if (error) throw new Error(error.message);
    ST.repWk[from] = data;
  },
  // 1か月の要約：開いた学生の、その30日の分だけを読む（表に残っている件数の上限で欠けないように）
  // 面談の記録（v44）。表が無いあいだは null（欄を出さない）
  async loadMeetings(sid) {
    if (ST.ctx.demo) { ST.mtDemo ||= { form: null, rows: [{ id: 'mtD1', student_id: 'stD1', met_on: addDays(-32), answers: [{ h: '聞いたこと', t: 'スーパーの調べ方には慣れた。輸入業者への連絡の取り方が分からず、止まっている（架空の例）' }], actions: [{ who: '学生', what: '輸入業者を3社、一覧にする', due: addDays(-10), done: false }, { who: '運営', what: '問い合わせの文の見本を渡す', due: addDays(-25), done: true }], next_on: addDays(1), created_at: '' }] }; return { form: ST.mtDemo.form, rows: ST.mtDemo.rows.filter((x) => x.student_id === sid) }; }
    const sb = ST.ctx.sb; const [f, m] = await Promise.all([sb.from('meeting_form').select('id,items').order('id', { ascending: false }).limit(1), sb.from('student_meetings').select('*').eq('student_id', sid).order('met_on', { ascending: false }).limit(60)]);
    const e = f.error || m.error; if (e) { if (/does not exist|schema cache/.test(e.message)) return null; throw new Error(e.message); }
    return { form: f.data[0] || null, rows: m.data };
  },
  async addMeeting(row) { if (ST.ctx.demo) { ST.mtDemo.rows.push({ ...row, id: 'mtD' + Date.now(), created_at: new Date().toISOString() }); return; } const { error } = await ST.ctx.sb.from('student_meetings').insert(row); if (error) throw new Error(error.message); },
  async setActions(id, actions) { if (ST.ctx.demo) { ST.mtDemo.rows.find((x) => x.id === id).actions = actions; return; } const { data, error } = await ST.ctx.sb.from('student_meetings').update({ actions }).eq('id', id).select('id'); if (error || !data.length) throw new Error(error?.message || '行が見つからない'); },
  async addForm(items) { if (ST.ctx.demo) { ST.mtDemo.form = { items }; return; } const { error } = await ST.ctx.sb.from('meeting_form').insert({ items }); if (error) throw new Error(error.message); },
  async loadMonth(sid, from, to) {
    if (ST.ctx.demo) {
      const recs = [['店頭調査', -3, '確認済み', 'rpD2'], ['インタビュー', -6, '未確認', 'rpD2'], ['机上調査', -11, '確認済み', 'rpD1'], ['店頭調査', -12, '差し戻し', 'rpD2']].map(([kind, d, status, plan_item_id]) => ({ student_id: 'stD1', kind, status, plan_item_id, recorded_on: addDays(d) }));
      return { reports: ST.reports.filter((r) => r.student_id === sid), records: recs, photos: [{ student_id: 'stD1', captured_at: addDays(-3), review_status: '未確認', plan_item_id: null }] };
    }
    const sb = ST.ctx.sb; const until = shift(to, 2);
    const [a, b, c] = await Promise.all([
      sb.from('daily_reports').select('id,student_id,report_date,body,is_off,audio_path').eq('student_id', sid).gte('report_date', from).lte('report_date', to).order('report_date'),
      sb.from('research_records').select('student_id,kind,status,plan_item_id,recorded_on,created_at').eq('student_id', sid).gte('created_at', from).lt('created_at', until).limit(1000),
      sb.from('field_observations').select('*').eq('student_id', sid).gte('created_at', from).lt('created_at', until).limit(1000),
    ]);
    for (const x of [a, b, c]) if (x.error) throw new Error(x.error.message);
    return { reports: a.data, records: b.data, photos: c.data };
  },
  // 録音は非公開。聞くときだけ10分で切れる署名付きのリンクを作る
  async audioUrl(path) {
    if (ST.ctx.demo) throw new Error('デモには録音がない。');
    const { data, error } = await ST.ctx.sb.storage.from('student-audio').createSignedUrl(path, 600);
    if (error) throw new Error(error.message);
    return data.signedUrl;
  },
  async write(table, op, row, match) {
    if (ST.ctx.demo) return row;
    const q = ST.ctx.sb.from(table);
    const r = op === 'insert' ? await q.insert(row).select().single()
      : op === 'update' ? await q.update(row).match(match).select().single()
        : await q.delete().match(match);
    if (r.error) throw new Error(r.error.message);
    return r.data || row;
  },
  async account(body) {
    if (ST.ctx.demo) {
      if (body.action === 'create') {
        if (ST.students.some((s) => s.login_no === body.login_no)) throw new Error(`ログイン番号 ${body.login_no} はもう発行しています。`);
        const st = { id: rid('st'), login_no: body.login_no, display_name: body.display_name, active: true, return_date: null, timezone: 'Asia/Bangkok' };
        ST.students.push(st); return { student_id: st.id, login_no: st.login_no, temp_password: 'demoPass23' };
      }
      return { login_no: ST.students.find((s) => s.id === body.student_id)?.login_no, temp_password: 'demoPass45' };
    }
    const { data, error } = await ST.ctx.sb.functions.invoke('student-accounts', { body });
    if (error) {
      let msg = error.message;
      try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* そのまま */ }
      throw new Error(msg);
    }
    if (data?.error) throw new Error(data.error);
    return data;
  },
};
function addDays(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

// ---------------------------------------------------------------------------
const proj = (id) => ST.projects.find((p) => p.id === id);
const linksOf = (sid) => ST.links.filter((l) => l.student_id === sid);
const dlOf = (sid) => ST.deadlines.filter((d) => d.student_id === sid).sort((a, b) => a.due_on.localeCompare(b.due_on));
const stu = (sid) => ST.students.find((s) => s.id === sid);

// 担当企業を足す（v32）：企業は1社1つ。年度は今年度を自動。今年度の調査が1つならそのまま担当にし、2つ以上あるか、まだ無いときだけ選んでもらう
const companies = () => groupByCompany(ST.projects, ST.companies);
const curSurveys = (g) => g.surveys.filter((p) => (p.fiscal_year || 0) >= curFY() && p.stage !== '失注');   // 翌年度の調査が先に作ってあれば、それも選べる
const linked = (sid, pid) => ST.links.some((l) => l.student_id === sid && l.project_id === pid);
function freeCompanies(sid) {
  // 企業につながっておらず年度も無いもの（動作確認用など）は出さない
  return companies().filter((g) => { const cs = curSurveys(g); return (g.id || g.surveys.some((p) => p.fiscal_year)) && (!cs.length || cs.some((p) => !linked(sid, p.id))); });
}
function pickPanel(s) {
  const g = ST.pick?.sid === s.id && companies().find((x) => x.key === ST.pick.key); if (!g) return '';
  const cs = curSurveys(g).filter((p) => !linked(s.id, p.id)); const none = !curSurveys(g).some((p) => p.fiscal_year === curFY());
  const ctys = [...new Set([...g.surveys.map((p) => p.country), 'タイ', 'ベトナム', 'インド', 'その他'].filter(Boolean))];
  return `<div class="stpick" role="group" aria-label="${esc(g.name)}の調査を選ぶ"><b>${esc(g.name)}</b>
    ${cs.length ? `<p class="note">どの調査の担当か選ぶ。</p>${cs.map((p) => `<button type="button" class="btn sm" data-pickpj="${esc(p.id)}">${esc(surveyLabel(p, g))}</button>`).join(' ')}` : ''}
    ${none ? `<p class="note">${curFY()}年度の調査がまだない。国を選ぶと、${curFY()}年度の調査を新しく作って担当にする。</p><select class="stPickCty" aria-label="調査する国"><option value="">国を選ぶ</option>${ctys.map((c) => `<option>${esc(c)}</option>`).join('')}</select> <button type="button" class="btn sm" data-pickmake>作って担当にする</button>` : ''}
    <button type="button" class="btn ghost sm" data-pickcancel>やめる</button></div>`;
}
async function assign(sid, g, { project_id = null, country = null } = {}) {
  let pid = project_id;
  if (ST.ctx.demo) {
    if (!pid) { pid = rid('pj'); ST.projects.push({ ...g.surveys[0], id: pid, client_name: g.name, product_name: '', country, stage: 'STEP1', fiscal_year: curFY() }); }
  } else if (g.id) {
    try { pid = await db.rpc('assign_student_company', { p_student_id: sid, p_company_id: g.id, p_country: country, p_project_id: project_id }); }
    catch (err) { throw new Error(/assign_student_company/.test(err.message) ? 'データベースの更新（v32）がまだ流れていない。' : err.message); }
    if (!proj(pid)) { await db.loadProjects(); window.dispatchEvent(new Event('itaku:projects')); }
  } else {
    if (!pid) throw new Error('先に「参加企業」の画面で、今年度の調査を作ってほしい。');
    await db.write('project_students', 'insert', { project_id: pid, student_id: sid });
  }
  if (!linked(sid, pid)) ST.links.push({ project_id: pid, student_id: sid });
  ST.pick = null; render(); msg(`${g.name}（${surveyLabel(proj(pid) || {}, null)}）の担当にした。`);
}

function studentRow(s) {
  const ps = linksOf(s.id).map((l) => proj(l.project_id)).filter(Boolean);
  const free = freeCompanies(s.id);
  const past = (p) => p.fiscal_year && p.fiscal_year < curFY();
  const r = daysTo(s.return_date);
  return `<tr data-sid="${esc(s.id)}"${s.active ? '' : ' class="off"'}>
    <td><b>${esc(s.login_no)}</b><br><input class="stName" value="${esc(s.display_name || '')}" maxlength="40" aria-label="表示名" placeholder="表示名"></td>
    <td><input type="date" class="stReturn" value="${esc(s.return_date || '')}" aria-label="帰国日">${r != null ? `<br><span class="note">${r >= 0 ? `あと${r}日` : '帰国済み'}</span>` : ''}</td>
    <td>${ps.map((p) => `<span class="tag${past(p) ? ' warn' : ''}"${past(p) ? ' title="今年度の調査ではない。外して、担当企業を足しなおす"' : ''}>${esc(p.client_name)}（${esc(surveyLabel(p, null))}${past(p) ? '・過去の年度' : ''}） <button type="button" class="x" data-unlink="${esc(p.id)}" aria-label="${esc(p.client_name)}を外す">×</button></span>${ST.taskReady !== false && !ST.planCount[p.id] ? ` <button type="button" class="btn ghost sm" data-applyplan="${esc(p.id)}" title="調査計画がまだ無い。標準の調査計画を写す">標準の調査計画を入れる</button>` : ''}`).join(' ') || '<span class="note">未定</span>'}
      <br><select class="stLink" aria-label="担当企業を足す"><option value="">＋担当企業を足す</option>${free.map((g) => `<option value="${esc(g.key)}"${ST.pick?.sid === s.id && ST.pick.key === g.key ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select>${pickPanel(s)}</td>
    <td>${dlOf(s.id).map((d) => `<span class="tag">${esc(d.title)} ${md(d.due_on)}${(() => { const n = daysTo(d.due_on); return n != null && n >= 0 ? `（あと${n}日）` : ''; })()} <button type="button" class="x" data-dldel="${esc(d.id)}" aria-label="${esc(d.title)}を消す">×</button></span>`).join(' ') || '<span class="note">未登録</span>'}
      <div class="dladd"><input class="dlTitle" placeholder="例 中間報告" maxlength="80" aria-label="締切の名前"><input type="date" class="dlDate" aria-label="締切の日"><button type="button" class="btn sm" data-dladd>足す</button></div></td>
    <td>${ST.pushReady ? `<span class="tag ${ST.pushReady[s.id] ? 'ok' : 'ng'}" title="学生アプリの「はじめの設定」（ホーム画面に追加・通知を許可）">${ST.pushReady[s.id] ? `通知オン（${ST.pushReady[s.id]}台）` : '通知の設定なし'}</span><br>` : ''}<button type="button" class="btn sm" data-reset>パスワードを初期化</button><br><button type="button" class="btn ghost sm" data-active>${s.active ? '利用を止める' : '利用を再開'}</button></td>
  </tr>`;
}

// 長い1ページを4つに分ける。ほかの画面からは preset() で開くところを選ぶ
const VIEWS = [['day', '毎日の確認'], ['who', '学生と担当'], ['learn', '学習'], ['exp', '立替経費'], ['notice', 'お知らせ']];
// 切り替えでは描き直さない（打ちかけの文字を消さない）
function showView(v) {
  ST.view = v; msg('');
  document.querySelectorAll('#stRoot [data-stv]').forEach((d) => { d.hidden = d.dataset.stv !== v; });
  document.querySelectorAll('#stRoot [data-stview]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.stview === v));
  if (v === 'day') wkScroll();
  if (v === 'day' && ST.det && ST.det.sid === ST.taskSid) drawMap();
}
export function preset(v) { if (VIEWS.some(([k]) => k === v)) ST.view = v; }
function render() {
  mtKeep();
  const root = $('#stRoot');
  const pending = ST.subs.filter((x) => x.status === '未確認').length;
  // 見出しの数字：運営の確認を待っているもの
  const todo = { day: (ST.gaps || []).length + ST.trips.filter((x) => x.status === '申請中').length + (ST.oldAudio || []).length, learn: pending };
  const off = (k) => (ST.view === k ? '' : ' hidden');
  root.innerHTML = `
  <p class="fsum">学生<b>${ST.students.filter((s) => s.active).length}人</b>・学習キット<b>${ST.materials.length}件</b>・要点の提出<b>${ST.subs.length}件</b>（確認待ち ${pending}件）</p>
  <div class="stviews" role="group" aria-label="表示の切り替え">${VIEWS.map(([k, t]) => { const n = todo[k] || 0; return `<button type="button" class="chip" data-stview="${k}" aria-pressed="${ST.view === k}">${t}${n ? `<span class="badge">${n}</span>` : ''}</button>`; }).join('')}</div>
  <p class="note" id="stMsg" role="status"></p>
  <div data-stv="day"${off('day')}>
  ${reportsSec()}
  ${keepSec()}
  ${tripsSec()}
  ${tasksSec()}
  </div>
  <div data-stv="who"${off('who')}>
  <section class="stsec">
   <h2>ログイン番号の発行</h2>
   <form id="stNew" class="form">
    <div><label class="f" for="stNo">ログイン番号（学籍番号を元にする）</label><input id="stNo" required maxlength="20" inputmode="text" placeholder="例 2412345678"></div>
    <div><label class="f" for="stDisp">表示名（氏名は入れない）</label><input id="stDisp" maxlength="40" placeholder="例 学生A"></div>
    <div class="wide"><button class="btn primary">発行する</button> <span class="note" id="stNewMsg" role="status">初回用のパスワードは、発行した直後に1回だけ表示する。</span></div>
   </form>
  </section>
  <section class="stsec">
   <h2>学生と担当企業・帰国日・締切</h2>
   ${ST.students.length ? `<div class="tscroll"><table class="sttable"><thead><tr><th>ログイン番号・表示名</th><th>帰国日</th><th>担当企業</th><th>締切（アウトプット）</th><th>アカウント</th></tr></thead><tbody>${ST.students.map(studentRow).join('')}</tbody></table></div>` : '<p class="empty">まだ学生がいない。上で発行する。</p>'}
  </section>
  ${templateSec()}
  </div>
  <div data-stv="learn"${off('learn')}>
  <section class="stsec">
   <h2>前提知識の学習キット</h2>
   <p class="note">公式のページへのリンクと、運営が書いた要点だけを載せる（資料のPDFは写さない）。国を空にすると全員に出る。</p>
   <div class="tscroll"><table class="sttable"><thead><tr><th>国</th><th>題名・出典・リンク</th><th>要点（運営が書く）</th><th></th></tr></thead><tbody>
    ${ST.materials.map((m) => `<tr data-mid="${esc(m.id)}"><td><input class="mCountry" value="${esc(m.country)}" maxlength="20" aria-label="国"></td>
      <td><input class="mTitle" value="${esc(m.title)}" maxlength="120" aria-label="題名"><input class="mSource" value="${esc(m.source || '')}" maxlength="40" placeholder="出典 例 ジェトロ" aria-label="出典"><input class="mUrl" type="url" value="${esc(m.url || '')}" placeholder="https://" aria-label="リンク"></td>
      <td><textarea class="mSummary" rows="3" maxlength="2000" aria-label="要点">${esc(m.summary || '')}</textarea></td>
      <td><button type="button" class="btn sm" data-msave>保存</button><br><button type="button" class="btn ghost sm" data-mdel>消す</button></td></tr>`).join('')}
    <tr data-mid=""><td><input class="mCountry" maxlength="20" placeholder="例 タイ" aria-label="国"></td><td><input class="mTitle" maxlength="120" placeholder="題名" aria-label="題名"><input class="mSource" maxlength="40" placeholder="出典 例 ジェトロ" aria-label="出典"><input class="mUrl" type="url" placeholder="https://" aria-label="リンク"></td><td><textarea class="mSummary" rows="3" maxlength="2000" placeholder="学生に押さえてほしい要点" aria-label="要点"></textarea></td><td><button type="button" class="btn primary sm" data-msave>足す</button></td></tr>
   </tbody></table></div>
  </section>
  <section class="stsec">
   <h2>要点の提出（確認）</h2>
   ${ST.subs.length ? ST.subs.map((x) => { const s = stu(x.student_id) || {}; return `<article class="case subm" data-subid="${esc(x.id)}">
     <div class="org">${esc(s.display_name || '')}（${esc(s.login_no || '')}）｜${esc(x.country || '国なし')}｜${esc((x.created_at || '').slice(0, 10))}${x.masked ? '｜<span class="tag money">連絡先らしい文字を伏せた</span>' : ''}${x.audio_path ? '｜録音あり' : ''}</div>
     <p class="subbody">${esc(x.body)}</p>
     <div class="row"><select class="subSt" aria-label="確認の状況">${REVIEW.map((v) => `<option value=\"${v}\"${v === x.status ? ' selected' : ''}>${stName(v)}</option>`).join('')}</select>
      <input class="subNote" value="${esc(x.review_note || '')}" maxlength="1000" placeholder="再提出を依頼する理由（依頼するときは必須）" aria-label="再提出を依頼する理由">
      <button type="button" class="btn sm" data-subsave>保存</button></div></article>`; }).join('') : '<p class="empty">まだ提出は無い。</p>'}
  </section>
  </div>
  <div data-stv="exp"${off('exp')}><section class="stsec" id="exSec"></section></div>
  <div data-stv="notice"${off('notice')}><section class="stsec" id="ntSec"></section></div>`;
  if (ST.view === 'day' && ST.det && ST.det.sid === ST.taskSid) drawMap(); // 描き直すと地図の箱も作り直されるため
  if (ST.view === 'day') wkScroll();
  mountExpenses($('#exSec'), ST.ctx, { students: ST.students, projects: ST.projects });   // 立替経費（v53）
  mountNotices(ST.ctx, ST.projects, ST.companies);   // 企業からのお知らせ（v26）
}

// C-1 毎朝の活動報告：本日の報告済み・未報告と、学生ごとの一覧（録音を聞ける）
function reportsSec() {
  if (ST.repReady === false) return '<section class="stsec"><h2>毎朝の活動報告</h2><p class="empty">データベースの更新（v13）がまだ流れていない。</p></section>';
  const done = ST.todayRep.filter((x) => x.reported), yet = ST.todayRep.filter((x) => !x.reported);
  const name = (sid) => { const s = stu(sid) || {}; return `${s.display_name || '（表示名なし）'}（${s.login_no || ''}）`; };
  const list = ST.reports.filter((r) => !ST.repSid || r.student_id === ST.repSid).slice(0, ST.repSid ? 120 : 40);
  const week = ST.repMode === 'week';
  return `<section class="stsec" id="stRep">
   <h2>毎朝の活動報告</h2>
   <p class="note">日付は学生ごとの現地時間で区切る。録音は運営だけが聞ける（partner には出ない）。</p>
   ${(ST.gaps || []).length ? `<div class="repgap" role="alert"><p><b>2日以上 報告がない学生 ${ST.gaps.length}人</b>　体調・安全に変わりがないか、チャットや受入れ先を通じて確かめる。休みの日も「休み」と報告してもらう。</p>
     ${ST.gaps.map((x) => `<span class="tag ng">${esc(name(x.student_id))}　<span class="nb">最後の報告 ${esc(x.last_report)}</span><span class="nb">（${esc(x.missed_days)}日 報告なし）</span></span>`).join(' ')}</div>` : ''}
   <div class="reptoday">
    <div class="rt ${yet.length ? 'ng' : 'ok'}"><p class="f">本日まだ報告していない<b>${yet.length}人</b></p>${yet.map((x) => `<span class="tag">${esc(name(x.student_id))}</span>`).join(' ') || '<span class="note">全員が報告済み</span>'}</div>
    <div class="rt ok"><p class="f">本日報告済み<b>${done.length}人</b></p>${done.map((x) => `<span class="tag">${esc(name(x.student_id))}</span>`).join(' ') || '<span class="note">まだいない</span>'}</div>
   </div>
   ${ST.remind ? remindHtml(ST.remind, ST.pushReady || {}, name, ST.rmAsk) : ''}
   <div class="repmode" role="group" aria-label="報告の見かた">${[['week', '週の表'], ['month', '1か月の要約'], ['list', '一覧']].map(([k, t]) => `<button type="button" class="chip" data-repmode="${k}" aria-pressed="${ST.repMode === k}">${t}</button>`).join('')}</div>
   ${week ? weekHtml() : ST.repMode === 'month' ? monthHtml() : `<div class="repfil"><label class="f" for="repSid">学生</label><select id="repSid"><option value="">すべての学生（新しい${list.length}件）</option>${ST.students.map((s) => `<option value="${esc(s.id)}"${s.id === ST.repSid ? ' selected' : ''}>${esc(name(s.id))}</option>`).join('')}</select></div>
   ${list.length ? list.map((r) => `<article class="case rep" data-repid="${esc(r.id)}">
     <div class="org">${esc(name(r.student_id))}｜${esc(r.report_date)}${r.is_off ? '｜<span class="tag">休み</span>' : ''}｜${esc(r.transcribed_by || '録音だけ')}${lateNote(r) ? `｜${esc(lateNote(r))}` : ''}${r.masked ? '｜<span class="tag money">連絡先らしい文字を伏せた</span>' : ''}</div>
     <p class="subbody">${esc(r.body || '（文字なし）')}</p>
     ${r.audio_path ? `<div class="repplay"><button type="button" class="btn sm" data-play="${esc(r.audio_path)}">録音を聞く${r.audio_seconds ? `（${Math.floor(r.audio_seconds / 60)}:${String(r.audio_seconds % 60).padStart(2, '0')}）` : ''}</button></div>` : ''}
    </article>`).join('') : '<p class="empty">まだ報告は無い。</p>'}`}
  </section>`;
}
// 週の表：縦に学生・横に曜日。マスを押すと全文と録音が開く（計算は report_week.js）
const repToday = (sid) => (ST.todayRep.find((x) => x.student_id === sid) || {}).local_date || today();
const curWeek = () => monday(ST.todayRep.map((x) => x.local_date).sort().pop() || today());
const co = (sid) => ST.links.filter((l) => l.student_id === sid).map((l) => (ST.projects.find((p) => p.id === l.project_id) || {}).client_name).filter(Boolean);
function weekHtml() {
  const from = ST.repFrom || (ST.repFrom = curWeek()); const now = from === curWeek(); const days = weekDays(from); const jp = (d) => `${Number(d.slice(0, 4))}年${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
  const nav = `<div class="wknav"><b>${jp(from)}（月）〜 ${jp(days[6].day)}（日）</b><span class="wkbtn"><button type="button" class="btn sm" data-wk="-7" aria-label="前の週">‹ 前の週</button><button type="button" class="btn sm" data-wk="0"${now ? ' disabled' : ''}>今週</button><button type="button" class="btn sm" data-wk="7"${now ? ' disabled' : ''} aria-label="次の週">次の週 ›</button></span></div>`;
  if (!ST.repWk[from]) return `${nav}<p class="empty">${esc(ST.repErr || '読み込んでいる…')}</p>`;
  const w = weekRows({ students: ST.students, reports: ST.repWk[from], trips: ST.trips, deadlines: ST.deadlines, hasProject: (sid) => ST.links.some((l) => l.student_id === sid), from, todayOf: repToday });
  const T = { miss: '報告なし', yet: 'まだ', off: '休み' };
  const cell = (r, c) => {
    const tags = [...c.trips.map((t) => `<span class="wt trip" title="${esc(t.purpose || '')}">出張 ${esc(t.destination)}${t.status === '承認' ? '' : '（申請中）'}</span>`), ...c.due.map((d) => `<span class="wt due">締切 ${esc(d.title)}</span>`), ...(c.back ? ['<span class="wt back">帰国日</span>'] : [])].join('');
    const p = c.report; const lbl = `${r.s.display_name || r.s.login_no} ${md(c.day)}`;
    const body = p ? `<button type="button" class="wc ${c.state}" data-wcell="${esc(p.id)}" aria-label="${esc(lbl)}の報告を開く">${p.audio_path ? '<i class="rec" title="録音あり">録音</i>' : ''}${c.state === 'off' ? '<b>休み</b>' : `<span>${esc(p.body || '（録音だけ）')}</span>`}</button>` : T[c.state] ? `<span class="wn ${c.state}">${T[c.state]}</span>` : '';
    return `<td class="${c.today ? 'now' : ''} st-${c.state}">${tags}${body}</td>`;
  };
  const row = (r) => `<tr><th scope="row"><b>${esc(r.s.display_name || '（表示名なし）')}</b><small>${esc(r.s.login_no || '')}</small>${co(r.s.id).map((x) => `<small class="wco">${esc(x)}</small>`).join('')}${r.due ? `<small class="wcnt${r.done < r.due ? ' ng' : ''}">報告 ${r.done}／${r.due}日</small>` : ''}<button type="button" class="linkish" data-msid="${esc(r.s.id)}">面談の準備</button> <button type="button" class="linkish" data-wsid="${esc(r.s.id)}">一覧で読む</button></th>${r.cells.map((c) => cell(r, c)).join('')}</tr>`;
  const t0 = ST.todayRep.map((x) => x.local_date).sort().pop() || today();
  const table = (rows) => `<div class="tscroll wkwrap"><table class="wktable"><thead><tr><th scope="col">学生</th>${days.map((d, i) => `<th scope="col" class="${i === 5 ? 'sat' : i === 6 ? 'sun' : ''}${now && d.day === t0 ? ' now' : ''}">${md(d.day)}（${d.wd}）</th>`).join('')}</tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>`;
  return `${nav}${w.rows.length ? table(w.rows) : '<p class="empty">この週に出す学生がいない。</p>'}
   ${w.rest.length ? `<details class="wkrest"><summary>担当企業がなく、この週の報告もない学生（${w.rest.length}人）</summary><p>${w.rest.map((r) => `<span class="tag">${esc(r.s.display_name || r.s.login_no)}</span>`).join(' ')}</p></details>` : ''}
   <p class="note wkleg"><span><span class="wn miss">報告なし</span>過ぎた日に報告がない</span><span><span class="wn yet">まだ</span>今日の分がまだ</span><span><span class="wt trip">出張</span><span class="wt due">締切</span>予定</span><span>マスを押すと全文が開く</span></p>`;
}
// 1か月の要約：面談の前の30分で読む（計算は student_month.js）
async function saveRemind(on, hour) {
  let err = ''; try { await db.setRemind(on, hour); } catch (e) { err = '変えられなかった：' + e.message; }
  paintReports(); const m = document.getElementById('rmMsg'); if (m && err) { m.hidden = false; m.textContent = err; }
}
const MN = { sid: '', back: 0, key: '', data: null, err: '' };
const MT = { sid: '', data: null, open: false, draft: null, formOpen: false, formDraft: null, msg: '' };   // 面談の記録。学生を替えると打ちかけは消える
const mtSec = () => (MT.sid === MN.sid && MT.data ? meetingsHtml({ ...MT.data, ...MT, today: repToday(MN.sid) }) : MT.sid === MN.sid && MT.msg ? `<p class="note">${esc(MT.msg)}</p>` : '');
const mtKeep = () => { const b = $('#mtBox'); if (!b || b.dataset.sid !== MT.sid) return; const d = readDraft(b); MT.formOpen = d.formOpen; MT.formDraft = d.formDraft; if (d.draft) MT.draft = d.draft; };
async function onMeeting(t) {
  mtKeep(); MT.msg = ''; const sid = MT.sid; const td = repToday(sid);
  const done = async (ok) => { const d = await db.loadMeetings(sid); if (MT.sid === sid) { MT.data = d; MT.msg = ok; } };
  t.disabled = true;
  try {
    if (t.dataset.mtdone) { const [id, i] = t.dataset.mtdone.split(':'); const m = MT.data.rows.find((x) => x.id === id); await db.setActions(id, m.actions.map((x, k) => (k === Number(i) ? { ...x, done: true } : x))); await done('約束を「済み」にした。'); }
    else if (t.dataset.mt === 'open') { MT.open = true; MT.draft ||= emptyDraft(td); }
    else if (t.dataset.mt === 'close') MT.open = false;   // 打ちかけは残し、もう一度開くと続きから書ける
    else if (t.dataset.mt === 'row') MT.draft.a.push({ who: '学生', what: '', due: '' });
    else if (t.dataset.mt === 'save') { const { row, err } = buildMeeting(sid, MT.draft, formItems(MT.data.form), td); if (err.length) MT.msg = err.join('。') + '。'; else { await db.addMeeting(row); if (MT.sid === sid) { MT.open = false; MT.draft = null; } await done('面談を残した。'); } }
    else if (t.dataset.mt === 'form') { const { items, err } = parseForm(MT.formDraft); if (err.length) MT.msg = err.join('。') + '。'; else { await db.addForm(items); MT.formDraft = null; MT.formOpen = false; if (MT.draft) MT.draft.t = []; await done(`型を入れた（${items.length}項目）。次の記録からこの順に並ぶ。`); } }
  } catch (e) { MT.msg = '残せなかった：' + e.message; }
  paintReports(false);
}
const monthStudents = () => ST.students.filter((s) => s.active !== false).sort((a, b) => co(b.id).length - co(a.id).length);
const monthNow = () => { const s = stu(MN.sid); const t = repToday(MN.sid); const r = monthRange(t, MN.back); return s && MN.data ? monthSummary({ student: s, ...MN.data, trips: ST.trips, deadlines: ST.deadlines, progress: MN.back ? null : ST.progress.find((x) => x.student_id === s.id) || null, ...r, today: t }) : null; };
function monthHtml() {
  const list = monthStudents(); if (!list.length) return '<p class="empty">まだ学生がいない。</p>';
  const r = monthRange(repToday(MN.sid), MN.back); const m = MN.key === `${MN.sid}|${r.from}` ? monthNow() : null;
  const pick = `<div class="mnbar"><label class="f" for="mnSid">学生</label><select id="mnSid">${list.map((s) => `<option value="${esc(s.id)}"${s.id === MN.sid ? ' selected' : ''}>${esc(s.display_name || s.login_no)}${co(s.id).length ? `（${esc(co(s.id).join('・'))}）` : ''}</option>`).join('')}</select><span class="wkbtn"><button type="button" class="btn sm" data-mnb="1">‹ 前の30日</button><button type="button" class="btn sm" data-mnb="-1"${MN.back ? '' : ' disabled'}>次の30日 ›</button></span></div>`;
  if (!m) return `${pick}<p class="empty">${esc(MN.err || '読み込んでいる…')}</p>`;
  const tile = (n, l, sub, bad) => `<div class="mnt${bad ? ' ng' : ''}"><span>${l}</span><b>${n}</b><small>${sub}</small></div>`;
  const form = MT.sid === MN.sid && MT.data?.form?.items?.length ? MT.data.form.items : null;
  const ask = [...(MN.back || MT.sid !== MN.sid || !MT.data ? [] : askFrom(MT.data.rows, repToday(MN.sid))), ...m.ask];
  const kinds = Object.entries(m.kinds).map(([k, v]) => `${esc(k)} ${v}`).join('・');
  return `${pick}
   <div class="mnhead"><h3>${esc(m.s.display_name || m.s.login_no)}　${md(m.from)}〜${md(m.to)}</h3><button type="button" class="btn sm primary" data-mncopy>面談のメモに貼る文をコピー</button></div>
   <div class="mntiles">${tile(`${m.rep + m.off}<i>／${m.due}日</i>`, '報告した日', m.due ? `うち休み ${m.off}日` : 'この期間は対象の日がない')}${tile(`${m.miss}<i>日</i>`, '報告がない日', m.gaps.length ? m.gaps.slice(-3).map((g) => (g.n > 1 ? `${md(g.from)}〜${md(g.to)}` : md(g.from))).join('・') : 'なし', m.miss >= 2)}${tile(`${m.total}<i>件</i>`, '調査の記録', kinds || 'この期間はなし', m.rep >= 5 && !m.field)}${tile(m.left == null ? '—' : m.left < 0 ? '帰国済み' : `${m.left}<i>日</i>`, '帰国まで', m.next ? `次の締切 ${md(m.next.due_on)} ${esc(m.next.title)}` : '次の締切なし', m.left != null && m.left >= 0 && m.left <= 30)}</div>
   ${m.wait || m.back || m.loose ? `<p class="note">確認を待っている記録 ${m.wait}件・再提出 ${m.back}件・課題が付いていない記録 ${m.loose}件</p>` : ''}
   <div class="mncols"><section><h4>聞くこと</h4><ul class="mnask">${ask.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
     ${m.worry.length ? `<h4>気になる言葉がある報告</h4><ul class="mnw">${m.worry.map((w) => `<li><b>${md(w.day)}</b>${esc(w.text)}</li>`).join('')}</ul><p class="note">言葉で拾っただけなので、前後は「一覧」で読む。</p>` : ''}</section>
    <section><h4>${form ? '面談の型' : '面談の進め方（30分の目安）'}</h4><ol class="mnflow">${(form ? form.map((x) => [x.h, x.q]) : FLOW).map(([a, b]) => `<li><b>${esc(a)}</b>${esc(b)}</li>`).join('')}</ol></section></div>
   ${mtSec()}
   <h4>報告の抜き出し（1日1文・新しい週から）</h4>
   <div class="mnweeks">${m.weeks.map((w, i) => `<details${i < 2 ? ' open' : ''}><summary>${md(w.from)}〜${md(w.to)}<small>報告 ${w.rep}・休み ${w.off}・なし ${w.miss}</small></summary>${w.lines.length ? `<ul>${w.lines.map((l) => `<li><b>${md(l.day)}</b>${esc(l.text)}</li>`).join('')}</ul>` : '<p class="note">この週の報告はない。</p>'}</details>`).join('')}</div>`;
}
async function openMonth(sid = MN.sid, back = MN.back) {
  const list = monthStudents(); if (!list.some((s) => s.id === sid)) sid = list[0]?.id || '';
  MN.sid = sid; MN.back = Math.max(0, back); MN.err = ''; const r = monthRange(repToday(sid), MN.back); const key = `${sid}|${r.from}`;
  if (MN.key !== key) MN.data = null; paintReports(); if (!sid || MN.key === key) return;
  if (MT.sid !== sid) Object.assign(MT, { sid, data: null, open: false, draft: null, formOpen: false, formDraft: null, msg: '' });
  try { const g = await db.loadMeetings(sid); if (MT.sid === sid) MT.data = g; } catch (err) { if (MT.sid === sid) MT.msg = '面談の記録を読み込めなかった：' + err.message; }
  try { const d = await db.loadMonth(sid, r.from, r.to); if (MN.sid !== sid || `${sid}|${monthRange(repToday(sid), MN.back).from}` !== key) return; MN.data = d; MN.key = key; } catch (err) { MN.err = '読み込めなかった：' + err.message; }
  if (ST.repMode === 'month') paintReports();
}
// 週の表だけを描き直す（ほかの欄の打ちかけの文字を消さない）
function paintReports(keep = true) { const el = $('#stRep'); if (el) { if (keep) mtKeep(); el.outerHTML = reportsSec(); wkScroll(); } }
// スマホでは今日の列が見えるところまで横に動かす
function wkScroll() { const box = $('.wkwrap'); const th = box?.querySelector('thead th.now'); const first = box?.querySelector('thead th'); if (box && th && box.scrollWidth > box.clientWidth) box.scrollLeft = th.offsetLeft - first.offsetWidth - 4; }
async function openWeek(from) {
  ST.repFrom = from; ST.repErr = ''; paintReports(); if (ST.repWk[from]) return;
  try { await db.loadWeek(from); } catch (err) { ST.repErr = '読み込めなかった：' + err.message; }
  if (ST.repFrom === from) paintReports();
}
// 電波が無い所で書かれ、あとから届いた報告（v51 の written_at が入っている）。書いた日と届いた日が違うと分かるように出す
const lateNote = (r) => (r.written_at ? `あとから届いた（${new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(r.created_at))} 日本時間）` : '');
// 1日の報告の全文。前の日・次の日の報告へ移れる（同じ学生・この週の中）
function openReport(id) {
  const list = ST.repWk[ST.repFrom] || []; const r = list.find((x) => x.id === id); if (!r) return;
  const s = stu(r.student_id) || {}; const mine = list.filter((x) => x.student_id === r.student_id).sort((a, b) => a.report_date.localeCompare(b.report_date)); const i = mine.indexOf(r);
  let d = $('#dRep'); if (!d) { d = document.createElement('dialog'); d.id = 'dRep'; d.setAttribute('aria-label', '活動報告'); document.body.appendChild(d);
    d.addEventListener('click', async (e) => { const go = e.target.closest('[data-rgo]'); if (go) { openReport(go.dataset.rgo); return; } if (e.target.closest('[data-rx]')) { d.querySelectorAll('audio').forEach((a) => a.pause()); d.close(); return; } if (e.target.dataset.play) playAudio(e.target); }); }
  const wd = weekDays(ST.repFrom).find((x) => x.day === r.report_date)?.wd || '';
  d.innerHTML = `<div class="dhead"><h2>${esc(s.display_name || s.login_no || '')}　${md(r.report_date)}（${wd}）</h2><button type="button" class="btn" data-rx aria-label="閉じる">×</button></div>
   <p class="note">${esc([co(r.student_id).join('・'), r.is_off ? '休み' : '', r.transcribed_by || '録音だけ', lateNote(r), r.masked ? '連絡先らしい文字を伏せた' : ''].filter(Boolean).join('｜'))}</p>
   <p class="subbody repfull">${esc(r.body || '（文字なし）')}</p>
   ${r.audio_path ? `<div class="repplay"><button type="button" class="btn sm" data-play="${esc(r.audio_path)}">録音を聞く</button></div>` : ''}
   <div class="row dfoot"><button type="button" class="btn sm" ${mine[i - 1] ? `data-rgo="${esc(mine[i - 1].id)}"` : 'disabled'}>‹ 前の報告</button><button type="button" class="btn sm" ${mine[i + 1] ? `data-rgo="${esc(mine[i + 1].id)}"` : 'disabled'}>次の報告 ›</button></div>`;
  if (!d.open) d.showModal();
}
async function playAudio(t) {
  const box = t.closest('.repplay');
  try { const url = await db.audioUrl(t.dataset.play); box.innerHTML = `<audio controls autoplay src="${esc(url)}"></audio>`; }
  catch (err) { box.insertAdjacentHTML('beforeend', `<span class="note">聞けなかった：${esc(err.message)}</span>`); }
}

// C-2 遅れ・C-3 調査課題の確認・C-7 学生の記録（録音・写真・位置）
const fmtTime = (iso) => { try { return new Date(iso).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
function tasksSec() {
  if (ST.taskReady === false) return '<section class="stsec"><h2>調査課題と記録</h2><p class="empty">データベースの更新（v14）がまだ流れていない。</p></section>';
  const name = (sid) => { const s = stu(sid) || {}; return `${s.display_name || '（表示名なし）'}（${s.login_no || ''}）`; };
  const late = ST.progress.filter((x) => x.late);
  const D = ST.det && ST.det.sid === ST.taskSid ? ST.det : null;
  return `<section class="stsec" id="stTask">
   <h2>調査課題と記録</h2>
   ${late.length ? `<p class="late"><b>遅れ ${late.length}人：</b>${late.map((x) => `${esc(name(x.student_id))}（締切まで${x.days_left}日・残り${x.remaining}件）`).join('、')}<br><span class="note">締切までの日数が、残りの課題1つあたり3日を切ったら「遅れ」にする。</span></p>` : ''}
   ${ST.progress.length ? `<div class="tscroll"><table class="sttable"><thead><tr><th>学生</th><th>確認済み／残り</th><th>いまの課題</th><th>次の締切</th><th></th></tr></thead><tbody>
    ${ST.progress.map((x) => `<tr${x.student_id === ST.taskSid ? ' class="sel"' : ''}><td>${esc(name(x.student_id))}${x.late ? ' <span class="tag warn">遅れ</span>' : ''}</td><td>${x.done}／${x.remaining}</td><td>${esc(x.current_kind || '—')}${x.current_status ? `（${esc(stName(x.current_status))}）` : ''}</td><td>${x.next_due ? `${md(x.next_due)}（あと${x.days_left}日）` : '<span class="note">未登録</span>'}</td><td><button type="button" class="btn sm" data-taskstu="${esc(x.student_id)}">課題と記録を見る</button></td></tr>`).join('')}
   </tbody></table></div>` : '<p class="empty">学生がいない。</p>'}
   ${D ? detailHtml(D, name(D.sid)) : ''}
  </section>`;
}
// 聞き取りの録音：消す期限（相手に伝えた期間）と、消すボタン（2回押すと消える）。文字にした発言は残る
const delAudio = (p, who = '') => { const u = keepUntil(p.captured_at); return `<p class="note" data-delrow>${who}録音を消す期限：<b>${esc(u || '日付なし')}</b>${u && u < today() ? '（過ぎている）' : ''} <button type="button" class="btn sm ghost" data-delaud="${esc(p.id)}" data-path="${esc(p.audio_path)}">録音を消す</button></p>`; };
function keepSec() {
  if (!ST.oldAudio?.length) return '';
  return `<section class="stsec" id="stKeep"><h2>消す期限を過ぎた録音（${ST.oldAudio.length}件）</h2><p class="note">聞き取りの相手に「録音は1年以内に消す」と伝えている。文字にした発言は残る。</p>${ST.oldAudio.map((p) => delAudio(p, `${esc(stu(p.student_id)?.display_name || '（表示名なし）')}・${esc(String(p.captured_at || '').slice(0, 10))}の録音。`)).join('')}</section>`;
}
function detailHtml(D, who) {
  const pv = (table, id) => D.priv.find((p) => p.record_table === table && p.record_id === id);
  const loc = (p) => (p && p.lat != null ? `<span class="note">位置 ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}${p.accuracy_m ? `（±${Math.round(p.accuracy_m)}m）` : ''}</span>` : '');
  // 課題名（どの課題に付いた記録か）。資料・見本の写真は findings の先頭の印で分かる
  const taskName = (key) => { const t = D.tasks.find((x) => x.task_key === key); return t ? `${t.kind}${t.target ? `（${t.target}）` : ''}` : ''; };
  const MARK = '【資料・見本の写真】';
  // 「要確認」の印（No.195）：この学生の記録の中で、書きまちがい・二重かもしれないもの
  const al = alertMap({ records: D.records, obs: D.photos, today: new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10) }); const alP = (id) => (al.has(id) ? `<p class="qal"><b>要確認</b>${esc(al.get(id).map((x) => `${x.label}（${x.how}）`).join('／'))}</p>` : '');
  const items = [...D.records.map((r) => ({ t: 'r', at: r.created_at, r, p: pv('research_records', r.id) })), ...D.photos.map((o) => ({ t: 'o', at: o.created_at || o.captured_at, o, p: pv('field_observations', o.id) }))].sort((a, b) => (b.at || '').localeCompare(a.at || ''));
  const days = [...new Set(D.priv.filter((p) => p.lat != null).map((p) => p.local_date))].sort().reverse();
  if (!ST.mapDay || !days.includes(ST.mapDay)) ST.mapDay = days[0] || '';
  return `<div class="tdetail">
   <h3>${esc(who)}の調査課題</h3>
   <ol class="tlist">${D.tasks.map((t) => `<li class="${t.is_current ? 'cur' : ''}" data-tkey="${esc(t.task_key)}"><span class="tag ${t.status === '確認済み' ? 'ok' : t.status === '差し戻し' ? 'ng' : t.status === '提出済み' ? 'money' : ''}">${esc(stName(t.status))}</span> <b>${esc(t.kind)}</b>${t.target ? `（${esc(t.target)}）` : ''}${t.client_name ? `｜${esc(t.client_name)}` : ''} <span class="note">記録 ${t.record_count}／目標 ${t.goal}</span>
     ${t.status === '提出済み' && t.task_key !== 'learning' ? `<div class="row"><button type="button" class="btn primary sm" data-tok>確認済みにする（次の課題を開く）</button><input class="tNote" maxlength="1000" placeholder="再提出を依頼する理由（依頼するときは必須）" aria-label="再提出を依頼する理由"><button type="button" class="btn sm" data-tng>再提出を依頼する</button></div>` : ''}
     ${t.status === '提出済み' && t.task_key === 'learning' ? '<span class="note">（下の「要点の提出（確認）」で確認する）</span>' : ''}</li>`).join('')}</ol>
   <h3>位置の地図（記録した時点の位置。運営だけ）</h3>
   ${days.length ? `<div class="repfil"><label class="f" for="mapDay">日付</label><select id="mapDay">${days.map((d) => `<option${d === ST.mapDay ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select><span class="note">${D.priv.filter((p) => p.local_date === ST.mapDay && p.lat != null).length}件</span></div><div id="stMap" class="stmap" role="img" aria-label="記録した位置の地図"></div>` : '<p class="empty">位置の付いた記録はまだ無い。</p>'}
   <h3>記録（${items.length}件）</h3>
   ${items.length ? items.map((x) => x.t === 'r' ? `<article class="case rec" data-recid="${esc(x.r.id)}">
      <div class="org"><span class="tag ${x.r.status === '確認済み' ? 'ok' : x.r.status === '差し戻し' ? 'ng' : ''}">${esc(stName(x.r.status))}</span> <b>${esc(x.r.kind)}${String(x.r.findings || '').startsWith(MARK) ? '・資料・見本の写真' : ''}</b>｜${esc(fmtTime(x.at))}${taskName(x.r.plan_item_id) ? `｜課題：${esc(taskName(x.r.plan_item_id))}` : ''}${x.r.respondent ? `｜相手：${esc(x.r.respondent)}` : ''} ${loc(x.p)}</div>
      ${x.r.quotes ? `<p class="subbody"><span class="note">発言：</span>${esc(x.r.quotes)}</p>` : ''}${String(x.r.findings || '').replace(MARK, '').trim() ? `<p class="subbody">${esc(String(x.r.findings).replace(MARK, '').trim())}</p>` : ''}${alP(x.r.id)}
      ${consentLabel(x.r) ? `<p class="note">相手：${consentLabel(x.r)}</p>` : x.p?.audio_path ? '<p class="note">相手への説明と了解の記録が無い録音。</p>' : ''}
      ${x.p?.audio_path ? `<div class="repplay"><button type="button" class="btn sm" data-aud="${esc(x.p.audio_path)}">録音を聞く</button></div>${delAudio(x.p)}` : ''}
      ${x.p?.photo_paths?.length ? `<div class="photos"><button type="button" class="btn sm" data-pho="${esc(x.p.photo_paths.join('|'))}">写真を見る（${x.p.photo_paths.length}枚）</button></div>` : ''}
      <div class="row"><select class="rSt" aria-label="確認の状況">${REVIEW.map((v) => `<option value=\"${v}\"${v === x.r.status ? ' selected' : ''}>${stName(v)}</option>`).join('')}</select><input class="rNote" value="${esc(x.r.review_note || '')}" maxlength="1000" placeholder="再提出を依頼する理由（依頼するときは必須）" aria-label="再提出を依頼する理由"><button type="button" class="btn sm" data-rsave>保存</button></div>
     </article>` : `<article class="case rec" data-obsid="${esc(x.o.id)}">
      <div class="org"><span class="tag ${(x.o.review_status || '未確認') === '確認済み' ? 'ok' : x.o.review_status === '差し戻し' ? 'ng' : ''}">${esc(stName(x.o.review_status || '未確認'))}</span> <b>現地の写真</b>｜${esc(fmtTime(x.at))}${taskName(x.o.plan_item_id) ? `｜課題：${esc(taskName(x.o.plan_item_id))}` : ''} ${loc(x.p)}</div>
      <p class="subbody">${esc([x.o.product_name, x.o.brand, x.o.price != null ? `${x.o.price} ${x.o.currency || ''}` : '', x.o.importer_name ? `輸入者：${x.o.importer_name}` : '', x.o.note].filter(Boolean).join('｜') || '（読み取りなし）')}</p>${alP(x.o.id)}
      ${x.p?.photo_paths?.length ? `<div class="photos"><button type="button" class="btn sm" data-pho="${esc(x.p.photo_paths.join('|'))}">写真を見る（${x.p.photo_paths.length}枚）</button></div>` : ''}
      ${ST.photoReview === false ? '' : `<div class="row"><select class="pSt" aria-label="確認の状況">${REVIEW.map((v) => `<option value=\"${v}\"${v === (x.o.review_status || '未確認') ? ' selected' : ''}>${stName(v)}</option>`).join('')}</select><input class="pNote" value="${esc(x.o.review_note || '')}" maxlength="1000" placeholder="再提出を依頼する理由（依頼するときは必須）" aria-label="再提出を依頼する理由"><button type="button" class="btn sm" data-psave>保存</button></div>`}
     </article>`).join('') : '<p class="empty">まだ記録は無い。</p>'}
  </div>`;
}
// C-4 出張申請（承認・差し戻し）
function tripsSec() {
  if (ST.tripReady === false) return '<section class="stsec"><h2>出張申請</h2><p class="empty">データベースの更新（v15）がまだ流れていない。</p></section>';
  const name = (sid) => { const s = stu(sid) || {}; return `${s.display_name || '（表示名なし）'}（${s.login_no || ''}）`; };
  const money = (n, c) => `${Number(n || 0).toLocaleString('ja-JP')} ${c || ''}`;
  const order = { 申請中: 0, 差し戻し: 1, 承認: 2 };
  const list = [...ST.trips].sort((a, b) => order[a.status] - order[b.status] || (b.created_at || '').localeCompare(a.created_at || '')).slice(0, 60);
  const pending = ST.trips.filter((t) => t.status === '申請中').length;
  return `<section class="stsec" id="stTrip">
   <h2>出張申請${pending ? ` <span class="tag warn">確認待ち ${pending}件</span>` : ''}</h2>
   <p class="note">学生が朝の報告で話した内容から作った申請。承認すると、出張の日に学生が入れた記録がこの申請に付く。行き先・日付は学生の位置にあたるので、運営だけが見る。書式は仮（正式な書式が届いたら差し替える）。</p>
   ${list.length ? list.map((t) => `<article class="case trip" data-tripid="${esc(t.id)}">
     <div class="org"><span class="tag ${t.status === '承認' ? 'ok' : t.status === '差し戻し' ? 'ng' : 'money'}">${esc(stName(t.status))}</span> ${esc(name(t.student_id))}｜申請 ${esc((t.created_at || '').slice(0, 10))}${t.status === '承認' ? `｜付いた記録 ${ST.tripLinks[t.id] || 0}件` : ''}</div>
     <dl class="tripdl"><dt>行き先</dt><dd>${esc(t.destination)}</dd><dt>日付</dt><dd>${esc(t.trip_date)}${t.trip_date_end && t.trip_date_end !== t.trip_date ? `〜${esc(t.trip_date_end)}` : ''}</dd>
      <dt>費用</dt><dd>${(t.costs || []).map((c) => `${esc(c.item)} ${esc(money(c.amount, t.currency))}`).join('、') || '（内訳なし）'}／合計 <b>${esc(money(t.total, t.currency))}</b></dd>
      <dt>目的</dt><dd>${esc(t.purpose)}</dd><dt>進む課題</dt><dd>${esc(t.task_label || '—')}</dd></dl>
     ${t.status === '差し戻し' && t.review_note ? `<p class="note">再提出を依頼した理由：${esc(t.review_note)}</p>` : ''}
     ${t.status === '申請中' ? `<div class="row"><button type="button" class="btn primary sm" data-tripok>承認する</button><input class="tripNote" maxlength="1000" placeholder="再提出を依頼する理由（依頼するときは必須）" aria-label="再提出を依頼する理由"><button type="button" class="btn sm" data-tripng>再提出を依頼する</button></div>` : ''}
    </article>`).join('') : '<p class="empty">まだ申請は無い。</p>'}
  </section>`;
}
function templateSec() {
  if (ST.taskReady === false) return '';
  return `<section class="stsec">
   <h2>標準の調査計画（設定）</h2>
   <p class="note">担当企業の調査計画が空のとき「標準の調査計画を入れる」で写す中身。目標件数と中身はここで変えられる（写したあとの計画は、参加企業の画面で企業ごとに直す）。課題は 前提知識 → 机上調査 → （店頭調査・聞き取りは「順」の小さい順）→ まとめ の順に開く。「順」を変えると、これから写す計画の順番が変わる（もう写した企業の計画は、参加企業の画面で直す）。</p>
   <div class="tscroll"><table class="sttable"><thead><tr><th>種類</th><th>相手</th><th>調べること</th><th>目標件数</th><th>順</th><th></th></tr></thead><tbody>
    ${[...ST.template, { id: '' }].map((t) => `<tr data-ptid="${esc(t.id)}"><td><select class="ptKind" aria-label="種類">${PKINDS.map((k) => `<option${k === (t.kind || '机上調査') ? ' selected' : ''}>${k}</option>`).join('')}</select></td>
     <td><input class="ptTarget" value="${esc(t.target || '')}" maxlength="40" aria-label="相手"></td><td><input class="ptTopic" value="${esc(t.topic || '')}" maxlength="200" aria-label="調べること"></td>
     <td><input class="ptGoal" type="number" min="0" max="100" value="${esc(t.goal ?? 1)}" aria-label="目標件数"></td><td><input class="ptSort" type="number" value="${esc(t.sort ?? (ST.template.length + 1) * 10)}" aria-label="順"></td>
     <td>${t.id ? '<button type="button" class="btn sm" data-ptsave>保存</button> <button type="button" class="btn ghost sm" data-ptdel>消す</button>' : '<button type="button" class="btn primary sm" data-ptsave>足す</button>'}</td></tr>`).join('')}
   </tbody></table></div>
  </section>`;
}
// 地図（Leaflet と OpenStreetMap。開いたときだけ読み込む）
let leafletP = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (!leafletP) leafletP = new Promise((res, rej) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; js.onload = () => res(window.L); js.onerror = () => rej(new Error('地図を読み込めなかった')); document.head.appendChild(js);
  });
  return leafletP;
}
async function drawMap() {
  const el = $('#stMap'); const D = ST.det; if (!el || !D) return;
  const pts = D.priv.filter((p) => p.local_date === ST.mapDay && p.lat != null).sort((a, b) => a.captured_at.localeCompare(b.captured_at));
  try {
    const L = await loadLeaflet();
    if (ST.map) { ST.map.remove(); ST.map = null; }
    const map = L.map(el); ST.map = map;
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
    const label = (p) => { const r = p.record_table === 'research_records' ? D.records.find((x) => x.id === p.record_id) : null; return `${esc(r ? r.kind : '現地の写真')}・${esc(fmtTime(p.captured_at))}`; };
    const ll = pts.map((p) => [p.lat, p.lng]);
    pts.forEach((p, i) => L.marker([p.lat, p.lng], { title: `${i + 1}` }).addTo(map).bindPopup(`${i + 1}. ${label(p)}`));
    if (ll.length > 1) L.polyline(ll, { weight: 2, dashArray: '4 6' }).addTo(map);
    if (ll.length) map.fitBounds(L.latLngBounds(ll).pad(0.3), { maxZoom: 16 }); else map.setView([13.75, 100.5], 11);
  } catch (err) { el.innerHTML = `<p class="note">${esc(err.message)}。位置：${pts.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join(' ／ ')}</p>`; }
}

function msg(t, id = '#stMsg') { const el = $(id); if (el) el.textContent = t; }

function showCredentials(r) {
  let d = $('#dStCred');
  if (!d) { d = document.createElement('dialog'); d.id = 'dStCred'; d.setAttribute('aria-label', '初回用のパスワード'); document.body.appendChild(d); }
  d.innerHTML = `<form method="dialog"><h2 style="font-size:20px">学生に渡す内容</h2>
   <p class="note warn">この画面を閉じると、パスワードはもう表示されない。学生に渡したら閉じる。</p>
   <dl class="cred"><dt>アプリ</dt><dd>CrossBorder 調査アプリ<br><span class="note">${esc(studentApp())}</span></dd><dt>ログイン番号</dt><dd><b>${esc(r.login_no)}</b></dd><dt>初回用のパスワード</dt><dd><b class="pw">${esc(r.temp_password)}</b></dd></dl>
   <p class="note">学生は最初に入ったとき、自分のパスワードを決める（決めるまで先へ進めない）。</p>
   <div class="row"><button class="btn primary" value="ok">閉じる</button></div></form>`;
  d.showModal();
}

async function onClick(e) {
  const t = e.target;
  const tr = t.closest('tr[data-sid]'); const sid = tr?.dataset.sid;
  const vw = t.closest('[data-stview]'); if (vw) { showView(vw.dataset.stview); return; }
  try {
    if (t.dataset.play) { await playAudio(t); return; }
    const rk = t.closest('[data-rm]'); if (rk) { const k = rk.dataset.rm;
      if (k === 'copy') { try { await navigator.clipboard.writeText(setupText(new URL('student/', location.href.split('#')[0]).href)); rk.textContent = 'コピーした'; } catch { rk.textContent = 'コピーできなかった'; } return; }
      if (k === 'on' && !ST.rmAsk) { ST.rmAsk = true; paintReports(); return; }   // 実際の学生に届くので、2回押すまでオンにしない
      ST.rmAsk = false; if (k !== 'cancel') await saveRemind(k === 'on', ST.remind.hour); else paintReports(); return; }
    const rm = t.closest('[data-repmode]'); if (rm) { ST.repMode = rm.dataset.repmode; if (ST.repMode === 'month') { MN.key = ''; await openMonth(); return; } paintReports(); if (ST.repMode === 'week') await openWeek(ST.repFrom || curWeek()); return; }
    const wk = t.closest('[data-wk]'); if (wk) { await openWeek(wk.dataset.wk === '0' ? curWeek() : shift(ST.repFrom, +wk.dataset.wk)); return; }
    const wc = t.closest('[data-wcell]'); if (wc) { openReport(wc.dataset.wcell); return; }
    const ms = t.closest('[data-msid]'); if (ms) { ST.repMode = 'month'; MN.key = ''; await openMonth(ms.dataset.msid, 0); $('#stRep')?.scrollIntoView({ block: 'start' }); return; }
    const mt = t.closest('[data-mt],[data-mtdone]'); if (mt) { await onMeeting(mt); return; }
    const mb = t.closest('[data-mnb]'); if (mb) { await openMonth(MN.sid, MN.back + Number(mb.dataset.mnb)); return; }
    if (t.closest('[data-mncopy]')) { const m = monthNow(); if (!MN.back && MT.sid === MN.sid && MT.data) m.ask = [...askFrom(MT.data.rows, repToday(MN.sid)), ...m.ask]; try { await navigator.clipboard.writeText(toText(m, { company: co(m.s.id).join('・') })); t.textContent = 'コピーした'; } catch { t.textContent = 'コピーできなかった'; } return; }
    const ws = t.closest('[data-wsid]'); if (ws) { ST.repMode = 'list'; ST.repSid = ws.dataset.wsid; paintReports(); $('#stRep')?.scrollIntoView({ block: 'start' }); return; }
    if (t.dataset.delaud) {
      if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'もう一度押すと、録音を消す（元に戻せない）'; return; }
      t.disabled = true;
      try { await db.delAudio(t.dataset.delaud, t.dataset.path); const row = t.closest('[data-delrow]'); if (row?.previousElementSibling?.matches('.repplay')) row.previousElementSibling.remove(); if (row) row.textContent = '録音を消した。文字にした発言は残っている。'; }
      catch (err) { t.disabled = false; delete t.dataset.sure; t.textContent = `消せなかった：${err.message}（もう一度）`; }
      return;
    }
    if (t.dataset.aud || t.dataset.pho) {
      const box = t.parentElement;
      try {
        if (t.dataset.aud) { const url = await db.signed('student-audio', t.dataset.aud); box.innerHTML = `<audio controls autoplay src="${esc(url)}"></audio>`; }
        else { const urls = []; for (const p of t.dataset.pho.split('|')) urls.push(await db.signed('student-photos', p)); box.innerHTML = urls.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="記録の写真" loading="lazy"></a>`).join(''); }
      } catch (err) { box.insertAdjacentHTML('beforeend', `<span class="note">開けなかった：${esc(err.message)}</span>`); }
      return;
    }
    if (t.dataset.taskstu) { ST.taskSid = t.dataset.taskstu; await db.loadDetail(ST.taskSid); render(); $('#stTask .tdetail')?.scrollIntoView({ block: 'start' }); return; }
    if (t.dataset.applyplan) { const pid = t.dataset.applyplan; const ty = await db.typeOfProject(pid); const n = ty ? await db.applyType(pid, ty) : await db.rpc('apply_plan_template', { p_project_id: pid }); ST.planCount[t.dataset.applyplan] = n || 1; if (!ST.ctx.demo) await db.loadTasks(); render(); msg(`${ty ? `${ty.id}の` : '標準の'}調査計画を${n}件入れた。`); return; }
    const ta = t.closest('[data-tripid]');
    if (ta && (t.hasAttribute('data-tripok') || t.hasAttribute('data-tripng'))) {
      const ok = t.hasAttribute('data-tripok'); const note = ta.querySelector('.tripNote').value.trim();
      if (!ok && !note) { const n = ta.querySelector('.tripNote'); n.focus(); n.placeholder = '再提出を依頼する理由（必須）'; return; }
      const doc = { status: ok ? '承認' : '差し戻し', review_note: ok ? '' : note, reviewed_by: ST.ctx.email(), reviewed_at: new Date().toISOString() };
      const row = await db.write('trip_requests', 'update', doc, { id: ta.dataset.tripid });
      Object.assign(ST.trips.find((x) => x.id === ta.dataset.tripid), doc, ST.ctx.demo ? {} : row); render(); return;
    }
    const li = t.closest('li[data-tkey]');
    if (li && (t.hasAttribute('data-tok') || t.hasAttribute('data-tng'))) {
      const ok = t.hasAttribute('data-tok'); const note = li.querySelector('.tNote').value.trim();
      if (!ok && !note) { li.querySelector('.tNote').focus(); li.querySelector('.tNote').placeholder = '再提出を依頼する理由（必須）'; return; }
      const doc = { status: ok ? '確認済み' : '差し戻し', review_note: ok ? '' : note, reviewed_by: ST.ctx.email(), reviewed_at: new Date().toISOString() };
      if (ST.ctx.demo) { const x = ST.det.tasks.find((k) => k.task_key === li.dataset.tkey); Object.assign(x, { status: doc.status, is_current: !ok }); if (ok) { const nx = ST.det.tasks.find((k) => k.status === '未開放'); if (nx) Object.assign(nx, { status: '取り組み中', is_current: true }); } }
      else { await db.write('student_task_progress', 'update', doc, { student_id: ST.taskSid, task_key: li.dataset.tkey }); await db.loadDetail(ST.taskSid); await db.loadTasks(); }
      render(); return;
    }
    const ra = t.closest('[data-recid]');
    if (ra && t.hasAttribute('data-rsave')) {
      const status = ra.querySelector('.rSt').value, note = ra.querySelector('.rNote').value.trim();
      if (status === '差し戻し' && !note) { ra.querySelector('.rNote').focus(); ra.querySelector('.rNote').placeholder = '再提出を依頼する理由（必須）'; return; }
      const doc = { status, review_note: note, reviewed_by: ST.ctx.email(), reviewed_at: new Date().toISOString() };
      await db.write('research_records', 'update', doc, { id: ra.dataset.recid });
      Object.assign(ST.det.records.find((r) => r.id === ra.dataset.recid), doc); render(); return;
    }
    // 現地の写真の確認（v17）
    const pa = t.closest('[data-obsid]');
    if (pa && t.hasAttribute('data-psave')) {
      const review_status = pa.querySelector('.pSt').value, review_note = pa.querySelector('.pNote').value.trim();
      if (review_status === '差し戻し' && !review_note) { pa.querySelector('.pNote').focus(); pa.querySelector('.pNote').placeholder = '再提出を依頼する理由（必須）'; return; }
      const doc = { review_status, review_note, reviewed_by: ST.ctx.email(), reviewed_at: new Date().toISOString() };
      try { await db.write('field_observations', 'update', doc, { id: pa.dataset.obsid }); }
      catch (err) { msg(/review_status/.test(err.message) ? '写真の確認の欄がまだ無い。管理者が supabase/v17_record_review.sql を流すと使える。' : '保存できなかった：' + err.message); return; }
      Object.assign(ST.det.photos.find((o) => o.id === pa.dataset.obsid), doc); render(); return;
    }
    const pt = t.closest('tr[data-ptid]');
    if (pt && (t.hasAttribute('data-ptsave') || t.hasAttribute('data-ptdel'))) {
      const id = pt.dataset.ptid;
      if (t.hasAttribute('data-ptdel')) { await db.write('research_plan_template', 'delete', null, { id }); ST.template = ST.template.filter((x) => x.id !== id); render(); return; }
      const v = (c) => pt.querySelector(c).value;
      const doc = { kind: v('.ptKind'), target: v('.ptTarget').trim(), topic: v('.ptTopic').trim(), goal: Math.max(0, Math.min(100, Number(v('.ptGoal')) || 0)), sort: Number(v('.ptSort')) || 0, updated_at: new Date().toISOString() };
      if (!doc.topic) { msg('調べることを書いてほしい。'); return; }
      if (id) Object.assign(ST.template.find((x) => x.id === id), await db.write('research_plan_template', 'update', doc, { id }));
      else ST.template.push(await db.write('research_plan_template', 'insert', { ...(ST.ctx.demo ? { id: rid('pt') } : {}), ...doc }));
      ST.template.sort((a, b) => a.sort - b.sort); render(); msg('標準の調査計画を保存した。'); return;
    }
    if (t.hasAttribute('data-pickcancel')) { ST.pick = null; render(); return; }
    if ((t.dataset.pickpj || t.hasAttribute('data-pickmake')) && sid) {
      const g = companies().find((x) => x.key === ST.pick?.key); if (!g) return;
      const country = t.dataset.pickpj ? null : tr.querySelector('.stPickCty').value;
      if (!t.dataset.pickpj && !country) { tr.querySelector('.stPickCty').focus(); msg('調査する国を選んでほしい。'); return; }
      t.disabled = true;
      try { await assign(sid, g, t.dataset.pickpj ? { project_id: t.dataset.pickpj } : { country }); } finally { t.disabled = false; }
      return;
    }
    if (t.dataset.unlink && sid) {
      await db.write('project_students', 'delete', null, { project_id: t.dataset.unlink, student_id: sid });
      ST.links = ST.links.filter((l) => !(l.project_id === t.dataset.unlink && l.student_id === sid)); render(); return;
    }
    if (t.dataset.dldel != null && t.dataset.dldel) {
      await db.write('student_deadlines', 'delete', null, { id: t.dataset.dldel });
      ST.deadlines = ST.deadlines.filter((d) => d.id !== t.dataset.dldel); render(); return;
    }
    if (t.hasAttribute('data-dladd') && sid) {
      const title = tr.querySelector('.dlTitle').value.trim(), due = tr.querySelector('.dlDate').value;
      if (!title || !due) { msg('締切の名前と日を入れてほしい。'); return; }
      const row = await db.write('student_deadlines', 'insert', { id: ST.ctx.demo ? rid('sd') : undefined, student_id: sid, title, due_on: due });
      ST.deadlines.push(row); render(); return;
    }
    if (t.hasAttribute('data-reset') && sid) {
      if (!t.dataset.sure) { t.dataset.sure = '1'; t.textContent = 'もう一度押すと初期化'; return; }
      showCredentials(await db.account({ action: 'reset', student_id: sid })); render(); return;
    }
    if (t.hasAttribute('data-active') && sid) {
      const s = stu(sid); const row = await db.write('students', 'update', { active: !s.active, updated_at: new Date().toISOString() }, { id: sid });
      Object.assign(s, { active: row.active ?? !s.active }); render(); return;
    }
    const mtr = t.closest('tr[data-mid]');
    if (mtr && (t.hasAttribute('data-msave') || t.hasAttribute('data-mdel'))) {
      const id = mtr.dataset.mid;
      if (t.hasAttribute('data-mdel')) { await db.write('learning_materials', 'delete', null, { id }); ST.materials = ST.materials.filter((m) => m.id !== id); render(); return; }
      const v = (c) => mtr.querySelector(c).value.trim();
      const doc = { country: v('.mCountry'), title: v('.mTitle'), source: v('.mSource'), url: v('.mUrl'), summary: v('.mSummary'), updated_at: new Date().toISOString() };
      if (!doc.title) { msg('学習キットの題名を入れてほしい。'); return; }
      if (doc.url && !/^https?:\/\//.test(doc.url)) { msg('リンクは http(s):// で始まるものだけ。'); return; }
      if (id) { const row = await db.write('learning_materials', 'update', doc, { id }); Object.assign(ST.materials.find((m) => m.id === id), row); }
      else ST.materials.push(await db.write('learning_materials', 'insert', { ...(ST.ctx.demo ? { id: rid('lm'), active: true } : {}), ...doc, sort: ST.materials.length }));
      render(); return;
    }
    const art = t.closest('[data-subid]');
    if (art && t.hasAttribute('data-subsave')) {
      const x = ST.subs.find((s) => s.id === art.dataset.subid);
      const status = art.querySelector('.subSt').value, note = art.querySelector('.subNote').value.trim();
      if (status === '差し戻し' && !note) { art.querySelector('.subNote').focus(); msg('再提出を依頼するときは、理由を入力する。', '#stMsg'); art.querySelector('.subNote').placeholder = '再提出を依頼する理由（必須）'; return; }
      const row = await db.write('learning_submissions', 'update', { status, review_note: note, reviewed_by: ST.ctx.email(), reviewed_at: new Date().toISOString() }, { id: x.id });
      Object.assign(x, { status, review_note: note, ...(ST.ctx.demo ? {} : row) }); render();
    }
  } catch (err) { msg('できなかった：' + err.message); }
}

async function onChange(e) {
  const t = e.target; const tr = t.closest('tr[data-sid]'); const sid = tr?.dataset.sid;
  if (t.id === 'rmHour') { ST.rmAsk = false; await saveRemind(ST.remind.enabled, Number(t.value)); return; }
  if (t.id === 'mnSid') { await openMonth(t.value, 0); return; }
  if (t.id === 'repSid') { ST.repSid = t.value; paintReports(); return; }
  if (t.id === 'mapDay') { ST.mapDay = t.value; render(); return; }
  try {
    if (t.classList.contains('stLink') && t.value && sid) {
      const g = companies().find((x) => x.key === t.value); if (!g) return;
      const cs = curSurveys(g);
      if (cs.length === 1 && cs[0].fiscal_year === curFY()) { await assign(sid, g, g.id ? {} : { project_id: cs[0].id }); return; }
      ST.pick = { sid, key: g.key }; render(); return;
    }
    if ((t.classList.contains('stReturn') || t.classList.contains('stName')) && sid) {
      const s = stu(sid);
      const doc = t.classList.contains('stReturn') ? { return_date: t.value || null } : { display_name: t.value.trim().slice(0, 40) };
      await db.write('students', 'update', { ...doc, updated_at: new Date().toISOString() }, { id: sid });
      Object.assign(s, doc); render(); msg('保存した。');
    }
  } catch (err) { msg('保存できなかった：' + err.message); }
}

async function onSubmit(e) {
  if (e.target.id !== 'stNew') return;
  e.preventDefault();
  const no = $('#stNo').value.normalize('NFKC').trim(), disp = $('#stDisp').value.trim();
  if (!/^[A-Za-z0-9-]{3,20}$/.test(no)) { msg('ログイン番号は、英数字とハイフンで3〜20文字。', '#stNewMsg'); return; }
  msg('発行している…', '#stNewMsg');
  try {
    const r = await db.account({ action: 'create', login_no: no, display_name: disp });
    if (!ST.ctx.demo) await db.load();
    render(); showCredentials(r);
  } catch (err) { render(); msg('発行できなかった：' + err.message, '#stNewMsg'); }
}

export async function show(ctx) {
  ST.ctx = ctx;
  if (!ctx.internal()) { $('#stRoot').innerHTML = '<div class="empty">この画面は SandBoxConnections のメンバーだけが見られる。</div>'; return; }
  if (!ST.wired) {
    ST.wired = true;
    const root = $('#stRoot');
    root.addEventListener('click', onClick); root.addEventListener('change', onChange); root.addEventListener('submit', onSubmit);
    const a = $('#stAppLink'); if (a) a.href = studentApp();
  }
  try { if (!ST.loaded) { await db.load(); ST.loaded = true; } else { await db.loadProjects(); await db.loadReports(); await db.loadTasks(); if (ST.taskSid) await db.loadDetail(ST.taskSid); } ST.repWk = {}; render(); if (ST.repReady !== false && ST.repMode === 'week') await openWeek(ST.repFrom || curWeek()); }
  catch (err) { $('#stRoot').innerHTML = `<div class="empty">読み込めなかった：${esc(err.message)}</div>`; }
}
