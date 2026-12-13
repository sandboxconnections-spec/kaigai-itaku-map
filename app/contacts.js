// 連絡先（メールアドレス・電話番号）らしい文字を見つける・伏せる。社内ツールと学生アプリの両方から読む
// 「2027-08-01」「2027.8.1」の形の日付は、数字と記号が10文字続くので電話番号と間違えやすい。先に印を挟んで、電話番号として数えないようにする
// 同じ決まりがデータベースにもある（mask_contacts・v34）。ここを直すときは、あちらも直す

const MAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/g;
const PHONE = /\+?\d[\d\s().-]{8,}\d/g;
// 年は1900〜2099、月は1〜12、日は1〜31。前後に数字がつながるもの（090-2012-05-12 など）は日付とみなさない
const DATE = /(^|[^\d+.-])((?:19|20)\d{2})([-.])(0?[1-9]|1[0-2])\3(3[01]|[12]\d|0?[1-9])(?![-.]?\d)/g;
const SEP = '\u0001';
const guardDates = (t) => t.replace(DATE, `$1${SEP}$2${SEP}$3${SEP}$4${SEP}$3${SEP}$5${SEP}`);
const unguard = (t) => t.split(SEP).join('');

export function maskContacts(t, { mail = '［メール伏せ字］', phone = '［電話伏せ字］' } = {}) {
  return unguard(guardDates(String(t || '').replace(MAIL, mail)).replace(PHONE, phone));
}

// 社内ツールの入力欄で「連絡先が入っている」と止めるための判定（点とかっこは数えない。価格を並べた文を止めないため）
const FORM_MAIL = /[\w.+-]+@[\w-]+\.[\w.]+/;
const FORM_PHONE = /\+?\d[\d\s-]{8,}\d/;
export const hasContact = (t) => { const s = String(t || ''); return FORM_MAIL.test(s) || FORM_PHONE.test(guardDates(s)); };
// データベースで伏せられる文字が入っているか（学生の画面で、送る前に知らせるための判定。点やかっこの入った番号も数える）
export const willMask = (t) => maskContacts(t) !== String(t || '');
