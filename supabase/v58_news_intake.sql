-- v58：月2回のニュースの下調べを、自動で海外ニュース（v57）に入れられるようにする（scripts/news_intake.mjs・GitHub Actions の service_role）
-- できるのは「読む」と「足す」だけ。直す・確認済みにする・消すことはできない。入ったものは、v57 の決まりで必ず「未確認」になる
-- v57 のあとに流す。何度流しても同じになる。戻すとき：revoke select, insert on public.news_items from service_role;
revoke all on public.news_items from service_role;
grant select, insert on public.news_items to service_role;
notify pgrst, 'reload schema';
