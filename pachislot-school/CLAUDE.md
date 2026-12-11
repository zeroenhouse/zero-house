# CLAUDE.md — パチスロ必勝教室（作業ルール・次回セッションの入口）

このディレクトリ（`pachislot-school/`）は、パチンコ・パチスロ情報メディア「パチスロ必勝教室」の静的サイト一式。
リポジトリ直下の Jarvis 関連ファイル、既存のパチンコAIデモ（zeroenhouse/pachinko-ai-demo）には触れない。

## セッション開始時に読む順番（全資料を読み直さない）

1. `TASKS.md` … 進捗・次にやること・ユーザー判断待ち
2. `CHANGELOG.md` の先頭 … 直近の変更
3. 作業内容に応じて必要なものだけ：デザイン→`DESIGN.md`／SEO→`SEO_AIO.md`／データ→`DATA_SOURCES.md`・`docs/db_design.md`／URL→`docs/sitemap.md`
4. `PROJECT.md` は原文（指示書）。判断に迷ったときだけ該当章を参照。編集しない。

## 絶対ルール

- 未確認の情報を事実として書かない。未確認値を0や推測で埋めない（「未確認」「非搭載」「非公表」を区別）。
- 他サイト（一撃など）の文章・画像・表・ロゴ・ソースコード・独自調査データを転載しない。構成や項目の考え方だけ参考にする。
- 非公開データ（支援先法人名・店舗名・店舗別業績・実際の設定・内部資料・契約・個人情報）を公開物・公開リポジトリに入れない。
  - 禁止語は `data/private_blocklist.txt`（.gitignore対象）／CIでは Secret `PRIVATE_BLOCKLIST`。`npm run guard` で検査。
  - Driveのファイル ID も公開ドキュメントに書かない（ファイル名で検索する）。
- 既存スプレッドシート・Driveファイルは読み取りのみ。新規作成はよいが、既存の上書き・移動・共有変更はしない。
- 「必勝」はブランド名。勝利・利益を保証する表現を使わない。
- 運営者の実名・所属・経歴、問い合わせ先、広告ID、有料契約、権限変更、リポジトリ公開範囲の変更はユーザー承認が必要。
- 計算・推測には【事実】【計算】【仮定】【見解】のラベルを付ける。

## 作業手順

```
npm run check     # validate → build → privacy-guard → link-check（すべて0エラーで完了）
npm run serve     # http://localhost:8765 で確認
```

- データ追加：`data/masters/*.csv` を編集（または公開用マスタ→`npm run sync`）。公開ゲートは confidence A/B のみ（`PUBLIC_LEVELS`）。
- 記事追加：`data/articles/{id}.md`（先頭に JSON の front matter。既存記事を見本に）。スロット関連は tags に `slot`。
- 固定ページ：`data/static-pages.json`、ツール：`data/tools.json` ＋ `assets/tools.js`。
- 工程完了ごとに `TASKS.md` と `CHANGELOG.md` を更新する。
- コミットは `claude/intelligent-gates-ewo53e` ブランチ。
