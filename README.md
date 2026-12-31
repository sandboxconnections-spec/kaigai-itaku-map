# まるごと海外事業部社内ツール（旧：委託案件マップ）

まるごと海外事業部の4つのアプリのうち、運営（SandBoxConnections・日本エージェンシー）が調査を管理する画面。リポジトリ名と公開URL（`kaigai-itaku-map`）は変えていない。

| | 学生が使う | 運営が使う |
|---|---|---|
| 留学 | CrossBorder for Study | CrossBorder for Study 管理画面 |
| 調査 | CrossBorder for Student（調査アプリ・旧 PASSAGE の後継） | **まるごと海外事業部社内ツール（このリポジトリ）** |

国・自治体の海外展開まわりの委託、事務局、執行団体の公募を、都道府県ごとに地図で見るアプリ。
社内ツールとして、登録メンバー（SBC・日本エージェンシー）だけがログインして使える。

公開URL：https://sandboxconnections-spec.github.io/kaigai-itaku-map/ （2026年11月にSandBoxのGitHubアカウントへ移管）

| 機能 | 内容 |
|---|---|
| 社内の状況 | 未検討／検討中／応募予定／応募済み／受託／見送り を案件ごとに記録 |
| 担当者とメモ | 担当者（メンバーから選ぶ）、締切日、メモ（メンバーだけが見られる） |
| 締切の通知 | 「検討中」「応募予定」の案件を、締切の7・3・1日前と当日の朝8時にメール |
| 公募の定期チェック | 登録した公募ページを巡回し、新しいリンクを「新着候補」に入れる（毎週月曜） |
| 公募ページの確かめ | 定期チェックと一緒に、登録済みの案件の公募ページを開き、無くなっていたら（404・410）画面に「無くなっている」と出す（v37） |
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
     ('担当者のメール', '氏名', 'SBC'),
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
   | Variables | `MAIL_FROM` | 送信元（例 `まるごと海外事業部社内ツール <notice@独自ドメイン>`） |
   | Secrets | `SUPABASE_SERVICE_ROLE_KEY` | service_role key（**絶対に公開しない**） |
   | Secrets | `RESEND_API_KEY` | Resend の API キー |

4. Actions タブで「公開（GitHub Pages）」を手動実行する。数分で URL が出る。
5. 「締切通知」「公募の定期チェック」も一度手動実行して、ログに失敗がないか確かめる。

独自ドメイン（例 `itaku.独自ドメイン`）にするときは、Pages の Custom domain に入れ、お名前.com で CNAME を `<ユーザー名>.github.io` に向ける。そのあと Supabase の Redirect URLs も新しいURLに直す。

## 使い方

- **はじめての人（新規登録）**：入口かログインの窓の「はじめての人（新規登録）」→ メールアドレス・パスワード（8文字以上）・名前・所属を入れる。確認のメールは使わない（Supabase の Authentication で「Confirm email」はオフ）。**運営（SandBoxConnections の admin）が承認するまで、中身は何も見えない**
- **ログイン**：メールアドレスとパスワード。パスワードを忘れたときは運営（中村）に連絡する
- **前からのメンバーでパスワードが無い人**：ログインの窓の下の「前からのメンバーで、まだパスワードが無い人」→ 届いたリンクを同じブラウザで開く → パスワードを設定する（すでに登録されている人にしか送らない）。あとからは「メンバー」タブの「自分のパスワードを設定・変更」でも変えられる
- **承認・停止（admin だけ）**：「メンバー」タブ（承認待ちの件数がタブに出る）。名前・所属・メールアドレスを見て「協力会社として承認」「社内として承認」「利用停止」。承認したメンバーも、あとから停止・再開できる。停止するとすぐ何も見えなくなる。自分は停止できない。学生は「学生」タブで扱う（v28）
- **締切を入れる**：案件カードの「担当・締切・メモ」で締切日を入れて保存。状況を「検討中」か「応募予定」にすると通知の対象になり、画面上部の「締切が近い案件」にも出る。
- **新着候補**：上部の「新着候補」タブ。題名・締切・掲載日・展示会の会期から、「いま募集中／締切を確かめる／展示会の出展募集／たぶん終わり／終わった」に分けて出す（決まりは `app/cand_rules.js`。AI は使わない）。赤い数字は、見る必要のある件数だけ。「たぶん終わり」（掲載から2か月以上・開催まで2か月を切った）は推測なので「終わった」と分ける。まとめて「対象外」にでき、もとに戻せる（消さない）。定期チェックも、はじめから終わっているものは入れず、農林水産省の表の締切日は題名に足す（`scripts/row_dates.mjs`）。試験：`node supabase/checks/candidates_check.mjs`
- **展示会の申込の時期（2026-12-30・v49）**：定期チェックの `scripts/fair_status.mjs` が、ジェトロの募集ページを開き、「募集は締め切りました」と申込の締切を読む（AI は使わない）。海外展示会の `status`・`recruit`（「2027年1月5日締切」の形）・`jetro` と、新着候補の題名の印（【締切日】【募集終了】）を直す。読めなかった日は前の記録を残す。締め切ったあとのページからは締切日が消えることが多いので、毎週読んで残す。画面は「海外展示会」→「申込の時期順」（`app/fair_apply.js`）。終わったものは前回と同じ月を「目安」に出す。v49 は権限だけ（表・列は増えない）。試験：`node supabase/checks/fair_apply_check.mjs`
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
- 公募ページが無くなった案件（v37）：役所のページは年度替わりなどで消える。`scripts/check_links.mjs` が確かめ、`cases.link_state` に書く。混雑や自動の確認を断るサイトは「無い」と決めず、前の記録を残す。画面は無くなったものだけ「同じ公募を検索する」「当時の写しを探す」を出し、SBC は「担当・締切・メモ・公募ページ」で新しい URL に入れ替えられる（入れ替えると状態は空に戻る）。検索の欄に「リンク切れ」と入れると、無くなったものだけ出る
  - 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v37_prod_status.sql`（読むだけ）→ `supabase/v37_case_links.sql` → もう一度 `v37_prod_status.sql`（3つとも「ある」・案件の件数が前と同じ）→ GitHub Actions「公募の定期チェック」を1回手で動かす。v36 と順番が前後してもよい
  - 流すまでは、今までどおりリンクを出す。戻すとき：`drop trigger trg_cases_link_reset on public.cases; alter table public.cases drop column link_state, drop column link_checked_at;`
  - 試験：`supabase/checks/v37_check.sql`（手元の DB）・`node supabase/checks/check_links_check.mjs`・`scripts/smoke.mjs`。鍵なしで見本の URL を確かめる：`node scripts/check_links.mjs --dry-run`
- 定期チェックはジェトロのイベント情報から「出展募集」の展示会も拾い、新着候補に入れる（ジェトロのサイトが GitHub Actions から読めるかは要確認）。
- 世界地図は Natural Earth（world-atlas 110m）を Natural Earth I 図法で描いている。ジェトロの見本市データベース（J-messe）は、2026年11月時点でジェトロのサイトが暫定運用中で開けなかった。


## v38：月1回の共有と、納品前の確認

- 参加企業の「月1回の共有」：調査中の企業を、遅れている順に1画面に並べる（進み具合・その月の記録・分かったこと・確認事項・次にやること）。日本エージェンシーとの月1回の打ち合わせで見せる。金額・学生の名前・社内の「今日の確認」は出さない
- 手で書くのは「見つかった課題」と「会議で決まったこと」だけ（`month_notes`・調査と月で1行）。もう少し調べたいことは、その場で確認事項に足せる。「会議のあとに送る文をコピー」で文にできる
- 「納品前の確認」：企業に出す前に、SandBoxConnections と日本エージェンシーが同じ5つを見る（`delivery_checks`・会社ごとに1行）。付けられるのは自分の会社の欄だけ（DB でも断る）。そろわないまま「納品完了」にすると1回止めて知らせる（もう一度押せば進める）
- 決まりは `app/monthly.js`（並び・遅れ・文）と `app/delivery.js`（確認の5つ）。5つを変えるときは DB の `delivery_items_ok` も同じにする（試験で確かめる）
- 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v38_prod_status.sql`（読むだけ）→ `supabase/v38_share_and_delivery.sql` → もう一度 `v38_prod_status.sql`（表2つ「ある・RLS on」・決まり 4・ログインなしの権限「なし」・調査の件数が前と同じ）。v36・v37 と順番が前後してもよい
- 流すまで：「月1回の共有」は見られるが、メモの欄と「納品前の確認」は出ない
- 戻すとき：`drop table public.month_notes, public.delivery_checks;`（書いたメモと確認は消える）と `drop function public.my_delivery_side(), public.delivery_items_ok(text[]), public.share_touch();`
- 試験：`supabase/checks/v38_check.sql`（手元の DB で23項目）・`node supabase/checks/monthly_check.mjs`（9本）・`scripts/smoke.mjs`

