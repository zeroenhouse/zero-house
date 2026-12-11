# パチスロ必勝教室

データと理論で学ぶパチンコ・スロット情報メディア（無料・広告収益型）の静的サイト一式。
依存パッケージなし（Node.js 20以上のみ）で、CSVマスタと記事Markdownから全ページを生成する。

## 使い方

```bash
npm run check   # データ検証 → ビルド → 非公開情報チェック → リンク検査
npm run serve   # dist/ を http://localhost:8765 で確認
```

## 構成

| パス | 内容 |
|---|---|
| `data/masters/` | 公開用データ（スロット機械割、都道府県別店舗数、メーカー） |
| `data/articles/` | 記事（JSON front matter ＋ Markdown） |
| `data/site.json` `static-pages.json` `tools.json` `updates.csv` | サイト設定・固定ページ・計算ツール・更新情報 |
| `scripts/build.mjs` | 静的サイト生成（SEO・構造化データ・sitemap・robots・llms.txt・feed） |
| `scripts/validate.mjs` `privacy-guard.mjs` `check-links.mjs` `sync-sheets.mjs` | 検証・非公開情報チェック・リンク検査・スプレッドシート同期 |
| `assets/` | CSS・JS（並べ替え、絞り込み、比較、計算ツール、検索） |
| `automation/` | Apps Script（非公開台帳→公開用マスタ）、GitHub Actions（毎日ビルド・デプロイ） |
| `research/` `docs/` | 調査記録、DB設計、URL設計 |

## 環境変数（ビルド時）
`SITE_URL`、`PUBLISH_LEVELS`（既定 `A,B`）、`GA4_ID`、`ADSENSE_CLIENT`、`SEARCH_CONSOLE_VERIFICATION`、`CONTACT_URL`、`PRIVATE_BLOCKLIST`、`SHEET_CSV_SLOT_PAYOUT`、`SHEET_CSV_STORE_COUNTS`

## デプロイ
Cloudflare Pages（無料・商用利用可）を想定。`automation/github/deploy.yml` を単独リポジトリの `.github/workflows/` に置き、
Secrets `CLOUDFLARE_API_TOKEN` `CLOUDFLARE_ACCOUNT_ID` と変数 `PUBLIC_LAUNCH_APPROVED=true` を設定すると毎日自動更新される。

運用ルールは `CLAUDE.md`、進捗は `TASKS.md` を参照。
