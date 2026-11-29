-- v7：業界の概況一覧に「要点」（結論を一行で）を追加
-- v6 のあとに一度だけ実行する。中身は公開リポジトリに置かず、SQLエディタから直接入れる。
alter table public.market_overviews add column if not exists key_point text not null default '';
