-- v52：EC に写真・PDF・ヒアリングの文字起こしから入れる ＋ 送料の目安 ＋ アリババの出品項目
--   ec_items に、大きさ・重さ・お手入れ・作った国を足す。ec_fields は売り場にアリババを足し、アリババだけの項目を足す
--   ec_items は運営だけが読める表（v35 の決まりのまま）。資料そのもの（写真・PDF・文字起こし）は、どの表にも残さない
-- v51 のあとに流す。何度流しても同じになる。今ある行は変えない。前の画面もそのまま動く
begin;
alter table public.ec_items add column if not exists size_text   text not null default '';
alter table public.ec_items add column if not exists weight_text text not null default '';
alter table public.ec_items add column if not exists width_mm    integer;
alter table public.ec_items add column if not exists depth_mm    integer;
alter table public.ec_items add column if not exists height_mm   integer;
alter table public.ec_items add column if not exists weight_g    integer;
alter table public.ec_items add column if not exists care        text not null default '';
alter table public.ec_items add column if not exists made_in     text not null default '';
alter table public.ec_items drop constraint if exists ec_items_spec_ok;
alter table public.ec_items add constraint ec_items_spec_ok check (
  char_length(size_text) <= 200 and char_length(weight_text) <= 100 and char_length(care) <= 300 and char_length(made_in) <= 80
  and coalesce(width_mm, 1) between 1 and 3000 and coalesce(depth_mm, 1) between 1 and 3000 and coalesce(height_mm, 1) between 1 and 3000
  and coalesce(weight_g, 1) between 1 and 100000
  and public.ec_no_contacts(size_text) and public.ec_no_contacts(weight_text) and public.ec_no_contacts(care) and public.ec_no_contacts(made_in));
alter table public.ec_fields drop constraint if exists ec_fields_channel_check;
alter table public.ec_fields add constraint ec_fields_channel_check check (channel in ('lazada', 'shopee', 'alibaba'));
alter table public.ec_fields drop constraint if exists ec_fields_key_check;
alter table public.ec_fields add constraint ec_fields_key_check check (
  key in ('title','category','brand','material','size','weight','origin','price','care','hs_code','description')
  or (channel <> 'alibaba' and key in ('stock','ship_days'))
  or (channel = 'alibaba' and key in ('keywords','moq','lead_time','packaging','supply','sample','certs')));
commit;
notify pgrst, 'reload schema';
