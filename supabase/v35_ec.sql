-- v35：EC の部屋（段階1）。商品ページの5行・作り手の了解・預かり、AI の文言の案、売り場の出品項目（記入代行）
-- v34 のあとに一度だけ実行する。足すだけ。何度流しても同じ結果になる。
--
-- だれが使うか：運営（admin・SandBoxConnections）だけ。日本エージェンシー（partner）・学生・ログインなしは何も見えない
--   EC は SBC の事業で、卸値・預かり・精算を扱うため（卸値を admin だけにした v11 と同じ考え方）
-- 商品そのもの（名前・写真・素材）は今までどおり products・product_materials を使う。ここには EC にだけ要るものを足す
--
-- 決まり
--   - 5行は「だれが・どこで・どうやって・なぜこの値段か・選んだ理由」。英語（en）と日本語（ja）。1行300字まで
--   - 文言の案と出品項目には、メールアドレスと電話番号を入れない（v34 の mask_contacts と同じ決まり）
--   - 出品項目の HS コードは、AI が「入れた」ことにしない（推測か空欄。人が確かめて「確認済み」にする）
--   - 空欄は値を持たない。確認済みは値と確かめた人を持つ

-- ---------------------------------------------------------------------------
-- 5行の形を確かめる（キーは5つだけ・中は en / ja の文字・それぞれ300字まで）
create or replace function public.ec_lines_ok(l jsonb) returns boolean
language sql immutable as $$
  select jsonb_typeof(l) = 'object'
     and not exists (select 1 from jsonb_object_keys(l) k where k not in ('who','where','how','price','pick'))
     and not exists (
       select 1 from jsonb_each(l) e
       where jsonb_typeof(e.value) <> 'object'
          or exists (select 1 from jsonb_each(e.value) x where x.key not in ('en','ja') or jsonb_typeof(x.value) <> 'string' or char_length(x.value #>> '{}') > 300)
     );
$$;

-- 文にメール・電話番号が入っていないか（v34 の mask_contacts で伏せる所があれば「入っている」）
create or replace function public.ec_no_contacts(t text) returns boolean
language sql stable as $$ select coalesce(t, '') = public.mask_contacts(coalesce(t, '')) $$;

-- ---------------------------------------------------------------------------
-- 商品ごとの EC の情報（1商品に1行）
create table if not exists public.ec_items (
  product_id     text primary key references public.products(id) on delete cascade,
  lines          jsonb not null default '{}'::jsonb check (public.ec_lines_ok(lines)),
  consent_name   boolean not null default false,   -- 作り手の名前を載せてよい
  consent_photo  boolean not null default false,   -- 写真を載せてよい
  consent_method boolean not null default false,   -- 製法の説明を載せてよい
  consent_on     date,                             -- 了解をもらった日
  consent_note   text not null default '' check (char_length(consent_note) <= 200),  -- 例：電話・岡本
  supply         text not null default '委託' check (supply in ('委託', '買い取り')),
  consigned_qty  integer not null default 0 check (consigned_qty between 0 and 100000),  -- 預かった数（委託）
  updated_by     text not null default '',
  updated_at     timestamptz not null default now(),
  check (public.ec_no_contacts(lines::text) and public.ec_no_contacts(consent_note))
);

-- AI（または人）が作った文言の案。用途ごと・売り場ごと・言葉ごとに「使う」は1つだけ
create table if not exists public.ec_copies (
  id          text primary key default ('ec' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  product_id  text not null references public.products(id) on delete cascade,
  use         text not null check (use in ('商品ページ', 'SNS', 'バイヤーへのメール', '展示会')),
  channel     text not null default '' check (channel in ('', 'lazada', 'shopee', 'alibaba')),
  lang        text not null default 'en' check (lang in ('en', 'ja')),
  tone        text not null default 'soft' check (tone in ('soft', 'formal')),
  title       text not null default '' check (char_length(title) <= 255),     -- 商品ページの題・メールの件名
  body        text not null check (char_length(body) between 1 and 3000),
  chosen      boolean not null default false,
  made_by     text not null default 'AI' check (made_by in ('AI', '人')),
  model       text not null default '' check (char_length(model) <= 80),
  created_by  text not null default '',
  created_at  timestamptz not null default now(),
  check (use = '商品ページ' or channel = ''),
  check (public.ec_no_contacts(title) and public.ec_no_contacts(body))
);
create index if not exists ec_copies_product_idx on public.ec_copies(product_id, use, channel, lang, created_at desc);
create unique index if not exists ec_copies_one_chosen on public.ec_copies(product_id, use, channel, lang) where chosen;

-- 売り場の出品項目（記入代行）。1商品・1売り場・1項目に1行
create table if not exists public.ec_fields (
  product_id  text not null references public.products(id) on delete cascade,
  channel     text not null check (channel in ('lazada', 'shopee')),
  key         text not null check (key in ('title','category','brand','material','size','weight','origin','price','stock','care','ship_days','hs_code','description')),
  value       text not null default '' check (char_length(value) <= 3000),
  source      text not null default '' check (char_length(source) <= 100),   -- 値の出どころ（例：5行（どこで））
  state       text not null default '空欄' check (state in ('AI', '推測', '空欄', '確認済み')),
  checked_by  text not null default '',
  checked_at  timestamptz,
  updated_by  text not null default '',
  updated_at  timestamptz not null default now(),
  primary key (product_id, channel, key),
  check (state <> '空欄' or value = ''),
  check (state = '空欄' or value <> ''),
  check (key <> 'hs_code' or state in ('空欄', '推測', '確認済み')),
  check (public.ec_no_contacts(value))
);

-- だれがいつ直したか・確かめたかは、データベースが入れる（画面の値は使わない）
create or replace function public.ec_stamp() returns trigger
language plpgsql as $$
declare who text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if tg_table_name = 'ec_copies' then
    if tg_op = 'INSERT' then new.created_by := who; new.created_at := now();
    else new.created_by := old.created_by; new.created_at := old.created_at; end if;
    return new;
  end if;
  new.updated_by := who; new.updated_at := now();
  if tg_table_name = 'ec_fields' then
    if new.state = '確認済み' and (tg_op = 'INSERT' or old.state <> '確認済み' or old.value <> new.value) then
      new.checked_by := who; new.checked_at := now();
    elsif new.state = '確認済み' then
      new.checked_by := old.checked_by; new.checked_at := old.checked_at;
    else
      new.checked_by := ''; new.checked_at := null;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists ec_items_stamp on public.ec_items;
create trigger ec_items_stamp before insert or update on public.ec_items for each row execute function public.ec_stamp();
drop trigger if exists ec_copies_stamp on public.ec_copies;
create trigger ec_copies_stamp before insert or update on public.ec_copies for each row execute function public.ec_stamp();
drop trigger if exists ec_fields_stamp on public.ec_fields;
create trigger ec_fields_stamp before insert or update on public.ec_fields for each row execute function public.ec_stamp();

-- ---------------------------------------------------------------------------
-- 権限：運営（admin）だけ。2026-10-30 以降の Supabase は新しい表に権限を自動で付けないので、ここで付ける
grant select, insert, update, delete on public.ec_items, public.ec_copies, public.ec_fields to authenticated;
revoke all on public.ec_items, public.ec_copies, public.ec_fields from anon;
alter table public.ec_items  enable row level security;
alter table public.ec_copies enable row level security;
alter table public.ec_fields enable row level security;

drop policy if exists ec_items_internal on public.ec_items;
create policy ec_items_internal on public.ec_items for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists ec_copies_internal on public.ec_copies;
create policy ec_copies_internal on public.ec_copies for all to authenticated using (public.is_internal()) with check (public.is_internal());
drop policy if exists ec_fields_internal on public.ec_fields;
create policy ec_fields_internal on public.ec_fields for all to authenticated using (public.is_internal()) with check (public.is_internal());

grant execute on function public.ec_lines_ok(jsonb), public.ec_no_contacts(text) to authenticated;
