# CHANGELOG

## 2026-12-11（データ照合の改定）
- 一撃を照合元から除外。ちょんぼりすた・パチ7（全設定）、P-WORLD・DMMぱちタウン（範囲・機種情報）で全91機種を再照合（`research/cross_check.md`、`scripts/crosscheck/`）。
- 判定基準を「独立2資料以上で全値一致」に変更。公開56機種（値は旧台帳と全件一致）、確認中35機種。
- メーカー・区分・タイプ・型式名・検定番号・導入開始日を P-WORLD の機種データベースで補完。機種ページに照合資料を列挙（`data/masters/slot_payout_sources.csv`）。
- 機種ページへの照合資料の表示をユーザーが承認。
- validate に「一撃URL禁止」「B判定は全設定の照合資料2つ以上」を追加。編集方針ページのB定義を更新。

## 2026-12-11
- 工程1〜13を実施。新規プロジェクト `pachislot-school/` を作成（既存の Jarvis・パチンコAIデモ・業務データは変更なし）。
- 調査：一撃のPC/SP構造・規約、Drive棚卸し、取得元と利用条件（`research/`、`DATA_SOURCES.md`）。
- データ：非公開台帳から公開可能な列のみ抽出し `data/masters/slot_payout.csv`（91機種、A/B/C判定）、都道府県別店舗数、メーカーを作成。店舗関連列・支援先関連は不使用。
- サイト：依存なしの静的サイト生成（128ページ）。機種ページ（結論・設定別表・理論差枚・独自分析・類似機種・FAQ・出典）、一覧・比較・ランキング、記事10本、計算ツール4種、固定ページ11、独自研究2本。
- SEO/AIO：canonical・OGP・JSON-LD（Article/FAQPage/Dataset/BreadcrumbList 等）、sitemap、robots（AI検索許可・学習拒否）、llms.txt、Atom フィード。
- 品質：`validate`・`privacy-guard`（禁止語は gitignore のローカルファイル／Secret）・`check-links`。公開ドキュメントから Drive ファイルIDを削除。
- 自動更新：Apps Script（ホワイトリスト列のみ転記）、GitHub Actions（毎日 sync→検証→ビルド→チェック→Cloudflare Pages、公開承認フラグ付き）。
- Drive：フォルダ「パチスロ必勝教室」を新規作成し、公開用マスタ2シートと調査原票を作成（既存ファイルは未変更）。
- プレビュー：Claude アーティファクトに非公開で掲載。単独GitHubリポジトリ作成は権限不足（403）でユーザー対応待ち。
- 公開データの照合元の多くが一撃であるため、CIの本番デプロイは `PUBLIC_LAUNCH_APPROVED` で明示承認されるまで停止する設計にした。
