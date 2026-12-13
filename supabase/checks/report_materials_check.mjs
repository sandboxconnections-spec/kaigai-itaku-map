// 報告書・営業資料の材料（v33・段取り2）の部品の確かめ：node supabase/checks/report_materials_check.mjs（「NG」が1つでもあれば失敗）
// 打ち合わせの記録（No.251）・グラフの種類（No.250）・写真の選択（No.249）
import { cleanMeeting, meetingSummary, condCount } from '../../app/meeting.js';
import { classify, toResearchRecord, LABEL } from '../../app/student/records.js';
import { chartOf, CHARTS } from '../../app/survey_core.js';
import { autoCaption, normalizeUse } from '../../app/photo_pick.js';
const ok = (c, m) => console.log((c ? 'OK ' : 'NG ') + m);
const m = cleanMeeting({ venue_type: 'スーパー', counterpart_role: '仕入れの担当 tanaka@example.com', interest: '高', conditions: { price: '129バーツまで', lot: '24本', name: '田中' }, next_step: { who: 'SBC', what: '見本を送る', due: '2027-08-01' }, consent: { recording: false, photo: true, x: true } });
ok(m.counterpart_role === '仕入れの担当 ［伏せ字］', '役職の中のメールを伏せる：' + m.counterpart_role);
ok(!('name' in m.conditions) && m.conditions.price && m.conditions.lot, '条件は決めた項目だけ');
ok(JSON.stringify(m.consent) === '{"recording":false,"photo":true}', '同意は決めた項目だけ');
ok(cleanMeeting({ venue_type: 'デパ地下', interest: 'とても', next_step: { due: '来週' } }).venue_type === '' , '売り場は決めた種類だけ');
ok(!cleanMeeting({ next_step: { due: '来週' } }).next_step.due, '期限は日付だけ');
ok(meetingSummary({ ...m, kind: '打ち合わせ' }) === 'スーパー・仕入れの担当 ［伏せ字］／取り扱い 高／次：SBC が見本を送る（8/1）', '一行のまとめ：' + meetingSummary(m));
ok(condCount(m) === 2, '条件の数 2');
ok(classify({ text: 'バイヤーは前向き', taskKind: '打ち合わせ' }) === 'meeting', '打ち合わせの課題のメモ → 打ち合わせ');
ok(classify({ hasAudio: true, taskKind: '打ち合わせ' }) === 'meeting', '打ち合わせの課題の録音 → 打ち合わせ');
ok(classify({ photoCount: 1, taskKind: '打ち合わせ' }) === 'photo', '打ち合わせの課題の写真 → 現地の写真');
ok(classify({ text: 'From: a\nSubject: b\nお世話になっております', taskKind: '打ち合わせ' }) === 'mail', '打ち合わせの課題でもメールはやり取り');
ok(classify({ text: 'メモ', taskKind: 'インタビュー' }) === 'memo', 'ほかの課題は今までどおり');
const r = toResearchRecord('meeting', { text: '電話 090-1234-5678 で連絡', transcript: '', meeting: { venue_type: '百貨店', interest: '中' } });
ok(r.kind === '打ち合わせ' && r.venue_type === '百貨店' && r.interest === '中' && !/090/.test(r.findings) && r.respondent === '', '保存の形（電話を伏せる・相手の属性は空）：' + r.findings);
ok(LABEL.meeting === '打ち合わせ（小売店・バイヤー）', 'ラベル');

ok(chartOf({ type: 'yesno' }) === 'donut' && chartOf({ type: 'scale5' }) === 'bar' && chartOf({ type: 'choice' }) === 'column', 'グラフの自動：はい／いいえ→ドーナツ・5段階→横棒・選択肢→縦棒');
ok(chartOf({ type: 'yesno', chart: 'none' }) === 'none' && chartOf({ type: 'choice', chart: 'dist' }) === 'dist', 'グラフを選んだらそれを使う');
ok(chartOf({ type: 'yesno', chart: 'pie3d' }) === 'donut' && Object.keys(CHARTS).length === 6, '決めていないグラフは自動に戻す');
ok(autoCaption({ source_table: 'field_observations', product_name: 'みそ', brand: 'A社', price: 129, currency: 'THB', store: 'Tops', captured_at: '2027-08-03T10:00:00Z' }) === 'みそ・A社・129 THB・Tops・8/3', '写真の説明の1行（値札）');
ok(autoCaption({ source_table: 'research_records', kind: '店頭調査', place: 'Tops', recorded_on: '2027-08-04' }) === '店頭調査・Tops・8/4', '写真の説明の1行（記録）');
const u1 = normalizeUse({ use_report: true, use_deck: true, no_faces: true, store_ok: false });
ok(!u1.use_report && !u1.use_deck, '店の了解の印がないと「使う」を外す');
const u2 = normalizeUse({ use_report: true, use_deck: false, no_faces: true, store_ok: true });
ok(u2.use_report && !u2.use_deck, '2つの印がそろえば「使う」を残す');