## v39：成果の目標（KGI・KPI）と、情報の質

- 役割：目的・決めること・判定の線を決めるのは SandBoxConnections と日本エージェンシー、情報を集めるのは学生（12/26 の打ち合わせ）
- 参加企業の「成果（KGI・KPI）」：企業の目標（KGI）→ 成果（商談・取引）→ 答え（買いたい人の割合など・判定の線）→ 情報（人数・計画・そのまま使える形）を1つのカードにつなぐ。今の数字は、調査の記録・聞き取り票・値札の写真から自動で数える
- 決まり：`app/goal.js`（数え方・判定・見立て・逆算）、`app/quality.js`（そのまま使える記録か。社内ツールと学生アプリで同じ）、`app/goal_ui.js`（画面）
  - 型ごとの初めの数字は**目安**（業界の決まった数字ではない）。企業と決めて直す
  - 割合は人数による幅（95%・Wilson）で見て、線をまたぐときは「参考」「まだ言い切れない」と出す。通りがかりの人への調査の、選び方のかたよりは入っていない
  - 判定の線を調査が始まったあとに変えると、その日が出る（時刻は DB が入れる）。見立ては材料で、決めるのは人
  - 「使える情報1件あたりの費用」は社内（SandBoxConnections）だけに出る
- 学生アプリ：課題に「この調査で決めること」の1文を出す。記録するときに、足りないもの（相手の属性・相手の言葉・理由・出どころなど）をその場で出し、足りなければ1回だけ止まる（もう一度押せば送れる）。企業の目標の数字と判定の線は、学生に出さない（答えを寄せないため）
- 調査の記録の一覧：1件ずつ「そのまま使える／あと1つ／足りない」を出し、差し戻すと理由の下書きが入る。「足りない記録だけ」で絞れる
- 報告書（新しい型）：「数字から下書きを入れる」で、数えた数字と判定から、空いている所だけに文と◯△×を入れる（`app/report_fill.js`・決まりだけで作り AI は使わない）。人が書いた文は上書きしない。入れただけでは保存されず、確認済みにもならない。人数が少なく言い切れないものは、線に届いていても △
- 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v39_prod_status.sql`（読むだけ）→ `supabase/v39_project_goals.sql` → もう一度 `v39_prod_status.sql`（表「ある・RLS on」・決まり 1・関数「ある」・ログインなしの権限「なし」・調査の件数が前と同じ）。v35 のあとならよい
- 流すまで：「成果」の切り替えと、学生アプリの1文は出ない。情報の質（足りないものの表示）は、画面を出した時から動く
- 戻すとき：`drop table public.project_goals;` と `drop function public.my_research_purpose(), public.goal_touch(), public.goal_lines(jsonb), public.goal_kpis_ok(jsonb);`（決めた目標は消える）
- 試験：`node supabase/checks/goal_check.mjs`・`supabase/checks/v39_check.sql`（手元の DB）・`scripts/smoke.mjs`

## v2（2026年11月28日）：全ページをメンバー限定に

SQL Editor で `supabase/v2_members_only.sql` → `supabase/fairs_seed.sql` → `supabase/importers_seed.sql` の順に実行する。

- 公開サイト（GitHub Pages）には地図の形のデータだけを置き、案件・展示会・インポーターは Supabase からメンバーにだけ返す。
- ただしリポジトリは公開なので、`supabase/*.sql` と `dev-data/` の調査データ（どれも公開情報から集めたもの）は GitHub 上で見える。隠したいときはリポジトリを非公開にし、GitHub Pro か Cloudflare Pages で公開する（要確認）。
- 展示会：`scripts/fairs/jetro_tradefair_20261128.txt`（ジェトロ「展示会・商談会」全116件）と年間予定を `build_fairs.py` で統合。
- インポーター：`scripts/importers/build_importers.py` にジェトロ食品輸出商談会の参加バイヤー一覧（5回分・77社）を入れている。一覧は他の商談会（関西・東海・広島・酒類・陶磁器・テキスタイルなど）にもあり、追加できる。
- 手元で画面を試すときは `dev-data/*.json` を `app/data/` に写し、`config.js` を空にしてデモモードで開く。
- 自動の確認（2026-12-18）：作業ブランチに push するかプルリクエストを出すと、GitHub Actions「画面の確認」（`.github/workflows/check.yml`）が、JS の文法と、デモ版で画面を開く確かめ（`scripts/smoke.mjs`：④の admin／partner のタブ全部と、③の見本の学生のタブ全部）を走らせる。本番の設定は使わず、公開もしない。手元では `cd scripts && npm ci && node smoke.mjs`（Chrome の場所は `CHROME_PATH`）。新しいタブを足したら自動で対象になる

## v3：関連企業・商品タブと PASSAGE 連携

- `supabase/v3_companies.sql` を v2 のあとに一度実行する（関連企業・商品・現地調査・同期記録の表。メンバーだけ閲覧・編集）。
- （2026-11-29まで）毎朝の同期 `sync-passage.yml` で PASSAGE から取り込む予定だったが、鍵を登録しないまま、PASSAGE を本体へ移す方針になった（指示書 v0.2）。同期の処理は消した（下の v10）。

## v10：PASSAGE の中身を本体へ移す（段階1）

- `supabase/v10_passage_migration.sql`：受け皿。企業・商品に列を足し、担当者の連絡先（admin だけ）・商品の素材・輸出の参照データ4表・退避の表 `passage_raw`（admin だけ）・非公開バケット `product-images`／`passage-documents` を作る。**本番に流すのは管理者（SBC）の確認のあと。**
- `scripts/migrate_from_passage.mjs`：移すスクリプト。PASSAGE は読み取り専用でつなぐ。流すのは管理者（SBC）の手元（鍵の値はチャットにもコミットにも書かない）。
  - 準備：`cd scripts && npm install`。リポジトリの直下に `.env`（コミットしない）を作り、次の名前で値を入れる
    - 試し流し：`PASSAGE_DB_URL`（必須）・`MAIN_DB_URL`（あれば本体の受け皿も確かめる）
    - 本番：上の2つ＋`PASSAGE_URL`・`PASSAGE_SERVICE_ROLE_KEY`・`SUPABASE_URL`・`SUPABASE_SERVICE_ROLE_KEY`
  - 試し流し：`node --env-file=../.env migrate_from_passage.mjs --dry-run` → `scripts/out/` に結果（件数・置き場の無い列・写真の数・バケット）。値（氏名・メール・電話）は出さない
  - 本番：`node --env-file=../.env migrate_from_passage.mjs --apply --roles owner=admin,staff=admin,viewer=partner`（役割の対応は管理者が決める。`--roles` を付けなければメンバーは入れない。参加待ちも入れるなら `--with-invites`）
  - 何度流しても同じ結果。表は1つのトランザクションで書き、失敗したら何も変わらない。最後に件数・無作為5件の全列・写真を突き合わせる
- 商品の写真は、パス（`image_paths`・`label_image_path`）で持ち、画面を出すときに署名付きURLを作る（いままでの同期は8日で切れるURLを入れていた）。

## 段階2：写真を読む部品（ocr-extract）と、商品・企業の編集

- `supabase/functions/ocr-extract/index.ts`：PASSAGE の ocr-extract を移したもの。ログインしたメンバーだけが使える（本体の `is_member()` で確かめる）
  - ラベル：`{ image_base64, media_type }`。返す形は PASSAGE と同じ
  - 現地調査：`{ mode: "field_survey", images: [最大3枚], country_hint }`。返す形は `docs/passage_field_survey_spec.md` の4章。電話・メールの形は返す前に消す
  - 決まりは PASSAGE と同じ：base64 で7,000,000字まで・混雑時は3回やり直す・モデル claude-haiku-4-5
- 置き方：Supabase → Edge Functions → 新しい関数 `ocr-extract` → コードを貼って Deploy。**Verify JWT は OFF**（関数の中でメンバーかを確かめるため）。Secrets に `ANTHROPIC_API_KEY`（値はチャットに貼らない）
- 画面（関連企業・商品）：商品の追加・編集・削除、素材、写真（長辺1600px・品質70に縮めて非公開バケットへ）、「ラベルの写真から読み取る」（45秒で打ち切り。失敗したら手入力で続ける）。企業の編集・削除、担当者の連絡先（admin だけ）
  - v10 が流れるまでは、古い項目だけで動く（区分・荷姿・素材・写真は出さない）
  - 削除と写真の追加は admin だけ

## v35：EC の部屋（HAKKOU JAPAN・段階1と2）

- `supabase/v35_ec.sql` を v34 のあとに一度実行する（何度流しても同じ結果）。表は3つで、見る・直すのは運営（admin）だけ。日本エージェンシー（partner）・学生・ログインなしは何も見えない
  - `ec_items`：商品ごとの5行（だれが・どこで・どうやって・なぜこの値段か・選んだ理由。日本語と英語・1行300字まで）、作り手の了解（名前・写真・製法・日付・どうやって）、仕入れの形（委託・買い取り）と預かった数
  - `ec_copies`：文言の案（商品ページ・SNS・バイヤーへのメール・展示会）。用途・売り場・言葉ごとに「使う」は1つだけ
  - `ec_fields`：売り場（Lazada・Shopee）の出品項目13個。状態は AI・推測・空欄・確認済み。HS コードは「AI が入れた」にできない。確かめた人と時刻は DB が入れる
  - 文言と出品項目にメールアドレス・電話番号は入れられない（v34 の `mask_contacts` と同じ決まり）。買った人の名前・住所・電話を入れる所は作らない
- 画面：上のタブ「EC」（admin だけ）。`app/ec.js`。「商品と5行」「AI 文言作成」「記入代行（出品項目）」の3つ。商品は「関連企業・商品」の `products` を使う。出品用の CSV は13項目すべてを「確認済み」にしたときだけ書き出せる
- AI：`ocr-extract` に `mode: "ec_copy"`（案を3つ）と `mode: "ec_fill"`（13項目の下書き）を足した。運営だけ（`is_internal()` で確かめる）。AI に渡すのは決まった項目だけで、作り手の名前と製法は了解の印があるときだけ。効き目をうたう言葉（抗菌など）は案に注意を出し、出品項目では「推測」にする。Secrets の `ANTHROPIC_API_KEY` は今までのものを使う（新しい鍵は要らない）
- 本番に流す手順（中村さんが承認してから・この順で）
  1. SQL エディタで `supabase/checks/v35_prod_status.sql`（読むだけ）→ 1・2 が「ある」、3 が「ない」を確かめる
  2. SQL エディタで `supabase/v35_ec.sql` を実行
  3. もう一度 `v35_prod_status.sql` → 表3つが「ある・RLS on」、決まり 3、authenticated に DELETE,INSERT,SELECT,UPDATE、anon は なし、行は 0・0・0
  4. Edge Functions → `ocr-extract` → Code で `handler.ts` を貼り替えて「Deploy updates」（`index.ts` は変えない・Verify JWT は OFF のまま・Secrets は触らない）
  5. 公開の画面（GitHub Pages）が新しくなったら、運営のアカウントで「EC」を開き、5行を1つ保存 → 文言の案を1回 → 記入代行を1回。日本エージェンシーのアカウントで「EC」のタブが出ないことも見る
  - 戻すとき：Edge Function は前の版を貼り直す。表は中身が空のうちなら `drop table public.ec_fields, public.ec_copies, public.ec_items;`（中身があるときは消さずに相談）
- 試験：`supabase/checks/v35_check.sql`（手元の DB で22項目）、`supabase/checks/ocr_ec_check.ts`（偽物の AI で11本）、`scripts/smoke.mjs`（デモで EC の3画面・文言の案・下書きを押す）

## 企業に使えそうな補助金（2026-12-30）

- 出る所：「参加企業」の企業の画面の「使えそうな補助金」（「合う展示会」の下・最大3件）。「補助金をさがす」に登録済みのものから選ぶだけで、AI は使わない。DB は変えない
- 選び方（`app/subsidy_match.js`）：目的（海外・輸出／展示会／越境EC）・所在地（県と市）・従業員数・時期。所在地と人数は企業概要から。ほかの市だけの制度・別の制度に変わったもの・1年以上前に終わったもの・「対象外」は出さない
- 目標の展示会があれば、出展の申込より前の回を目安にする（補助金が決まる前に払った費用は、対象にならないことが多いため）。来年の時期は前回からの目安
- 人数が合わない・何社かで共同の制度は、後ろに出して理由を書く。企業に送る文には入れない。**対象になるとは言い切らない**
- 試験：`node supabase/checks/subsidy_match_check.mjs`（12本）

## 出展までの逆算の予定（v50・2026-12-30）

- 出る所：「参加企業」の企業の画面の「出展までの予定」。「合う展示会」の「この展示会を目標にする」を押すと、申込の締切から逆算して、5つの準備（海外調査・現地の規制・卸値・担当者と予算・営業資料）をいつまでに終えるかが並ぶ。**5つの項目と期間は案**（岡本さんに確かめてから決める）。直すときは `app/road.js` の `STEPS` だけ
- 申込の日：ジェトロの締切 → 募集の始まり → どちらも無ければ開催の6か月前。受付が終わった回は、次の年の同じ日を「目安」にする。すすめる回は、2年目（調査の年度の次の4月から）で、調査が間に合ういちばん早い回
- 済みの印は人が付ける。調査の納品が終わった・受け入れシートで担当者と予算がそろったときは、自動で済みになる。遅れはホームの「今日やること」にも出る
- 企業に見せる紙（A4横1枚）と送る文には、遅れ・社内の言葉を出さない。送るのは人
- 表は `fair_roads`（調査ごとに1行・日付だけ・メモの欄は作らない）。見える・直せるのは運営と日本エージェンシー。表が無いあいだは欄が出ない
- 流す手順：`v50_prod_status.sql` → `v50_fair_roads.sql` → `v50_prod_status.sql` → 画面。試験：`node supabase/checks/road_check.mjs`（14本）・`v50_check.sql`（手元の DB だけ・16項目）

## 事業の5本柱：メニューとホーム（2026-12-31・DB の変更なし）
- メニューは事業ごと：ホーム／調査／展示会／EC／インテリジェンス／自治体・補助金／ほか（台帳・料金表・メンバー）。スマホの下のメニューは「情勢」「公募」と短く出す
- 並びと名前は `app/business.js` の `BIZ`・`GROUPS` だけに書く（ホームのカードと1社ごとの進みの列も同じ順）。画面を足したら `GROUPS` と `index.html` のタブの両方に足す（足し忘れは `business_check.mjs` で落ちる）
- 画面のアドレスは2つ増えた：`#price`（料金表。もとの「メニュー表」）・`#subs`（補助金をさがす）。ほかは前のまま
- ホーム：まず確かめる（人の安全・期限切れ）→ 事業のカード → 今日やること → 1社ごとの進み。「提案できる」の決まりは `progress()`（展示会＝調査の STEP4 から、EC＝調査の納品のあと、インテリジェンス＝調査が始まってから）
- 協力会社には、EC・学生・新着候補・メンバーを出さない（前と同じ）
- 試験：`node supabase/checks/business_check.mjs`・`scripts/smoke.mjs`

## EC：資料から入れる・送料の目安・アリババの出品項目（v52・2026-12-31）
- **資料から入れる**：写真（8枚）・PDF（3つ・合わせて8MB）・ヒアリングの文字起こし（3つ・6万字。Word・txt・vtt・srt・貼り付け）をまとめて AI が読み、商品・5行・大きさ・仕入れ値・出品項目の下書きまで入れる。画面は `app/ec_read.js`、文字の取り出しは `app/ec_files.js`、AI は `ocr-extract` の mode `ec_read`（`ecread.ts`。**Edge Function のファイルが4つになった**：index.ts・handler.ts・subsidy.ts・ecread.ts）
- 決まり：書いてあることだけを、資料の番号・ページ・元のことば付きで出す。文字起こしは、元のことばが本当にあるかを関数が確かめる。もう入っている欄・元のことばが無いもの・掛け率には、はじめから印を付けない。資料はどこにも残さない。電話・メールは AI に渡す前と返す前に消す
- **AI に渡してよいもの**：作り手から預かった資料は、読み取りのためだけに AI へ送ってよい。文言づくり（ec_copy・ec_fill）には、今までどおり、了解の印があるときだけ名前・作り方を渡す。仕入れ値はどの文言づくりにも渡さない
- **送料の目安**：`app/ship_rules.js` だけに料金と計算を書く（日本郵便の2027年2月1日からの公式の表。第1・第2地帯だけ）。料金が変わったら、表・`RATE_FROM`・`CHECKED` と試験の数字を直す。荷造りの見込みは片側2cm・商品の重さの2割（100g以上）。FedEx などは料金が契約で違うので、請求重量だけを出す
- **アリババ**：項目は18（`EC_ALI_KEYS`・`ALI_KEYS`・v52 の check の3か所で同じ）。最低の注文数・出荷までの日数・値段は「推測」まで
- 流す手順（中村さんが承認してから）：`checks/v52_prod_status.sql` → `v52_ec_read.sql` → `checks/v52_prod_status.sql` → Edge Function `ocr-extract`（`ecread.ts` を足し、`handler.ts` を貼り替え）→ 画面。前の画面は、DB と関数が新しくなってもそのまま動く
- 試験：`node supabase/checks/ec_read_check.mjs`・`node supabase/checks/ship_rules_check.mjs`・`node --experimental-transform-types supabase/checks/ocr_ecread_check.ts`・`v52_check.sql`（手元の DB で11項目）・`scripts/smoke.mjs`

## 電波が無い所での活動報告（v51・2026-12-31）

- 学生アプリの「本日の活動報告」は、送り終わるまでスマホの中に残る（文・録音とも）。電波が戻ると、アプリを開いている間に自動で送る。閉じていたときは、次に開いたとき。**アプリを閉じたままでは送れない**
- 一度でも電波のある所で開いていれば、電波が無くてもアプリが開き、報告だけは書ける（`sw.js` が画面のファイルを控える。半日に1回・ネットの新しい版がいつも先）
- 書いた日の報告として入る（現地の今日から7日前まで）。運営の画面には「あとから届いた（届いた日時）」と出る。1日1件は変わらない。もう届いている日の分は、上書きせず「足す／消す」を学生に聞く。「送信」を押していない書きかけは、勝手に送らない
- 決まりは `app/student/outbox.js`、日付の決まりは `supabase/v51_report_late.sql`（7日は両方にある）
- 流す手順：`checks/v51_prod_status.sql` → `v51_report_late.sql` → `checks/v51_prod_status.sql` → 画面。**DB を先に**（前の画面はそのまま使える）。試験：`scripts/offline_report.mjs`（28項目）・`checks/outbox_check.mjs`・`checks/v51_check.sql`（手元の DB だけ）
- 社内ツールの `app/index.html` の「先に読むファイル」は `node scripts/preload.mjs --write` で作る。home・projects・ec の import を変えたら流す（ずれると自動の確認で落ちる）

## v43：報告がまだの学生への自動のお知らせ

- 「学生 › 毎日の確認」で、運営（admin）がオン・オフと時刻（学生の現地の 8〜20時・初期値 18時）を決める。**はじめはオフ**。2回押すまでオンにならない
- その日の活動報告がまだの学生のスマホへ、1日1回だけ知らせる。送らない相手：一度も報告していない・帰国日を過ぎた・止めた・7日以上報告がない（人が連絡する）。決まりは DB の `report_remind_base` だけに書く
- 通知には種類（`report`・`gap`）だけを暗号にして送る。文は `app/student/sw.js` が出す。名前・企業名・報告の中身は送らない
- 動き方：GitHub Actions「活動報告のお知らせ」（`remind.yml`・毎時17分）→ `scripts/remind.mjs` → 関数 `web-push` の `{ remind: true }` → DB。ログは公開されるので、人数だけを出す。GitHub の実行は遅れることがあるため、決めた時刻から3時間のあいだに1回送る
- 新しい鍵は要らない（`SUPABASE_SERVICE_ROLE_KEY` と VAPID の鍵は、今あるものを使う）
- 通知の設定がまだの学生には届かない。画面に人数と、LINE などで送る設定のお願いの文を出す
- 本番に入れる順（中村さんが承認してから）：`v43_prod_status.sql`（読むだけ）→ `supabase/v43_report_remind.sql` → もう一度 `v43_prod_status.sql` → 関数 `web-push` を Deploy（`handler.ts` を差し替え）→ 取り込み → 数日あけて（学生のアプリが新しい通知の文に替わるのを待って）社内ツールでオン
- 試験：`v43_check.sql`（手元の DB で22項目）・`node --experimental-transform-types supabase/checks/remind_push_check.ts`（8本）・`node supabase/checks/remind_check.mjs`（6本）・`scripts/smoke.mjs`

## v42：企業の受け入れシート

- 調査を始める前に、目的・担当者・時期・国・商品・進め方の6つを、企業に聞きながら埋める。目的・担当者・時期の3つがそろうまで「始める前に決めること」に出る（止めはしない。始めるかは人が決める）
- 出る所：参加企業の「次にやること」（契約〜STEP2 だけ）・見込み客のカード・企業の中身。「企業に送る質問をコピー」で、足りない項目だけの文が取れる
- 決まりは `app/intake.js` だけに書く。目的と商品の答えは「調査の型」の5つの質問にも入る（同じことを2回聞かない。型の画面で入れた答えが先）
- 担当の方の氏名・電話・メールは入れない（部署・役職だけ。DB でも断る）。見えるのは運営と日本エージェンシー。学生には出さない。表が無いあいだは、欄もボタンも出ない
- 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v42_prod_status.sql`（読むだけ）→ `supabase/v42_project_intake.sql` → もう一度 `v42_prod_status.sql`
- 試験：`node supabase/checks/intake_check.mjs`（8本）・`supabase/checks/v42_check.sql`（手元の DB で13項目）・`scripts/smoke.mjs`
## 学生の1か月の要約（面談の準備・2026-12-28・DB の変更なし）

- 「学生」→「毎日の確認」→「1か月の要約（面談の準備）」。週の表の「面談の準備」からも開く。運営（admin）だけ
- 30日分の、報告した日・休み・報告がない日・記録の件数・帰国までと、「聞くこと」、1日1文の抜き出しを出す。決まりは `app/student_month.js` だけに書く
- 文章は作り足さず、報告から抜き出すだけ。AI には送らない。気になる言葉は言葉で拾うだけなので、前後は人が読む
- 試験：`node supabase/checks/student_month_check.mjs`（12本）、`scripts/smoke.mjs`
## 企業概要の1枚・企業との毎月の打ち合わせ・名刺（v45・2026-12-28）

- 出る所：「参加企業」の企業の画面の上（企業概要 → 打ち合わせ → 名刺 → 調査）と、ホームの「参加企業の概要」。ホームの「今日やること」に、期限切れの約束・7日以内の打ち合わせ・報告会の日が未定の企業も出る
- **企業概要**（`app/company_sheet.js`）：4つの見出しに結論を書き、大事な数字を大きく出す1枚。事業と強みは企業のホームページから AI が下書きし（`ocr-extract` の `mode: "company"`）、人が直して保存し「内容を確かめた」を押す。調査と次の一手は、社内ツールの記録から計算で出す。写真は `company_photos` の「使ってよい」と確かめたものだけ。画面と紙（A3横）の見た目は `SHEET_CSS` だけで決める
- **ホームページの読み取り**：同じサイトの中だけ・9ページまで（会社概要・受賞・沿革・商品・強み・販路から選ぶ）・人が指定した別のサイトは1ページだけ・下書きは空いている欄だけに入れ、ちがう案は人が選ぶ・`robots.txt` を守る・社内の場所や IP には行かない。電話とメールは AI に渡す前に消す。保存は人が押したときだけ
- **打ち合わせ**（`app/meets.js`）：毎月の枠（第○・曜日・時刻）→ 年度末までの日付、議題の下書き、決まったこと（だれが・何を・いつまでに）、最終報告会の日。企業へは自動で送らない（文をコピーして人が送る）。学生との面談は `meetings.js`、小売店との商談の記録は `meeting.js` で、別のもの
- **名刺**（`app/namecards.js`）：参加企業の担当の方だけ。表は v10 の `company_contacts`（運営だけ。partner・学生には DB が出さない）。写真は読み取り（`mode: "card"`）にだけ使い、残さない。海外のバイヤー・取材先の名刺は入れない。**氏名・連絡先を入れてよいのは、この表だけ**
- 見えるのは、概要・打ち合わせ＝運営と日本エージェンシー（概要を直せるのは運営だけ）、名刺＝運営だけ。表が無いあいだは欄が出ない
- 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v45_prod_status.sql`（読むだけ）→ `supabase/v45_company_sheet.sql` → もう一度 `v45_prod_status.sql` → Edge Function `ocr-extract` を新しい `handler.ts` に → 画面を取り込む
- 試験：`node supabase/checks/meets_check.mjs`（11本）・`company_sheet_check.mjs`（12本）・`node --experimental-transform-types supabase/checks/ocr_company_check.ts`（10本）・`v45_check.sql`（手元の DB で38項目）・`scripts/smoke.mjs`
## 面談の記録と型（v44・2026-12-28）

- 「1か月の要約」の下に「面談の記録」を置く。聞いたこと・次の約束（だれが・何を・いつまでに）・次の面談の日を残し、済んでいない約束は次の「聞くこと」の先頭に出る。決まりは `app/meetings.js` だけに書く
- **型の中身（見出しと聞くこと）はコードに書かない**。運営が画面の「面談の型」に、1行1つ「見出し：聞くこと」で貼る。直すたびに新しい版として残り、前に残した記録は変わらない。型が入るまでは「聞いたこと」の欄1つ
- 見えるのは運営（admin）だけ。学生・日本エージェンシーには出ない。連絡先は DB でも断る。体調・病気のことは書かない（画面に注意を出す）。AI には送らない
- 表が無いあいだは欄が出ない。本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v44_prod_status.sql`（読むだけ）→ `supabase/v44_meetings.sql` → もう一度 `v44_prod_status.sql`
- 試験：`node supabase/checks/meetings_check.mjs`（11本）・`supabase/checks/v44_check.sql`（手元の DB で19項目）・`scripts/smoke.mjs`
## 概況報告（インテリジェンスの納品物）の型（2026-12-28・DB の変更なし）

- 「メニュー・インテリジェンス」→「概況報告」。下書き・確かめ・紙の見た目の決まりは `app/overview_report.js` だけに書く
- 型：見出しは「題：結論」／要約は 結論・理由・もっとも（リスク）／前回の見立てとの差／国ごとの概況／御社への影響／リスクと見ておく兆し／打ち手（守り・攻め、だれが・いつまでに）／予定／前提と出所。4ページ以上の契約では「場合分け」も付く
- 使う材料は、期間の中の**確認済み**の記録・値札・AIの下調べだけ。業界の概況は、その企業の調査と「国の産業概況」だけ（ほかの参加企業の調査は、企業に渡す紙に入れない）
- 黄色の［書く：…］が残っているあいだは「確認済み」「納品済み」にならない。「印刷・PDFにする」で A4 になる
- 試験：`node supabase/checks/overview_report_check.mjs`（15本）、`scripts/smoke.mjs`

## v41：重なっている課題をまとめる

- 同じことを調べる課題が調査計画に2つ以上あると知らせ、運営が残す課題とまとめる課題を選んで1つにする（`app/plan_merge.js`・見つけ方は `app/plan_match.js` の `overlapGroups`）。知らせが出るのは「調査の記録」の計画・計画の編集・「まとめて課題を付ける」
- 記録・写真の記録・学生に出した課題・提出の状況を移してから行を消す（DB の `merge_plan_items`）。元の場所は `plan_merges` に残り、「元に戻す」で戻せる（`undo_plan_merge`）。目標は人が決めた数だけを入れる
- 使えるのは運営（admin）だけ。`v41` を流すまでは、知らせもボタンも出ない
- 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v41_prod_status.sql`（読むだけ）→ `supabase/v41_merge_plan.sql` → もう一度 `v41_prod_status.sql` → 画面を取り込む
- 試験：`supabase/checks/v41_check.sql`（手元の DB で35項目）、`node supabase/checks/plan_match_check.mjs`（18本）、`scripts/smoke.mjs`

## v40：EC の在庫（一覧・入荷と出荷・棚卸・履歴）

- 「商品と販売 › EC › 在庫」。運営（admin）だけが見る。在庫が少ない・切れた商品は、ホームの「今日の確認」にも出る（メールやスマホへの通知はしない）
- 数の決まりは `app/ec_stock_rules.js`、画面は `app/ec_stock.js`。在庫の数は画面から直接は書き換えられず、必ず DB の `ec_stock_apply()` を通って理由と履歴が残る。履歴は直せない・消せない
- 評価額は「卸値 × 在庫数」。買い取りと預かり（委託）を分ける。卸値の無い商品は足さない
- Lazada・Shopee の在庫とは、つながっていない（売り場で売れた分は「入荷・出荷 › 販売」で入れる）
- 買った人の名前・住所・電話は持たない。メモのメールアドレス・電話番号は DB が断る
- 「記入代行」の在庫の欄は、在庫があればその合計を使う（無ければ今までどおり「預かった数」）
- `supabase/v40_ec_stock.sql` を v35 のあとに一度実行する（何度流しても同じ結果）。表を2つ足すだけ。流すまでは「在庫」に案内だけが出て、ほかは今までどおり動く
- 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v40_prod_status.sql`（読むだけ）→ `supabase/v40_ec_stock.sql` → もう一度 `v40_prod_status.sql`（表2つ「ある・RLS on」・決まり 2・直接書ける権限「なし」・ログインなし「なし」・商品の件数が前と同じ）
- 戻すとき：`drop function public.ec_stock_apply(text, jsonb, text); drop table public.ec_stock_moves, public.ec_stock; drop function public.ec_stock_stamp();`（入れた在庫と履歴は消える）
- 試験：`supabase/checks/v40_check.sql`（手元の DB で35項目）、`node supabase/checks/ec_stock_check.mjs`（9本）、`scripts/smoke.mjs`

## v36：調査の型（売り込み型・現地化型・見極め型）

- 中身は `app/mkt_types.js` だけに書く（計画・聞き方・まとめ方・聞き取り票のひな形・報告書の結論の書き方）。社内ツールと学生アプリが同じものを読む。直すときはここだけ直す
- 参加企業の「編集する」→「調査の型」：最初の確認5つに答えると、すすめる型が出る。商品が決まっていないうちは型をすすめない。規制・関税と企業の担当者が「まだ」なら、確認事項に入れられる
- 型を選ぶと変わる所：調査計画のボタン、仮説の書き方、聞き取り票のひな形、「報告書の埋まり具合」で先に出す項目（数え方は変えない。企業向けの進捗ページは15項目のまま）、報告書の結論の書き方、学生の課題の「聞くこと・まとめ方」（課題の文を直したときは、種類に合う共通のもの）
- `supabase/v36_survey_types.sql` を v35 のあとに一度実行する（何度流しても同じ結果）。`projects` に列を2つ足すだけ。流すまでは、型の欄は出ず、これまでどおり動く
- 本番に流す手順（中村さんが承認してから・この順で）：`supabase/checks/v36_prod_status.sql`（読むだけ）→ `supabase/v36_survey_types.sql` → もう一度 `v36_prod_status.sql`（列2つが「ある」・決まり 2・調査の件数が前と同じ）
- 戻すとき：`alter table public.projects drop column survey_type, drop column type_check;`（選んだ型と答えは消える）
- 試験：`supabase/checks/v36_check.sql`（手元の DB で10項目）、`node supabase/checks/mkt_types_check.mjs`（11本）、`scripts/smoke.mjs`

## v4：案件ボード・見込み客（日本エージェンシーと共同）

- `supabase/v4_projects.sql` を v3 のあとに一度実行する。
- 企業は1社1つ（v32）：`companies` に1社1行、`projects` は「その企業の、ある年度・ある国の調査」。つなぐのは `projects.company_id`。企業を選ぶ欄は `app/company_pick.js` の部品を使う（画面ごとに `projects` をそのまま並べない）。
- 報告書・営業資料の材料（v33）：調査の記録の種類に「打ち合わせ」（売り場・相手の役職・取り扱いたい度合い・条件・次の一歩・同意）。写真の選択 `photo_uses`（「顔が写っていない」「店の了解あり」の2つの印がないと使えない・運営だけ）。報告書の下書き `report_drafts`（調査1件に1つ）。営業資料の型の版と企業の色。企業の写真 `company_photos` と非公開の置き場 `company-assets`。日本エージェンシー（partner）は下書き・営業資料・企業の写真を見るだけ（営業資料を直せるのは v33 から運営だけ）。納品日を `mark_report_delivered()` で入れると、写真を消す日が1年後に決まる
- 報告書（新しい型・19枚）：参加企業の詳細の「報告書（新しい型）」。中身は `app/report_ku.js`（確認済みの記録・値札・聞き取り票・打ち合わせ・選んだ写真から組み立てる）、PowerPoint は `app/report_ku_pptx.js`（金沢大学の紺・ロゴは使わない・グラフは直せるグラフ・図表は営業資料と同じ部品 `app/pptx_kit.js`）、画面は `app/report_tab.js`。人が直す文は `report_drafts`。直す・書き出すのは運営だけ（partner は見るだけ）。PDF は書き出した PowerPoint から保存する
- 連絡先の伏せ字（v34）：メールと電話番号らしい文字を伏せる・止める決まりは、画面が `app/contacts.js`、データベースが `mask_contacts`（`supabase/v34_mask_dates.sql`）。「2027-08-01」の形の日付は残す。直すときは両方を直し、`contacts_check.mjs` と `v34_check.sql` を同じ例で流す
- 営業資料（新しい型・21枚）：参加企業の詳細の「営業資料（新しい型）」。中身は `app/sales22.js`、PowerPoint は `app/sales22_pptx.js`（共通の部品 `app/pptx_kit.js`・企業の色・まるごと海外事業部の名前とロゴは入れない）、画面は `app/sales_tab.js`。人が直す文は `sales_decks.content.v2`（日本語・英語）、企業の写真は `company_photos` と非公開の置き場 `company-assets`。直す・写真を入れる・書き出すのは運営だけ（partner は見るだけ）。今の7ページは「前の型」として残す
- `members.role`：`admin`＝SandBoxConnections（全タブ）、`partner`＝日本エージェンシーなど（案件・海外展示会・海外インポーター・関連企業。国内自治体案件は見るだけ〈社内の状況と担当まで・メモは見えない・v30〉。新着候補・EC・学生・メンバーは見えない）。既存のメンバーは admin。
- パートナーの追加：`insert into public.members (email, name, org, role) values ('…', '氏名', '日本エージェンシー', 'partner');`
- 「案件」タブ：見込み客（問い合わせ→個別相談→提案・見積→契約）、進行中の案件（STEP1〜5。色は報告書と同じ）、確認事項（全案件の期限順）、納品完了・保留・失注。
- 標準の日程（20・11・45・31・30日）と標準の確認事項は、報告書サンプルに合わせた。

## 補助金をさがす（v47・2026-12-30）

- 「国内自治体案件」→「補助金をさがす」。国のデータ（Jグランツの公開 API）と、AI のネット検索の結果を1つの一覧にする（`app/subsidies.js`・表 `subsidies`・`subsidy_runs`）
- **Jグランツ**：受付中だけを6つの言葉（海外・輸出・展示会・販路開拓・越境・ブランド）で読む。運営が画面を開いたとき、前に読んでから1日たっていれば自動で読む。決まり：出典を画面に出す・申請の前に公式で確かめる・続けて大量に読まない（言葉のあいだに0.5秒空ける）
- **AI 検索**：運営だけ・月30回まで（Secrets の `SUBSIDY_MONTHLY_LIMIT` で変えられる）。検索に出てきたページだけを使い、元のページを開いて、名前・上限額・締切が同じかを確かめる。ページに無い金額と締切は入れず、「AI の情報では」と分けて出す。委託の公募・融資は入れない
- 見る・候補の印を付けるのはメンバー全員（日本エージェンシーも）。入れる・直すのは運営だけ。消すことはできない
- 読む・探す・確かめる部分は `supabase/functions/ocr-extract/subsidy.ts`。**Edge Function のファイルが3つになった**（index.ts・handler.ts・subsidy.ts）
- 試験：`node --experimental-transform-types supabase/checks/subsidy_check.ts`（14本）・`node supabase/checks/subsidies_ui_check.mjs`（16本）・`supabase/checks/v47_check.sql`
- 本番に流す手順（中村さんが承認してから・この順で）：`v47_prod_status.sql`（読むだけ）→ `v47_subsidies.sql` → もう一度 `v47_prod_status.sql` → ocr-extract に subsidy.ts を足して更新 → 画面のマージ
- **1枚のまとめ（v48・2026-12-30）**：カードの「AI で1枚にまとめる」。国の予算資料と同じ並び（目的・使えること／しくみ・上限と補助率／受付と期間／申し込む前に確かめること）。A4 横で印刷できる。元の文に無い数字が入った所は消し、消した数を出す。運営だけ・月100回まで（`SUBSIDY_SHEET_LIMIT`）。PDF だけのページはまだ読めない
- **一覧の分け方（2026-12-30・DB の変更なし）**：「いま申し込める」（受付中・これから）／「締切を確かめる」（締切が読めない）／「来年の目安」（終わったもの。前回と同じ月で次の時期を出す。第N回の制度は「次の回を確かめる」）。別の制度に変わったもの・1年以上前に終わったものは「古い制度」として、いちばん後ろに出す。いまは画面だけの直しで、古い制度は「1枚のまとめ」の注意の文から読む。AI 検索の側が印を付ける直しは、枝 `feat/subsidy-next` に置いてあり、本番に入れていない。印は `proof`（`old`＝新しい制度の名前・`shut`＝受付が終わった・`ai_start`／`ai_end`＝ページで確かめられなかった日付）。金額は画面で万円にそろえる
- 流す手順：`v48_prod_status.sql` → `v48_subsidy_sheet.sql` → `v48_prod_status.sql` → ocr-extract（handler.ts と subsidy.ts）→ 画面のマージ
