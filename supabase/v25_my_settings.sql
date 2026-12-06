-- v25：学生が自分で変えられる設定（呼ばれ方＝ニックネーム・現地の時間帯）
-- 名前（display_name）は運営が決めたまま（運営の画面で学生を見分けるため）。学生が変えるのは、アプリでの呼ばれ方（nickname）だけ
-- 時間帯は、毎日の報告の「今日」を決めるのに使う。選べるのは決まった4つ（タイ・ベトナム・インド・日本）
-- パスワードはログインのしくみ（Supabase Auth）で変える（データベースの変更なし）。文字の大きさは端末ごとに覚える
-- 何度流しても同じ結果になる
alter table public.students add column if not exists nickname text not null default '' check (char_length(nickname) <= 20);

create or replace function public.update_my_settings(p_nickname text, p_timezone text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sid text := public.my_student_id(); nn text;
begin
  if sid is null then raise exception '学生のログインが必要です'; end if;
  if p_timezone not in ('Asia/Bangkok', 'Asia/Ho_Chi_Minh', 'Asia/Kolkata', 'Asia/Tokyo') then raise exception '時間帯は、タイ・ベトナム・インド・日本のどれかです'; end if;
  nn := btrim(regexp_replace(coalesce(p_nickname, ''), '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+|\+?\d[\d\s().-]{8,}\d', '', 'g'));
  if char_length(nn) > 20 then raise exception '呼ばれ方は20文字までです'; end if;
  update public.students set nickname = nn, timezone = p_timezone, updated_at = now() where id = sid;
  return jsonb_build_object('nickname', nn, 'timezone', p_timezone);
end $$;
grant execute on function public.update_my_settings(text, text) to authenticated;
