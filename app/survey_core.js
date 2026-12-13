// 聞き取り票（v22）の共通部分：言葉・決まった現地語の文・集計。社内ツールと学生アプリの両方から読む
// 決まった現地語の文（5段階・はい／いいえ・ボタン）は、AIに頼らず固定で持つ。要確認：現地の人に一度見てもらう

export const LANGS = { th: 'タイ語', vi: 'ベトナム語', hi: 'ヒンディー語', en: '英語' };
export const langOfCountry = (c) => ({ タイ: 'th', ベトナム: 'vi', インド: 'hi' }[String(c || '').trim()] || 'en');
export const TYPES = { scale5: '5段階', yesno: 'はい／いいえ', choice: '選択肢' };

// 相手の画面に出す決まった文
export const UI = {
  th: { scale: ['แย่มาก', 'แย่', 'เฉยๆ', 'ดี', 'ดีมาก'], yes: 'ใช่', no: 'ไม่ใช่', start: 'เริ่ม', next: 'ถัดไป', back: 'ย้อนกลับ', skip: 'ข้าม', send: 'ส่งคำตอบ', ret: 'กรุณาคืนโทรศัพท์ให้นักศึกษา' },
  vi: { scale: ['Rất tệ', 'Tệ', 'Bình thường', 'Tốt', 'Rất tốt'], yes: 'Có', no: 'Không', start: 'Bắt đầu', next: 'Tiếp', back: 'Quay lại', skip: 'Bỏ qua', send: 'Gửi', ret: 'Vui lòng trả điện thoại cho sinh viên' },
  hi: { scale: ['बहुत खराब', 'खराब', 'ठीक है', 'अच्छा', 'बहुत अच्छा'], yes: 'हाँ', no: 'नहीं', start: 'शुरू करें', next: 'आगे', back: 'पीछे', skip: 'छोड़ें', send: 'भेजें', ret: 'कृपया फ़ोन छात्र को वापस दें' },
  en: { scale: ['Very bad', 'Bad', 'OK', 'Good', 'Very good'], yes: 'Yes', no: 'No', start: 'Start', next: 'Next', back: 'Back', skip: 'Skip', send: 'Send', ret: 'Please hand the phone back to the student' },
};
export const SCALE_JA = ['とても悪い', '悪い', 'ふつう', '良い', 'とても良い'];

// 質問のひな形（日本語。現地語は「AIで下訳」→運営が直す）
export const TEMPLATE = [
  { type: 'scale5', ja: 'この商品の見た目（パッケージ）はどうですか？' },
  { type: 'scale5', ja: '味（使い心地）はどうですか？' },
  { type: 'yesno', ja: 'この商品を買ってみたいですか？' },
  { type: 'choice', ja: 'この商品が店にあったら、いくらなら買いますか？', options: ['〇〇未満', '〇〇〜〇〇', '〇〇以上', '買わない'] },
  { type: 'choice', ja: 'ふだん、食品をどこで買いますか？', options: ['スーパー', 'コンビニ', '市場', 'ネット'] },
];

// 報告書・営業資料に出すグラフの種類（v33・No.250）。質問ごとに questions の JSON に chart として持つ（列の変更はない）
// 「自動」は質問の形から決める：はい／いいえ → ドーナツ、5段階 → 横棒（平均）、選択肢 → 縦棒
export const CHARTS = { auto: '自動', donut: 'ドーナツ', column: '縦棒', bar: '横棒', dist: '分布', none: '出さない' };
export const chartOf = (q) => (q && q.chart && q.chart !== 'auto' && CHARTS[q.chart] ? q.chart : q?.type === 'yesno' ? 'donut' : q?.type === 'scale5' ? 'bar' : 'column');

export const optCount = (q) => (q.type === 'scale5' ? 5 : q.type === 'yesno' ? 2 : (q.options || []).length);
export const optLabelJa = (q, v) => (q.type === 'scale5' ? `${v} ${SCALE_JA[v - 1]}` : q.type === 'yesno' ? (v === 1 ? 'はい' : 'いいえ') : (q.options?.[v - 1]?.ja || String(v)));

// 集計：質問ごとに 答えた人数・1〜n の人数・平均（5段階）・はいの割合
export function summarize(survey, responses) {
  const rs = responses.filter((r) => r.survey_id === survey.id);
  return {
    n: rs.length,
    qs: (survey.questions || []).map((q) => {
      const k = optCount(q); const dist = Array(k).fill(0); let sum = 0, n = 0;
      for (const r of rs) { const v = r.answers?.[q.id]; if (Number.isInteger(v) && v >= 1 && v <= k) { dist[v - 1]++; sum += v; n++; } }
      return { q, n, dist, mean: q.type === 'scale5' && n ? sum / n : null, yes: q.type === 'yesno' && n ? dist[0] / n : null };
    }),
  };
}

// CSV（1行が1人）：日時・場所・相手の属性・質問ごとの答え（数字と日本語）
export function csvRows(survey, responses) {
  const qs = survey.questions || [];
  const head = ['日時', '場所', '相手の属性', ...qs.flatMap((q, i) => [`Q${i + 1} ${q.ja}`, `Q${i + 1}（ことば）`])];
  const rows = responses.filter((r) => r.survey_id === survey.id).map((r) => [String(r.created_at || '').slice(0, 16).replace('T', ' '), r.place || '', r.respondent || '',
    ...qs.flatMap((q) => { const v = r.answers?.[q.id]; return Number.isInteger(v) ? [v, optLabelJa(q, v)] : ['', '']; })]);
  return [head, ...rows];
}
export const toCsv = (rows) => '﻿' + rows.map((r) => r.map((c) => { const v = String(c ?? ''); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
