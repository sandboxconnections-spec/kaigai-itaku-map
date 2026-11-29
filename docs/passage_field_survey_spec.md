# PASSAGE「現地調査モード」追加仕様（社内ツール連携用）

対象：PASSAGE（https://sandboxconnections-spec.github.io/passage/ ／ Flutter ＋ Supabase `kidpprgynimmkvrfkdlx`）
目的：2×2インターンシップの学生が海外の売場で日本の商品を撮影すると、**製造会社**と**輸入者（インポーター）**が読み取られ、社内ツール（委託案件マップ）の「関連企業・商品」「海外インポーター」に毎朝自動で反映される。

学生は PASSAGE だけを使う。社内ツールにはログインしない。

---

## 1. 結論（PASSAGE 側でやること）

| # | 作業 | 規模の目安 |
|---|---|---|
| 1 | テーブル `field_observations` と非公開バケット `field-photos` を作る（下の SQL） | 小 |
| 2 | Edge Function `ocr-extract` に `mode: "field_survey"` を追加（複数画像対応） | 中 |
| 3 | アプリに「現地調査」画面を追加（撮影 → 読み取り → 確認・修正 → 保存） | 中 |
| 4 | 社内ツールの同期処理が PASSAGE を読めるよう、PASSAGE の **service_role キー**を社内ツールの GitHub Secrets に `PASSAGE_SERVICE_ROLE_KEY` として登録する（代表者が手で行う） | 小 |

社内ツール側（同期処理・画面）は実装済み。PASSAGE にこの表ができた翌朝から自動で取り込みが始まる。

---

## 2. 学生の操作の流れ

1. ホームに **「現地調査」** ボタンを置く（ログイン済みの学生だけ表示）。
2. 撮影は **2〜3枚**：①正面（ブランド・商品名）②裏面ラベル（製造者・輸入者のシール）③値札（任意）。
3. 「読み取る」→ `ocr-extract`（`mode: "field_survey"`）が項目を返す。
4. 確認画面で学生が直す。必須は「国」「商品名」だけ。読み取れなかった項目は空欄のままでよい。
5. 店名・都市は前回の値を初期値にする（同じ店で何品も撮るため）。
6. 「保存」→ 写真を `field-photos` に、内容を `field_observations` に保存。電波が無い場所では端末に貯めて、つながったら送る（できれば）。

**撮影時の注意（画面に表示）**：人の顔・店員・レシートの個人情報を写さない。店内撮影が禁止の店では撮らない。

---

## 3. PASSAGE 側の SQL（Supabase の SQL エディタで一度だけ）

```sql
create table if not exists public.field_observations (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users(id),
  captured_by_name  text default '',          -- 表示名だけ（メールは社内ツールへ渡さない）
  country           text not null,            -- 撮影した国（日本語：タイ、ベトナム…）
  city              text default '',
  store             text default '',
  photo_path        text default '',          -- field-photos バケット内のパス（1枚目）
  photo_paths       text[] default '{}',      -- 全写真
  fields            jsonb not null default '{}'::jsonb,  -- 4. の形
  captured_at       timestamptz default now(),
  created_at        timestamptz default now()
);
alter table public.field_observations enable row level security;
-- 学生は自分の記録だけ作成・閲覧・修正できる（社内ツールの同期は service_role で全件を読む）
create policy fo_insert on public.field_observations for insert to authenticated with check (user_id = auth.uid());
create policy fo_select on public.field_observations for select to authenticated using (user_id = auth.uid());
create policy fo_update on public.field_observations for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.field_observations to authenticated;

-- 写真置き場（非公開）。パスは <user_id>/<観察id>/<番号>.jpg
insert into storage.buckets (id, name, public) values ('field-photos', 'field-photos', false) on conflict do nothing;
create policy fp_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'field-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy fp_select on storage.objects for select to authenticated
  using (bucket_id = 'field-photos' and (storage.foldername(name))[1] = auth.uid()::text);
```

---

## 4. `fields`（読み取り結果）の形 ＝ 社内ツールとの約束

