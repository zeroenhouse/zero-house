# DB設計（工程4）

方針：当面は **CSVマスタ＋静的生成**（無料・高速・差分管理しやすい）。マスタの正本は「公開用マスタ」スプレッドシート、リポジトリの `data/masters/*.csv` はその写し。
将来、店舗・新台・パチンコ機種が増えたら同じ列定義のまま SQLite / D1 に移せるよう、IDと共通列を揃える。

## 共通列（全マスタ）
| 列 | 内容 |
|---|---|
| id | 不変ID（接頭辞＋連番。例：s0001） |
| source_url | 出典URL（https） |
| verify_note | 確認方法の説明 |
| confidence | A/B/C（公開ゲート） |
| checked_date | 確認日 YYYY-MM-DD（不明なら空。推測で埋めない） |
| public_note | 公開用の注記 |

値の表現：数値／`非搭載`（その設定が存在しない）／`未確認`（調べていない・確認できない）／`非公表`（メーカーが公表していない）。0は使わない。

## マスタ一覧（17）
| # | マスタ | ファイル | 状態 |
|---|---|---|---|
| 1 | スロット機種・設定別機械割 | `slot_payout.csv` | **稼働**（91機種、A/B公開） |
| 2 | 都道府県別店舗数 | `store_counts_by_pref.csv` | **稼働**（47都道府県） |
| 3 | メーカー | `makers.csv` | **稼働**（slug, name, kana） |
| 4 | スロット詳細スペック（天井・小役確率・純増） | slot_spec.csv | 設計のみ |
| 5 | パチンコ機種スペック | pachinko_spec.csv | 設計のみ |
| 6 | 新台導入スケジュール | new_machines.csv | 設計のみ |
| 7 | 新店舗 | stores_open.csv | 設計のみ |
| 8 | 閉店店舗 | stores_closed.csv | 設計のみ（元データ所在不明） |
| 9 | 記事 | `data/articles/*.md` | **稼働** |
| 10 | 用語集 | glossary.csv | 設計のみ |
| 11 | 出典 | sources.csv | 設計のみ（現在は各行に source_url） |
| 12 | 更新履歴 | `updates.csv` | **稼働** |
| 13 | 計算ツール | `tools.json` | **稼働** |
| 14 | 固定ページ | `static-pages.json` | **稼働** |
| 15 | 独自分析（集計結果） | ビルド時に自動計算 | **稼働** |
| 16 | 訂正履歴 | corrections.csv | 設計のみ |
| 17 | サイト設定 | `site.json` | **稼働** |

## slot_payout.csv
`id,name,maker,category,game_type,model_no,s1..s6,source_url,verify_note,confidence,checked_date,public_note`
- category：スマスロ／メダル機／未確認。maker・game_type 不明は「未確認」。
- 検証：`scripts/validate.mjs`（ID・機種名重複、範囲90〜125%、0禁止、URL形式、日付）。
