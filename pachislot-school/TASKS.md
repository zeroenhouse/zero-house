# TASKS.md — 進捗と次の作業

最終更新：2026-12-11

## 工程（PROJECT.md の13工程）
| # | 工程 | 状態 | 成果物・メモ |
|---|---|---|---|
| 1 | 一撃のサイト構造・PC/SP調査 | 完了 | `research/1geki_survey.md`、`research/survey_master.csv`。kabutan・価格.comは未調査 |
| 2 | Googleドライブ棚卸し | 完了 | `research/drive_inventory.md`。閉店リスト・note記事mdは見つからず |
| 3 | 情報取得元・利用条件 | 完了 | `DATA_SOURCES.md` |
| 4 | DB設計 | 完了 | `docs/db_design.md`（17マスタ、うち稼働8） |
| 5 | サイトマップ・URL設計 | 完了 | `docs/sitemap.md` |
| 6 | UI制作 | 完了 | `assets/style.css`、`DESIGN.md`。PC/SPスクショ確認済 |
| 7 | 機種ページ・記事ページ | 完了 | 機種56ページ、記事10本、ツール4、固定11、独自研究2（計105ページ） |
| 8 | SEO・AIO | 完了 | `SEO_AIO.md`。Search Console等は公開後 |
| 9 | 公開可能データ連携 | 完了 | 機械割91機種（公開56／確認中35、一撃以外の複数資料で照合）、都道府県別店舗数47。Drive「パチスロ必勝教室」フォルダに公開用マスタ3シートを新規作成 |
| 10 | GitHub登録 | 一部 | zero-house の `claude/intelligent-gates-ewo53e` にコミット済。単独リポジトリ `pachislot-school` の作成はこの環境の権限で拒否（403）→ ユーザーが private で作成後、`pachislot-school/` の中身を移して `automation/github/deploy.yml` を `.github/workflows/` に置く |
| 11 | 無料公開環境へのデプロイ | **承認待ち** | Cloudflare Pages アカウント・トークンが必要。プレビュー：Claude アーティファクト「パチスロ必勝教室（プレビュー）」（所有者のみ閲覧可。`preview/` はディレクトリURLを index.html に置換したコピー、gitignore） |
| 12 | 自動更新システム | 実装済（未稼働） | `automation/apps-script/sync_public_master.gs`、`automation/github/deploy.yml`、`scripts/sync-sheets.mjs` |
| 13 | 動作検証 | 完了 | validate 0エラー（確認日空欄の警告19）、リンク切れ0、非公開語0、JSエラー0、SP横はみ出し0 |

## 決定事項
- 2026-12-11：機種ページに照合資料（ちょんぼりすた・パチ7・P-WORLD・DMMぱちタウン）を表示する（ユーザー承認）。

## ユーザー判断待ち（公開前に必須）
1. **一撃の扱い（解決済み 2026-12-11）**：照合元から一撃を除外し、ちょんぼりすた・パチ7（全設定）とP-WORLD・DMMぱちタウン（範囲・機種情報）で再照合。2資料以上で全値一致の機種のみ掲載（2026-12-12の追加照合で82機種）。公開デプロイはなお `PUBLIC_LAUNCH_APPROVED` で停止中（下記2〜4の準備後に解除）。
   メーカー公式資料での再照合（A化）か、出典表記つきB掲載の承認が必要。承認まで CI のデプロイは `PUBLIC_LAUNCH_APPROVED` で停止。
2. Cloudflare アカウント（無料）と API トークン／アカウントIDの Secrets 登録。独自ドメインの有無。
3. 運営者情報（実名・所属・経歴を出すか）、問い合わせフォームURL（`CONTACT_URL`）。
4. AdSense・GA4 の ID（パチンコ系サイトの AdSense 審査可否は未確認）。
5. 閉店店舗リスト、`2026-09-25_note掲載用_スロット記事3本.md` の所在。
6. robots.txt の AI学習クローラー拒否方針の確認。

## Drive（新規作成のみ）
フォルダ「パチスロ必勝教室」：公開用マスタ_スロット設定別機械割／公開用マスタ_都道府県別店舗数／調査原票_情報取得元（いずれも共有設定は変更していない＝非公開）。
Apps Script 設置とウェブ公開（CSV）はユーザー操作が必要。

## 次にやること（承認不要）
- 確認中9機種：銭形5・バーサスリヴァイズの食い違い、4段階設定機4機種（完全攻略時／通常の区別）、天膳BLACK・マイジャグラーVI・沖ドキGOLDの2つ目の資料。メーカー公式資料での照合ができればAへ。
- 照合の再実行手順：`research/cross_check.md` 参照。
- メーカー公式資料で機械割を再照合し A 判定を増やす（特にジャグラー等のメーカー「未確認」行の補完）。
- C判定15機種の追加照合。
- パチンコ機種スペック・新台スケジュールのマスタ着手（出典確認できたものから）。
- 記事追加：天井・有利区間の基礎、スマスロとメダル機の違い、用語集。
- kabutan・価格.com の構造調査（工程1の残り）。
