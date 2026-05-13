# Google スプレッドシート連携 (サービスアカウント)

目的: バックエンドから指定スプレッドシートへ書き込み/参照を行い、個々のユーザはスプレッドシートを閲覧できない構成にする。

users シートの列例:

1. username
2. birthday
3. age
4. firebase uid

概要手順:

1. Google Cloud Consoleでプロジェクトを作成
2. APIとサービス > ライブラリ で "Google Sheets API" を有効化
3. APIとサービス > 認証情報 でサービスアカウントを作成
   - ロールは基本的に不要 (Ownerは避ける)。キーをJSONで作成してダウンロードする。
4. ダウンロードしたJSONキーをリポジトリ外に保管し、開発用環境に配置します。例: `credentials/service-account.json`
5. スプレッドシートの共有設定で、サービスアカウントのメールアドレス（例: my-sa@project.iam.gserviceaccount.com）を編集者として追加する。
6. 環境変数を設定するか、`credentials/service-account.json`を置く:

```
export GOOGLE_APPLICATION_CREDENTIALS=./credentials/service-account.json
export SHEET_ID=1S2tvmKLCdHaLH2eKTZKkGNSroFEJxogw-Rs26g3_7IM
```

Windows PowerShell例:

```
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\path\to\credentials\service-account.json"
$env:SHEET_ID = "1S2tvmKLCdHaLH2eKTZKkGNSroFEJxogw-Rs26g3_7IM"
```

使用方法:

- 依存をインストール:

```bash
npm install
```

- サンプルスクリプトを実行:

```bash
node sheets/example_usage.js
```

注意事項:
- サービスアカウントJSONは絶対にリポジトリにコミットしないでください。
- 個々ユーザがスプレッドシートを見れないようにするには、スプレッドシートの共有をサービスアカウントと自分のアカウントのみにすること。
