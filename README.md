# 海外展開 委託案件マップ（Webアプリ）

国・自治体の海外展開まわりの委託、事務局、執行団体の公募を、都道府県ごとに地図で見るアプリ。
社内ツールとして、登録メンバー（SBC・日本エージェンシー）だけがログインして使える。

公開URL：https://sandboxconnections-spec.github.io/kaigai-itaku-map/ （2026年11月にSandBoxのGitHubアカウントへ移管）

| 機能 | 内容 |
|---|---|
| 社内の状況 | 未検討／検討中／応募予定／応募済み／受託／見送り を案件ごとに記録 |
| 担当者とメモ | 担当者（メンバーから選ぶ）、締切日、メモ（メンバーだけが見られる） |
| 締切の通知 | 「検討中」「応募予定」の案件を、締切の7・3・1日前と当日の朝8時にメール |
| 公募の定期チェック | 登録した公募ページを巡回し、新しいリンクを「新着候補」に入れる（12〜4月は毎週月曜、5〜11月は毎月1日） |
| 案件の追加 | 手入力、または新着候補から「採用して追加」 |
| 海外展示会マップ | 業態と商品を入れると、ジェトロの展示会・商談会（全件）と出展支援の見本市を合う順に世界地図と一覧で出す |
| 海外インポーター | ジェトロの参加バイヤー一覧＋社内で追加した企業を、品目・国・業種で検索。状況・担当・メモを残せる。外部データベースへの検索リンク付き |

設定をしないで開くと **デモモード**（調査した80件を表示、状況やメモはその端末にだけ保存）で動く。

## 構成

```
app/                 公開するページ（GitHub Pages）
  index.html, app.js, style.css
  config.js          Supabase の URL と anon key（空ならデモモード）
  data/seed.json     調査データ（2026年11月27日時点、80件）
  data/japan.json    都道府県の地図データ
supabase/
  schema.sql         テーブルと権限（最初に1回）
  seed.sql           調査データの投入（schema のあとに1回）
scripts/
  notify.mjs         締切通知
  crawl.mjs          公募の定期チェック
  sources.json       巡回する公募ページの一覧（ここを足していく）
.github/workflows/
  pages.yml          app/ を GitHub Pages に公開
  notify.yml         締切通知（毎朝）
  crawl.yml          定期チェック
```

誰が何を見られるか（Supabase の RLS で強制）

| データ | 閲覧 | 編集 |
|---|---|---|
| 案件（公開情報・締切日） | 誰でも | メンバーだけ |
| 状況・担当者・メモ | メンバーだけ | メンバーだけ |
| 新着候補 | メンバーだけ | メンバーだけ |
| メンバー名簿 | メンバーだけ | Supabase の管理画面だけ |

## セットアップ（30〜40分）

### 1. Supabase

1. 新しいプロジェクトを作る（PASSAGE とは分ける。リージョンは Tokyo）。
2. SQL Editor で `supabase/schema.sql` → `supabase/seed.sql` の順に実行する。
3. 同じく SQL Editor でメンバーを登録する。
   ```sql
   insert into public.members (email, name, org) values
     ('中村さんのメール', '中村', 'SBC'),
     ('岡本さんのメール', '岡本', 'SBC'),
     ('エージェンシー担当のメール', '担当者名', '日本エージェンシー');
   ```
4. Authentication → URL Configuration の **Site URL** と **Redirect URLs** に、公開する URL（例 `https://<ユーザー名>.github.io/kaigai-itaku-map/`）を入れる。
5. Project Settings → API で次の3つを控える：Project URL、anon public key、service_role key。

### 2. メール（Resend）

1. Resend に登録し、送信元ドメイン（例 sandboxconnections の独自ドメイン）を追加する。表示された DNS レコードをお名前.com に登録する。
2. API キーを作って控える。
3. ログイン用メールも同じ Resend から送ると届きやすい：Supabase の Authentication → Emails → SMTP Settings に Resend の SMTP 情報を入れる（Supabase 標準の送信は1時間あたりの上限が小さい。上限値は要確認）。

### 3. GitHub

1. このフォルダを新しいリポジトリ（例 `kaigai-itaku-map`）として push する。無料プランで Pages を使うならリポジトリは公開にする（非公開での Pages は有料プラン。要確認）。公開しても秘密の鍵はコードに入っていない。
2. Settings → Pages → Source を **GitHub Actions** にする。
3. Settings → Secrets and variables → Actions に登録する。

   | 種類 | 名前 | 値 |
   |---|---|---|
   | Variables | `SUPABASE_URL` | Project URL |
   | Variables | `SUPABASE_ANON_KEY` | anon public key（公開してよい鍵） |
   | Variables | `APP_URL` | 公開URL（通知メールのリンクに使う） |
   | Variables | `NOTIFY_TO` | 毎回受け取る人のメール（カンマ区切り。例 中村さん） |
   | Variables | `MAIL_FROM` | 送信元（例 `委託案件マップ <notice@独自ドメイン>`） |
   | Secrets | `SUPABASE_SERVICE_ROLE_KEY` | service_role key（**絶対に公開しない**） |
   | Secrets | `RESEND_API_KEY` | Resend の API キー |

4. Actions タブで「公開（GitHub Pages）」を手動実行する。数分で URL が出る。
5. 「締切通知」「公募の定期チェック」も一度手動実行して、ログに失敗がないか確かめる。

独自ドメイン（例 `itaku.独自ドメイン`）にするときは、Pages の Custom domain に入れ、お名前.com で CNAME を `<ユーザー名>.github.io` に向ける。そのあと Supabase の Redirect URLs も新しいURLに直す。

## 使い方

