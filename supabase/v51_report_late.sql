-- v51：電波が無くて送れなかった活動報告を、書いた日の報告として受け取る（2026-12-31）
-- なぜ：前は、届いた日を報告の日にしていた。翌日に電波が戻って送ると今日の報告になり、今日の分が送れなくなる
-- 決まり：学生が日付を付けて送れるのは、現地の今日から7日前まで。先の日付は今日にする。1日1件は変えない
--   あとから届いたものには written_at（書いた時刻・端末の時計）が付く。届いた時刻は created_at のまま（学生は変えられない）
-- v50 のあとに流す。何度流しても同じになる。今ある行は変えない。前の画面（日付を付けない）からも、今までどおり送れる
begin;
alter table public.daily_reports add column if not exists written_at timestamptz;
comment on column public.daily_reports.written_at is 'あとから届いた報告を書いた時刻（端末の時計）。その日のうちに届いた報告は空';
create or replace function public.daily_reports_guard() returns trigger
language plpgsql as $$
declare m text; d date;
begin
  if tg_op = 'INSERT' then
    d := public.student_local_date(new.student_id);
    if public.is_student() then
      if new.report_date is null or new.report_date >= d then new.report_date := d; new.written_at := null;
      elsif new.report_date < d - 7 then raise exception '7日より前の報告は送れません' using errcode = 'P0001';
      else new.written_at := least(coalesce(new.written_at, now()), now()); end if;
    elsif new.report_date is null then new.report_date := d; end if;
  else
    new.student_id := old.student_id; new.report_date := old.report_date; new.created_at := old.created_at; new.written_at := old.written_at;
  end if;
  if tg_op = 'INSERT' and public.is_student() then new.created_at := now(); end if;
  if public.is_student() and new.audio_path <> '' and new.audio_path not like new.student_id || '/%' then
    raise exception '録音の置き場が正しくありません';
  end if;
  m := public.mask_contacts(new.body);
  if m is distinct from new.body then new.body := m; new.masked := true; end if;
  new.updated_at := now();
  return new;
end $$;
commit;
notify pgrst, 'reload schema';
