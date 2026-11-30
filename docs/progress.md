# 進み具合（社内システム完成までの指示書 v1.1）

本番のデータベースの変更は `docs/changes/` に残す。

## 段階1（2026-11-30）

- やったこと：
  - v10（PASSAGE の受け皿）を本番に流した
  - 卸値を admin だけの表へ分け、partner から隠した（v11）。画面と移行スクリプトも合わせた
  - PASSAGE のデータを本体へ移した（ブラウザの SQL エディタで。パスワードは使っていない）
  - 移行スクリプトに `--skip-files` を足した
- 完了条件の結果：
  - 表ごとの件数：すべて一致（下に貼る）
  - 置き場の無い列：0
    - PASSAGE の表は17で、対応表と同じ
    - 11/30 0:55 の試し流し：置き場の無い列 0・本番に無い表 なし
  - 「すべて一致：はい」：参照データ4表は全列まで一致。商品は0件なので、無作為5件は無し
  - partner で卸値が見えない・書き換えられない
    - API：試験用の partner で確かめた（下に貼る）
    - 画面：デモで確かめた（partner の一覧に「卸」が無い・編集画面に卸値の欄が無い・保存はできる）

```
○ countries → export_countries 6/6
○ tariff_rates → export_tariff_rates 21/21
○ required_field_defs → export_required_fields 13/13
○ reg_rules → export_reg_rules 17/17
○ organizations → passage_raw 1/1
○ profiles → passage_raw 2/2
○ org_invites → passage_raw 1/1
○ profiles（owner・staff）→ members（admin） 2/2
○ 中身の一致（参照データ4表の全列） 1/1

partner: products の wholesale_price 列 = 0（列が無い）
partner: product_wholesale を読めた行 = 0
partner: 卸値を足す = 断られた（row-level security）

画面（デモ）
[admin] 一覧に「卸」: ある ／ 編集画面に卸値の欄: ある ／ 保存: できた
[partner] 一覧に「卸」: 無い ／ 編集画面に卸値の欄: 無い ／ 保存: できた
```

- 残り・気になること：
  - PASSAGE は動いたまま（試し流しのために再開されている）。パスワードの作り直しと停止は PASSAGE 側で行う
  - 移行スクリプト（`scripts/migrate_from_passage.mjs`）は、商品などが0件だったため本番では使わなかった。手元の試験では、件数・全列・写真まで一致している。段階6で消す
