-- =============================================================
-- v17：記録の確認（岡本さんの改善要望 2026-12-01）
--   1) 現地の写真（field_observations）にも「未確認／確認済み／差し戻し」を持たせる
--      これまで写真の記録には確認の欄が無く、運営の記録一覧で確認できなかった
--      ※ 机上調査中の写真（資料のスクリーンショット・見本の商品）は、アプリ側で
--        調査記録（research_records・机上調査・未確認）として入れるように直した（v17 と同時）
--   2) 課題の順番を、調査計画の「順」で決める（机上調査は先のまま）
--      これまでは 机上調査 → 店頭調査 → 聞き取り に固定で、設定の「順」を変えても変わらなかった
--   3) 標準の調査計画（設定）の初期値を「聞き取り（消費者）→ 店頭調査」の順にする
--      ※ すでに担当企業に写した調査計画は変えない（調査中の学生の課題の順番が途中で変わらないように）
-- 2回流しても壊れない
-- =============================================================

-- 1) 現地の写真の確認の欄
alter table public.field_observations add column if not exists review_status text not null default '未確認';
alter table public.field_observations add column if not exists review_note text not null default '';
alter table public.field_observations add column if not exists reviewed_by text not null default '';
alter table public.field_observations add column if not exists reviewed_at timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'field_observations_review_status_check') then
    alter table public.field_observations add constraint field_observations_review_status_check check (review_status in ('未確認', '確認済み', '差し戻し'));
  end if;
end $$;

-- 学生が入れるときは、確認の欄は必ず「未確認」・空（学生は写真の記録を直せない＝v14のまま）
create or replace function public.field_observations_student_guard() returns trigger
language plpgsql as $$
begin
  if not public.is_student() then return new; end if;
  if tg_op = 'INSERT' then
    new.passage_id := null; new.captured_by := '調査アプリ'; new.status := '自動分類'; new.photo_url := '';
    new.company_id := null; new.product_id := null; new.importer_id := null;
    new.review_status := '未確認'; new.review_note := ''; new.reviewed_by := ''; new.reviewed_at := null;
    if new.captured_at is null then new.captured_at := now(); end if;
  else
    raise exception '写真の記録は運営が整理します';
  end if;
  return new;
end $$;

-- 2) 課題の順番（机上調査 → 「順」の小さい順 → まとめ）
create or replace function public.student_tasks(p_student_id text default null)
returns table (seq int, task_key text, project_id text, client_name text, kind text, target text, topic text, goal int,
               record_count int, status text, review_note text, is_current boolean)
language plpgsql stable security definer set search_path = public as $$
declare sid text; cur_found boolean := false; r record; st text; note text; i int := 0;
begin
  sid := case when p_student_id is not null and public.is_internal() then p_student_id else public.my_student_id() end;
  if sid is null then return; end if;
  for r in
    with pr as (select ps.project_id, p.client_name from public.project_students ps join public.projects p on p.id = ps.project_id where ps.student_id = sid),
    items as (
      select 0 as ord, 0 as sub, 'learning' as key, null::text as pid, ''::text as cname, '前提知識' as kind, ''::text as target, '学習キットを読み、要点を話して提出する' as topic, 1 as goal
      union all
      -- 机上調査を先に、そのあと（店頭調査・聞き取り）は調査計画の「順」の小さい順（v17。それまでは店頭調査→聞き取りに固定していた）
      select case pi.kind when '机上調査' then 1 else 2 end, pi.sort, pi.id, pi.project_id, pr.client_name, pi.kind, pi.target, pi.topic, pi.goal
      from public.research_plan_items pi join pr on pr.project_id = pi.project_id
      union all
      select 3, 0, 'summary:' || pr.project_id, pr.project_id, pr.client_name, 'まとめ', '', '調べたことを、調査報告書の形にまとめて提出する', 1 from pr
    )
    select * from items order by ord, sub, cname, key
  loop
    i := i + 1; note := '';
    if r.key = 'learning' then
      select case when bool_or(ls.status = '確認済み') then '確認済み'
                  else (array_agg(ls.status order by ls.created_at desc))[1] end,
             (array_agg(ls.review_note order by ls.created_at desc))[1]
        into st, note from public.learning_submissions ls where ls.student_id = sid;
      st := case st when '確認済み' then '確認済み' when '未確認' then '提出済み' when '差し戻し' then '差し戻し' else null end;
    else
      select p.status, p.review_note into st, note from public.student_task_progress p where p.student_id = sid and p.task_key = r.key;
    end if;
    seq := i; task_key := r.key; project_id := r.pid; client_name := r.cname; kind := r.kind; target := r.target; topic := r.topic; goal := r.goal;
    record_count := case when r.key = 'learning' then (select count(*) from public.learning_submissions where student_id = sid)
                          else (select count(*) from public.research_records rr where rr.student_id = sid and rr.plan_item_id = r.key)
                             + (select count(*) from public.field_observations fo where fo.student_id = sid and fo.plan_item_id = r.key) end;
    review_note := coalesce(note, '');
    if st = '確認済み' then status := '確認済み'; is_current := false;
    elsif not cur_found then cur_found := true; is_current := true; status := coalesce(st, '取り組み中');
    else status := '未開放'; is_current := false; end if;
    return next;
  end loop;
end $$;

-- 3) 標準の調査計画の初期値：聞き取り（消費者）を店頭調査より前に（初期値のまま＝順が30のときだけ）
update public.research_plan_template set sort = 15, updated_at = now()
where kind = 'インタビュー' and target = '消費者' and sort = 30;

-- （任意）もう写した企業の計画も同じ順番にするとき：下の1行の先頭の「-- 」を外して流す。
-- 標準の順（消費者への聞き取り=30）のまま残っている行だけを 15 にする。運営が「順」を変えた行は触らない。
-- update public.research_plan_items set sort = 15 where kind = 'インタビュー' and target = '消費者' and sort = 30;
