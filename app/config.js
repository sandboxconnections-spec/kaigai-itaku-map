// Supabase の「Project URL」と「anon public key」を入れる。
// anon key はブラウザに公開される前提の鍵で、書き込みは schema.sql の権限設定（RLS）で守られる。
// 空のままだとデモモード（調査データの閲覧＋この端末だけの保存）で動く。
window.APP_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};
