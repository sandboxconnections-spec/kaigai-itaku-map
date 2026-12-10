-- v31：サーバーの中だけで使う強い鍵（service_role）に、使う表の権限を明示して付ける（2026-12-10）
-- なぜ：本番で学生のログイン番号の発行（Edge Function student-accounts）が 403 になった。
--       service_role に students・members の権限が無かったため。花田さんが 12/10 朝に本番で権限を足して直した。
--       その内容を記録として残し、同じ鍵を使う自動の処理（公募の定期チェック・締切通知）の表にも同じ手当てをする。
-- 付けるのは、それぞれの処理が実際に使う操作だけ（消す・書き換える権限は付けない）。
-- ブラウザから使う鍵（anon・authenticated）の権限と、RLS の決まりは変えない。
-- 何度流しても同じになる

begin;

-- 1. 学生のログイン番号の発行・パスワードの初期化（supabase/functions/student-accounts）
--    students：同じ番号が無いかを読む・1行足す／members：role='student' の行を足す（同じメールがあれば何もしない）
--    ※ 12/10 朝に本番で足した内容。これより広い権限を足していた場合は、花田さんの SQL に合わせてこの行を直す
grant select, insert on public.students, public.members to service_role;

-- 2. 公募の定期チェック（scripts/crawl.mjs）：もう知っている URL を読む・新着候補を足す
grant select on public.cases to service_role;
grant select, insert on public.candidates to service_role;

-- 3. 締切通知（scripts/notify.mjs）：状況と公募を読む・送った記録を読む／足す
grant select on public.case_tracking to service_role;
grant select, insert on public.notify_log to service_role;

commit;