- **ログイン**：右上の「ログイン」→ メールアドレス → 届いたリンクを開く。名簿にないアドレスは閲覧だけになる。
- **締切を入れる**：案件カードの「担当・締切・メモ」で締切日を入れて保存。状況を「検討中」か「応募予定」にすると通知の対象になり、画面上部の「締切が近い案件」にも出る。
- **新着候補**：上部の「新着候補」タブ。中身を確かめて「採用して追加」か「対象外」。
- **巡回先を増やす**：`scripts/sources.json` に1件ずつ足す。

  ```json
  { "label": "富山県 公募型プロポーザル", "url": "https://...", "pref": "16" }
  ```
  `pref` は都道府県コード（国は `"00"`）。一覧ページから年別ページなどをたどるときは `"follow": "2027年"` のように、たどるリンクの文字を正規表現で書く。

## 注意

- `sources.json` の初期4件のうち、農水省・観光庁の3件は2026年11月時点でページの存在を確かめた。経産省の公募ページは確認できていない（要確認）。都道府県は公募の一覧ページが県ごとにばらばらなので、狙う県（石川・富山・福井など）から足していく。
- 巡回は「海外・輸出・販路・インバウンド…」と「公募・委託・プロポーザル…」の両方を含むリンクを拾う単純な仕組み。取りこぼしと関係ない候補は出る前提で、最後は人が判断する。
- Supabase の無料プランは一定期間アクセスがないと停止する（期間は要確認）。毎朝の締切通知が Supabase にアクセスするので、通常は止まらない。
- 調査データの公募月・金額は令和8年度の実績で、来年度も同じとは限らない。

## 海外展示会マップのデータ

- 元データは `scripts/fairs/build_fairs.py` に書いてある（ジェトロ「出展支援する展示会（年間予定）」、農林水産食品部の出品案内の有望商品、2027年度海外見本市計画、イベント情報の出展募集ページ）。
- 展示会を足すときは `F` に1行足し、都市が新しければ `CITY` に緯度経度を足して `python3 scripts/fairs/build_fairs.py` を実行し、`app/data/fairs.json` を push する。
- 定期チェックはジェトロのイベント情報から「出展募集」の展示会も拾い、新着候補に入れる（ジェトロのサイトが GitHub Actions から読めるかは要確認）。
- 世界地図は Natural Earth（world-atlas 110m）を Natural Earth I 図法で描いている。ジェトロの見本市データベース（J-messe）は、2026年11月時点でジェトロのサイトが暫定運用中で開けなかった。

## v2（2026年11月28日）：全ページをメンバー限定に

SQL Editor で `supabase/v2_members_only.sql` → `supabase/fairs_seed.sql` → `supabase/importers_seed.sql` の順に実行する。

- 公開サイト（GitHub Pages）には地図の形のデータだけを置き、案件・展示会・インポーターは Supabase からメンバーにだけ返す。
- ただしリポジトリは公開なので、`supabase/*.sql` と `dev-data/` の調査データ（どれも公開情報から集めたもの）は GitHub 上で見える。隠したいときはリポジトリを非公開にし、GitHub Pro か Cloudflare Pages で公開する（要確認）。
- 展示会：`scripts/fairs/jetro_tradefair_20261128.txt`（ジェトロ「展示会・商談会」全116件）と年間予定を `build_fairs.py` で統合。
- インポーター：`scripts/importers/build_importers.py` にジェトロ食品輸出商談会の参加バイヤー一覧（5回分・77社）を入れている。一覧は他の商談会（関西・東海・広島・酒類・陶磁器・テキスタイルなど）にもあり、追加できる。
- 手元で画面を試すときは `dev-data/*.json` を `app/data/` に写し、`config.js` を空にしてデモモードで開く。

## v3：関連企業・商品タブと PASSAGE 連携

- `supabase/v3_companies.sql` を v2 のあとに一度実行する（関連企業・商品・現地調査・同期記録の表。メンバーだけ閲覧・編集）。
- 毎朝 `.github/workflows/sync-passage.yml` が PASSAGE から企業（suppliers）・商品（products）・現地調査（field_observations）を取り込む。担当者の氏名・電話・メールは取り込まない。
- 必要な設定（GitHub → Settings → Secrets and variables → Actions）
  - Secrets：`SUPABASE_SERVICE_ROLE_KEY`（社内ツール）、`PASSAGE_SERVICE_ROLE_KEY`（PASSAGE）
  - Variables：`SUPABASE_URL`、`PASSAGE_URL`＝`https://kidpprgynimmkvrfkdlx.supabase.co`、任意で `PASSAGE_BUCKET`（商品画像）・`PASSAGE_OBS_BUCKET`（現地調査の写真、既定 field-photos）
- PASSAGE 側に必要な追加（現地調査モード）は `docs/passage_field_survey_spec.md`。
- 試運転：`node scripts/sync_passage.mjs --dry-run`

## v4：案件ボード・見込み客（日本エージェンシーと共同）

- `supabase/v4_projects.sql` を v3 のあとに一度実行する。
- `members.role`：`admin`＝SandBoxConnections（全タブ）、`partner`＝日本エージェンシーなど（案件・海外展示会・海外インポーター・関連企業。国内自治体案件と新着候補は見えない）。既存のメンバーは admin。
- パートナーの追加：`insert into public.members (email, name, org, role) values ('…', '氏名', '日本エージェンシー', 'partner');`
- 「案件」タブ：見込み客（問い合わせ→個別相談→提案・見積→契約）、進行中の案件（STEP1〜5。色は報告書と同じ）、確認事項（全案件の期限順）、納品完了・保留・失注。
- 標準の日程（20・11・45・31・30日）と標準の確認事項は、報告書サンプルに合わせた。