社内ツールの同期（`scripts/sync_passage.mjs`）はこのキー名で読む。値が無いときはキーごと省くか空文字にする。

```json
{
  "product_name": "米菓 しょうゆ味",
  "product_name_en": "Rice Cracker Soy Sauce",
  "brand": "○○",
  "category": "food",
  "hs_code": "1905.90",
  "manufacturer_name": "○○製菓株式会社",
  "manufacturer_address": "新潟県○○市…",
  "importer_name": "Daisho (Thailand) Co., Ltd.",
  "importer_address": "Bangkok …",
  "importer_country": "タイ",
  "price": 89,
  "currency": "THB",
  "barcode": "4901234567890",
  "confidence": { "manufacturer_name": 0.9, "importer_name": 0.7 }
}
```

- `category` は PASSAGE の既存区分（food / cosmetic / cutlery / general）。`hs_code` があれば社内ツール側で細かい品目（例：調味料・加工食品、酒・飲料、陶磁器）に振り分ける。
- `barcode` は JAN（45/49 で始まる13桁）を優先。社内ツールはこれで既存の商品と突き合わせる。

---

## 5. `ocr-extract` の `field_survey` モード

**リクエスト**

```json
{ "mode": "field_survey", "images": [ { "image_base64": "...", "media_type": "image/jpeg" } ], "country_hint": "タイ" }
```

既存の単一画像の呼び方（`image_base64`, `media_type`）はそのまま残す。

**モデルへの指示（例）**

> あなたは海外の小売店で撮影された日本製品のラベルを読む担当です。画像（正面・裏面ラベル・値札）から次の項目を JSON だけで返してください。
> - 製造者（Manufacturer / 製造者 / 販売者 / 製造元）と、その住所
> - 輸入者（Importer / Imported by / Nhà nhập khẩu / ผู้นำเข้า / 수입원 など現地語表記を含む）と、その住所・国
> - 商品名（日本語・英語）、ブランド、JANコード、価格と通貨
> - 「販売者」しか無い場合は manufacturer_name に入れ、confidence を下げる。
> - 見えない項目は推測せず省く。人名・電話番号・メールは返さない。
> - 各項目の確からしさを confidence（0〜1）に入れる。

**レスポンス**：4. の `fields` と同じ形の JSON。

---

## 6. 社内ツールでの振り分け（実装済み・参考）

1. 製造会社名を正規化（株式会社・Co., Ltd. などを除く）して「関連企業」と照合。一致すればそこにぶら下げる。無ければ **「現地調査で追加・要確認」** として新しく作る。
2. 輸入者名を同じく正規化して「海外インポーター」（JETRO バイヤー一覧＋自社追加）と照合。無ければ出どころ「現地調査」で新しく作る。
3. JAN か（会社＋商品名）で「商品」と照合。無ければ商品を作る。
4. 社内ツールの「関連企業・商品 → 現地調査」で、メンバーが **自動分類／確認済み／要確認／対象外** を付ける。

同期は毎朝 6:17（日本時間）と手動実行。PASSAGE 側で表が無い間は「まだ無い」と記録して終わる。

---

## 7. 受け入れ条件

- 学生 A の記録・写真を学生 B が見られない（RLS とバケットの方針で確認）。
- 裏面ラベルの写真 10 枚で、製造者名・輸入者名が 7 割以上正しく読める（要確認：実地の写真で検証する）。
- 保存した翌朝、社内ツールの「現地調査」に写真つきで出て、製造会社・インポーターに結び付いている。
- 社内ツールへは学生の表示名だけが渡り、メールアドレス・電話番号は渡らない。

---

## 8. 未確定（要確認）

- PASSAGE の商品画像バケット名（社内ツールの GitHub の Variables に `PASSAGE_BUCKET` として登録。未登録なら `product-images` を仮定）。
- 学生のアカウントの種類（PASSAGE の profiles に「学生」区分を足すか）。
- 撮影した店で公開できない写真の扱い（社内ツールでは非公開・メンバーのみ閲覧）。
