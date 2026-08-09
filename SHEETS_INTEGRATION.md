# Google スプレッドシート連携（Apps Script 経由）

このプロジェクトはバックエンドから直接スプレッドシートに書き込むのではなく、Google Apps Script（Web アプリ）を仲介して書き込みを行います。すでに Web アプリをデプロイ済みの場合、バックエンド側で Apps Script のエンドポイントを環境変数 `APPS_SCRIPT_URL` に設定してください。

デプロイ済み Web アプリの例（提供された情報）:

- デプロイ ID: `AKfycbwszbc8YFtrDhZOyygMGKx5YVVKVGoaX_Vpwl_JpQqlOtntk6aw-CWVJYEWgcHnU005`
- URL: `https://script.google.com/macros/s/AKfycbwszbc8YFtrDhZOyygMGKx5YVVKVGoaX_Vpwl_JpQqlOtntk6aw-CWVJYEWgcHnU005/exec`
- （任意）ライブラリ: `https://script.google.com/macros/library/d/1NJDFB7yvPFGSQxaEEf51cKZkAWycyL7AvJfsUNXY3Kb9M7dKOjtC9186/8`

Apps Script 側の `users` シートは現在以下の列順で保存されます（A→F）:

- A: 生年月日
- B: 年齢
- C: 性別
- D: 利き手
- E: ユーザー名
- F: ユーザーid

課題結果シートの保存位置は次の通りです。

- `reaction_speed`: A列にユーザー名を 2 行おきで保存（A2, A4, A6, ...）、B列以降に各試行の平均反応時間、その直下の行に代表値
- `inhibitory_control`: A列にユーザー名、各試行は 3 行セットで、1 行目に平均反応時間、2 行目に赤無視率、3 行目に代表値
- `sustained_attention`: A列にユーザー名、各試行は 3 行セットで、1 行目に平均反応時間、2 行目に正答率、3 行目に代表値
- `multi_task`: A列にユーザー名、各試行は 3 行セットで、1 行目にクリック精度、2 行目に押下精度、3 行目に代表値

疲労度の行は、保存時点の日時を併記した文字列で書き込みます。形式は `2_20260809_1815` のように、`疲労度_YYYYMMDD_HHMM` です。

バックエンド（`sheets/sheetsClient.js`）はデフォルトで埋め込みの URL を使いますが、運用では `.env` または環境変数でオーバーライドすることを推奨します。

例: `.env` ファイルに記載する内容（プロジェクトルート）:

```
APPS_SCRIPT_URL=https://script.google.com/macros/s/AKfycbwszbc8YFtrDhZOyygMGKx5YVVKVGoaX_Vpwl_JpQqlOtntk6aw-CWVJYEWgcHnU005/exec
```

Windows PowerShell 一時セット例:

```powershell
$env:APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbwszbc8YFtrDhZOyygMGKx5YVVKVGoaX_Vpwl_JpQqlOtntk6aw-CWVJYEWgcHnU005/exec"
```

必要な運用手順:

- `server.js` を実行している環境（開発サーバ／本番）で `APPS_SCRIPT_URL` を設定し、サーバーを再起動してください。
- Apps Script 側でスプレッドシートの書き込み権限があることを確認してください（通常はスクリプト所有者の権限で実行されます）。

既存のサービスアカウント方式の記述はこのリポジトリでは使われていないため、特に変更の必要はありません。

問題が起きた場合は、次の点を確認してください:

- フロントからの登録時、`gender` と `handedness` がフォームで入力されているか
- サーバーログ（`server.js`）に `/api/register-user` の受信内容が正しく出力されているか
- Apps Script の Web アプリで `doPost` がエラーを返していないか（デプロイ後のログを確認）

必要なら私が以下を代行します:

- `.env` の例ファイルを作成
- サーバー再起動手順のコマンド提示
- デバッグ用に受信ログの出力を一時的に追加

---

