// Supabase の「Project URL」と「anon public key」を入れる。
// anon key はブラウザに公開される前提の鍵で、書き込みは schema.sql の権限設定（RLS）で守られる。
// 空のままだとデモモード（調査データの閲覧＋この端末だけの保存）で動く。
window.APP_CONFIG = {
  supabaseUrl: "https://skgwtnwbgrskwufuoocv.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNrZ3d0bndiZ3Jza3d1ZnVvb2N2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NDg3NTgsImV4cCI6MjExMTQyNDc1OH0.nf_KfkyKedZG-W4f8Ei1INpOirr0BXLUA9NPRMtS7d0",
  // 学生アプリの通知（Web プッシュ）の公開鍵。公開してよい鍵（秘密鍵は Supabase の Secrets にだけ置く）。空のあいだは通知の案内を出さない
  vapidPublicKey: "BJSbudme_hwCFumQS34mszNCIRlOn6mkYX_9Nh0wgFDSuvmLLYC_H7btkVf32GsrDJcWcbeCFIfwM38nQRz0Wiw"
};
