// 朝の活動報告の「送る箱」：送り終わるまで、この端末の中（IndexedDB）に残す。電波が無くても書けて、戻ったら書いた日の報告として送る
// ここは決まりだけ（画面は student.js）。ログイン番号ごとに分ける。送れたら消す。サーバーには、送るときにだけ出す
// 試験：supabase/checks/outbox_check.mjs・scripts/slow_net.mjs
import { saveDraft, loadDraft, clearDraft } from './draft.js';
import { isNetErr } from '../net.js';

export const KEEP_DAYS = 7;   // データベース（v51）と同じ：現地の今日から7日前まで送れる
const boxKey = (no) => 'reports:' + no, typeKey = (no) => 'report:' + no, ME = 'me';
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

/** 送る1件を作る。録音の置き場の名前もここで決める（送り直しても、同じ録音が2つできない） */
export function makeItem({ day, body, isOff = false, result = null, by = '' }, sid, now = Date.now(), rnd = Math.random) {
  const audio = result?.blob?.size ? { blob: result.blob, mime: result.mime, ext: result.ext, seconds: result.seconds, textOk: !!result.textOk } : null;
  return { id: now.toString(36) + rnd().toString(36).slice(2, 6), day, body, isOff, by, audio, path: audio ? `${sid}/daily/${day}-${now.toString(36)}${rnd().toString(36).slice(2, 6)}.${audio.ext}` : '', up: false, written_at: new Date(now).toISOString(), hold: '', err: '' };
}
/** 同じ日の分は、新しいほうだけを残す。日付の順 */
export const putItem = (box, item) => [...box.filter((x) => x.day !== item.day), item].sort((a, b) => a.day.localeCompare(b.day));
/** 自動で送ってよいか。hold：'draft'＝まだ「送信」を押していない・'dup'＝その日の報告がもう届いている・'old'＝7日より前・'ng'＝断られた */
export const canAuto = (x, today) => !x.hold && daysBetween(x.day, today) <= KEEP_DAYS;
/** 送った結果をどう扱うか。done＝消す・wait＝残して待つ・それ以外は hold にして人に聞く */
export function after(err) {
  if (!err) return 'done'; if (isNetErr(err)) return 'wait'; if (err.dup) return 'dup';
  return /7日より前/.test(err.message || '') ? 'old' : 'ng';
}
/** もう届いている報告と同じ中身か（送れたのに、返事だけが届かなかったとき） */
export const sameReport = (row, x, mask = (t) => t) => !!row && ((!!x.path && row.audio_path === x.path) || (`${row.body}`.trim() === `${x.body}`.trim() || `${row.body}`.trim() === `${mask(x.body)}`.trim()) && !x.path);

export const loadBox = async (no) => { const b = await loadDraft(boxKey(no)); return Array.isArray(b) ? b : []; };
export const saveBox = (no, box) => (box.length ? saveDraft(boxKey(no), box) : clearDraft(boxKey(no)));
// まだ「送信」を押していない、書きかけ・録音ずみ
export const saveTyping = (no, v) => saveDraft(typeKey(no), { ...v, saved_at: Date.now() });
export const loadTyping = (no) => loadDraft(typeKey(no));
export const clearTyping = (no) => clearDraft(typeKey(no));
// 電波が無いときに開いても報告だけは書けるように、だれの端末かを覚える（番号・時間帯・送った日。学生の名前は持たない）。記録を付けるための担当企業と課題の名前（rec）も控える。ログアウトで消える
const only = (o, ks) => Object.fromEntries(ks.map((k) => [k, o[k] ?? '']));
export const saveMe = (uid, me, days, rec = { projects: [], tasks: [] }) => saveDraft(ME, { uid, me: { id: me.id, login_no: me.login_no, timezone: me.timezone }, days: days.slice(0, 10),
  rec: { projects: rec.projects.map((p) => only(p, ['project_id', 'client_name', 'country', 'city'])), tasks: rec.tasks.map((t) => only(t, ['task_key', 'project_id', 'client_name', 'kind', 'target', 'topic', 'goal', 'record_count', 'status', 'is_current'])) } });
export const loadMe = () => loadDraft(ME);
export const clearMe = () => clearDraft(ME);
