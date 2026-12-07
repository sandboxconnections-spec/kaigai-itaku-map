// メンバー — 社内ツールの利用の申し込みを承認・停止する（SandBoxConnections〈admin〉だけが見るタブ・v28）
// 登録した人は承認されるまで何も見えない。停止するとすぐ何も見えなくなる。学生は「学生」のタブで扱う
import { esc } from './worldmap.js';

const $ = (s, r = document) => r.querySelector(s);
const M = { ctx: null, wired: false, reqs: [], members: [] };
const ROLE = { admin: '社内（SandBoxConnections）', partner: '協力会社（日本エージェンシーなど）' };
const when = (t) => (t ? new Date(t).toLocaleString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

const DEMO_REQ = () => [
  { user_id: 'dU1', email: 'new.person@example.invalid', name: '見本 一郎', org: '見本の会社', note: 'ベータ版に参加します', status: '申請中', created_at: new Date(Date.now() - 3600e3).toISOString() },
  { user_id: 'dU2', email: 'unknown@example.invalid', name: 'だれか', org: '', note: '', status: '申請中', created_at: new Date(Date.now() - 600e3).toISOString() },
];
const DEMO_MEM = () => [
  { email: 'demo-admin@example.invalid', name: '見本 管理者', org: 'SandBoxConnections', role: 'admin', active: true },
  { email: 'demo-partner@example.invalid', name: '見本 協力会社', org: '日本エージェンシー', role: 'partner', active: true },
];

const db = {
  async load() {
    const c = M.ctx;
    if (c.demo) { if (!M.reqs.length) { M.reqs = DEMO_REQ(); M.members = DEMO_MEM(); } return; }
    const [r, m] = await Promise.all([
      c.sb.from('member_requests').select('*').order('created_at', { ascending: false }),
      c.sb.from('members').select('email,name,org,role,active,approved_at,approved_by').neq('role', 'student').order('name'),
    ]);
    if (r.error) throw r.error; if (m.error) throw m.error;
    M.reqs = r.data || []; M.members = m.data || [];
  },
  async decide(userId, decision, role) {
    const c = M.ctx;
    if (c.demo) {
      const q = M.reqs.find((x) => x.user_id === userId); q.status = decision;
      if (decision === '承認') { const ex = M.members.find((x) => x.email === q.email); if (ex) { ex.active = true; ex.role = role; } else M.members.push({ email: q.email, name: q.name, org: q.org, role, active: true }); }
      else { const ex = M.members.find((x) => x.email === q.email); if (ex) ex.active = false; }
      return;
    }
    const { error } = await c.sb.rpc('decide_member_request', { p_user: userId, p_decision: decision, p_role: role || 'partner' });
    if (error) throw error;
  },
  async setActive(email, active) {
    const c = M.ctx;
    if (c.demo) { M.members.find((x) => x.email === email).active = active; const q = M.reqs.find((x) => x.email === email); if (q) q.status = active ? '承認' : '停止'; return; }
    const { error } = await c.sb.rpc('set_member_active', { p_email: email, p_active: active });
    if (error) throw error;
  },
};

export const pendingCount = () => M.reqs.filter((x) => x.status === '申請中').length;

function render() {
  const me = (M.ctx.email() || '').toLowerCase();
  const pend = M.reqs.filter((x) => x.status === '申請中');
  const done = M.reqs.filter((x) => x.status !== '申請中');
  const reqRow = (q, act) => `<tr>
    <td>${esc(q.name)}<small>${esc(q.org || '（所属なし）')}</small></td>
    <td>${esc(q.email)}</td>
    <td>${esc(q.note || '')}</td>
    <td class="num">${when(q.created_at)}</td>
    <td>${act ? `<div class="mbAct">
      <button class="btn sm primary" data-mb="ok" data-role="partner" data-u="${esc(q.user_id)}">協力会社として承認</button>
      <button class="btn sm" data-mb="ok" data-role="admin" data-u="${esc(q.user_id)}">社内として承認</button>
      <button class="btn sm ghost" data-mb="stop" data-u="${esc(q.user_id)}">利用停止</button></div>`
      : `${esc(q.status)}<small>${when(q.decided_at)}${q.decided_by ? '・' + esc(q.decided_by) : ''}</small>`}</td></tr>`;
  const head = '<thead><tr><th>名前・所属</th><th>メールアドレス</th><th>ひとこと</th><th>登録した日時</th><th>対応</th></tr></thead>';
  const memRow = (m) => {
    const self = m.email.toLowerCase() === me;
    return `<tr class="${m.active ? '' : 'off'}">
      <td>${esc(m.name)}<small>${esc(m.org || '')}</small></td>
      <td>${esc(m.email)}</td>
      <td>${esc(ROLE[m.role] || m.role)}</td>
      <td>${m.active ? '利用中' : '<b>停止中</b>'}</td>
      <td>${self ? '<small>自分</small>' : m.active
        ? `<button class="btn sm ghost" data-mb="off" data-e="${esc(m.email)}">利用停止</button>`
        : `<button class="btn sm" data-mb="on" data-e="${esc(m.email)}">利用を再開</button>`}</td></tr>`;
  };
  $('#mbRoot').innerHTML = `
    <p class="mbTop"><button class="btn sm" data-mb="pw">自分のパスワードを設定・変更</button></p>
    <p class="note" id="mbMsg" role="status"></p>
    <h2>承認待ち（${pend.length}件）</h2>
    ${pend.length ? `<div class="tscroll"><table class="intab">${head}<tbody>${pend.map((q) => reqRow(q, true)).join('')}</tbody></table></div>`
      : '<div class="empty">承認待ちの人はいない。</div>'}
    <h2>メンバー（${M.members.filter((x) => x.active).length}人が利用中）</h2>
    <div class="tscroll"><table class="intab"><thead><tr><th>名前・所属</th><th>メールアドレス</th><th>役割</th><th>状態</th><th>対応</th></tr></thead>
    <tbody>${M.members.map(memRow).join('')}</tbody></table></div>
    ${done.length ? `<details><summary>決めた申し込み（${done.length}件）</summary><div class="tscroll"><table class="intab">${head}<tbody>${done.map((q) => reqRow(q, false)).join('')}</tbody></table></div></details>` : ''}`;
}

async function onClick(e) {
  const b = e.target.closest('[data-mb]'); if (!b) return;
  if (b.dataset.mb === 'pw') { window.openPassword?.(); return; }
  const msg = $('#mbMsg'); const k = b.dataset.mb;
  const q = M.reqs.find((x) => x.user_id === b.dataset.u);
  const label = q ? `${q.name}（${q.email}）` : b.dataset.e;
  const ask = { ok: `${label} を「${ROLE[b.dataset.role]}」として承認する。よいか？`, stop: `${label} の利用を停止する（何も見えないままにする）。よいか？`, off: `${label} の利用を停止する。すぐに何も見えなくなる。よいか？`, on: `${label} の利用を再開する。よいか？` }[k];
  if (!window.confirm(ask)) return;
  b.disabled = true; msg.textContent = '保存中…';
  try {
    if (k === 'ok') await db.decide(q.user_id, '承認', b.dataset.role);
    if (k === 'stop') await db.decide(q.user_id, '停止');
    if (k === 'off') await db.setActive(b.dataset.e, false);
    if (k === 'on') await db.setActive(b.dataset.e, true);
    await db.load(); render(); $('#mbMsg').textContent = '保存した。';
    M.ctx.refreshBadge?.();
  } catch (err) { msg.textContent = '保存できなかった：' + (err.message || ''); b.disabled = false; }
}

export async function load(ctx) { M.ctx = ctx; await db.load(); return pendingCount(); }

export async function show(ctx) {
  M.ctx = ctx;
  if (!ctx.internal()) { $('#mbRoot').innerHTML = '<div class="empty">この画面は SandBoxConnections のメンバーだけが見られる。</div>'; return; }
  if (!M.wired) { M.wired = true; $('#mbRoot').addEventListener('click', onClick); }
  try { await db.load(); render(); } catch (err) { $('#mbRoot').innerHTML = `<div class="empty">読み込めなかった：${esc(err.message)}</div>`; }
}
