# 学生アプリの通知（Web プッシュ）を本番で使えるようにする手順（花田さん向け）

運営が「学生に課題を出す」を押すと、担当学生のスマホに「運営から新しい課題が届きました」と出るようにします。
**秘密の鍵はチャット・リポジトリ・ほかの人に渡さず、花田さんの手元で作って Supabase に直接入れてください。**

所要時間：15分ほど。順番どおりに進めてください。

## 1. データベースを更新する
SQL エディタ（または node＋pg 直結）で `supabase/v21_assignments_push.sql` を流す（何度流しても同じ結果）。
v20（`supabase/v20_report_items.sql`）がまだなら、先に v20 を流す。

## 2. 通知の鍵（VAPID 鍵）を1組作る
花田さんのパソコンで（Node.js が入っていれば）：
```
npx web-push generate-vapid-keys
```
`Public Key`（公開鍵・87文字ほど）と `Private Key`（秘密鍵・43文字ほど）が出ます。
- 公開鍵：公開してよい鍵。手順4でアプリに入れる
- 秘密鍵：**だれにも見せない**。手順3で Supabase にだけ入れる。メモ帳などに残さず、入れ終わったら画面を閉じる

## 3. Supabase の Secrets に入れる
Supabase ダッシュボード → Edge Functions → Secrets（Manage secrets）で、次の3つを足す：

| 名前 | 中身 |
|:--|:--|
| `VAPID_PUBLIC_KEY` | 手順2の公開鍵 |
| `VAPID_PRIVATE_KEY` | 手順2の秘密鍵 |
| `VAPID_SUBJECT` | `mailto:` に運営の連絡用アドレスを付けたもの（例 `mailto:info@…`）。通知サービスが困ったときの連絡先 |

## 4. 関数 `web-push` を作る（Deploy）
ダッシュボード → Edge Functions →「Deploy a new function」→ 名前 `web-push`
- ファイルを2つ作り、リポジトリの `supabase/functions/web-push/index.ts` と `handler.ts` の中身をそれぞれ貼る
- **Verify JWT は OFF**（`ocr-extract` と同じ運用。関数の中で、呼んだ人が運営かどうかをデータベースで確かめる）
- 「Deploy」

## 5. アプリに公開鍵を入れる
GitHub のリポジトリ → Settings → Secrets and variables → Actions →「Variables」タブに、`VAPID_PUBLIC_KEY`（手順2の**公開鍵**）を足す。
公開の手順（`.github/workflows/pages.yml`）が、`SUPABASE_URL`・`SUPABASE_ANON_KEY` と同じように `config.js` に書き込む。足したら Actions で「pages」を手動で一度動かす（または `app/` の変更を push）。
※ リポジトリ変数を使っていない場合だけ、`app/config.js` の `vapidPublicKey: ""` に直接入れて push。
公開鍵が空のあいだ、学生アプリは「ホーム画面に追加」だけを案内し、「通知を許可する」は出しません。

## 6. 確かめる
1. 自分のスマホで学生アプリの試験用アカウントにログイン → ホーム画面に追加 → アイコンから開く → 「通知を許可する」→「許可」
2. 社内ツール →「学生」タブで、その学生が「通知オン（1台）」になっている
3. 社内ツール →「参加企業」→「調査の記録」→ 企業を選ぶ →「学生に課題を出す」→ その学生にだけ出す
4. スマホに「運営から新しい課題が届きました」が出る → 押すとアプリの「運営からの課題」が開く
5. 画面の結果が「通知：1人に送った」になっている

うまくいかないとき：

| 出る文 | 直し方 |
|:--|:--|
| 通知の鍵（VAPID_PUBLIC_KEY・VAPID_PRIVATE_KEY）が未設定です | 手順3の名前のつづりを確かめる |
| 公開鍵と秘密鍵が組になっているか確かめてください | 手順2で作った同じ組を入れ直す（手順5の公開鍵も同じものに） |
| 通知は送れなかった（…未設定の可能性） | 手順4の関数名が `web-push` か、Deploy されているか |
| ◯人は通知の設定がない | その学生が「はじめの設定」を終えていない（学生タブで「通知の設定なし」） |

## しくみ（参考）
- 通知には中身を載せない（ロック画面に企業名や課題が出ないように）。文は学生アプリの `app/student/sw.js` が出す
- 宛先は Google・Apple・Mozilla・Microsoft の通知サービスだけ受け付ける（データベースと関数の両方で確かめる）
- 端末がもう無い（アプリを消した等）宛先は、送ったときに自動で消える
- 学生がログアウトすると、その端末への通知は止まる
- iPhone はホーム画面に追加したアプリからでないと通知を受け取れない（iOS 16.4 以降）。学生への説明は `app/student/starter-a4.html`（紙1枚）
