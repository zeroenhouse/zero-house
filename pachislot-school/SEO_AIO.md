# SEO_AIO.md — SEO・AI検索（AIO）対策

出典：PROJECT.md 10〜11章。実装は `scripts/build.mjs`。

## 実装済み
- 全ページ：title／description／canonical（`SITE_URL` 基準の絶対URL）／OGP／Twitterカード／パンくず（BreadcrumbList）。
- 構造化データ：WebSite＋SearchAction、Organization、BreadcrumbList、Article（記事）、FAQPage（FAQのあるページ）、Dataset（機械割一覧・店舗数）、ItemList（一覧）、WebApplication（ツール）。
- 冒頭に「結論・要約」ボックス → AIが引用しやすい1〜3文の要点。FAQは本文に見える形で出し、JSON-LDと一致させる。
- 数値には出典・確認日・確認レベルを併記（E-E-A-T、AIの引用時の信頼性）。
- `sitemap.xml`（noindexは除外、lastmod付き）、`feed.xml`（Atom）、`llms.txt`（サイト概要と主要URL）、`404.html`、`_headers`（Cloudflare：セキュリティヘッダー・キャッシュ）。
- `robots.txt`：AI検索・ユーザー操作のクローラーは許可、学習用クローラーは拒否。
  - 許可：OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Claude-SearchBot, Claude-User
  - 拒否：GPTBot, Google-Extended, ClaudeBot, Applebot-Extended, CCBot, Bytespider
  - 方針変更はユーザー判断（集客重視なら学習用も許可する選択肢あり）。
- noindex：中身が薄い／準備中のページ（/new-machines/、/stores/open/、/stores/closed/、/search/、/slot/compare/）。データが揃ったら解除。
- 内部リンク：機種⇄類似機種⇄同メーカー⇄記事⇄ツール⇄独自研究。

## 公開後にやること（要アカウント・承認）
- Search Console 登録（`SEARCH_CONSOLE_VERIFICATION`）、サイトマップ送信。
- GA4（`GA4_ID`）。Bing Webmaster Tools。
- 独自ドメイン取得時は `SITE_URL` を変更して再ビルド（canonical・sitemapが自動で切り替わる）。

## キーワード方針
機種名＋「機械割」「設定6」「設定差」、用語（機械割・ボーダー・確率の収束・期待値）、業界（ホール 粗利 仕組み、新台 回収）。
一撃等の大手と正面から戦わず、「理論・計算・出典付きの比較」で差別化する。
