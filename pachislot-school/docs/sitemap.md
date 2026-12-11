# サイトマップ・URL設計（工程5）

規則：小文字・ハイフン区切り・末尾スラッシュ。機種IDは不変（名称変更でもURLを変えない）。

| URL | 内容 | index |
|---|---|---|
| / | トップ（更新情報・機種検索・最近確認機種・講座・ツール） | ○ |
| /slot/ | スロットトップ | ○ |
| /slot/machines/ | 機種一覧（絞り込み・並べ替え・比較選択） | ○ |
| /slot/machines/{id}/ | 機種ページ（結論・設定別表・基本情報・独自分析・比較・FAQ・出典） | ○ |
| /slot/payout/ | 設定別機械割一覧・ランキング | ○ |
| /slot/makers/ ・ /slot/makers/{slug}/ | メーカー別（3機種以上で個別ページ） | ○ |
| /slot/compare/?ids= | 機種比較 | noindex |
| /pachinko/ | パチンコトップ（スペックの読み方） | ○ |
| /new-machines/ | 新台情報（準備中） | noindex |
| /stores/ ・ /stores/open/ ・ /stores/closed/ | 店舗数（都道府県別）・新店／閉店（準備中） | ○／noindex |
| /school/ ・ /industry/ ・ /articles/{id}/ | 必勝講座・業界分析・記事 | ○ |
| /research/ ・ /research/payout-analysis/ ・ /research/store-count/ | 独自研究（データから自動生成） | ○ |
| /tools/ ・ /tools/{payout-calc,probability,border,payback}/ | 計算ツール | ○ |
| /search/ | サイト内検索 | noindex |
| /updates/ | 更新履歴 | ○ |
| /about/ /policy/editorial/ /policy/sources/ /privacy/ /terms/ /disclaimer/ /ads-policy/ /contact/ /corrections/ /copyright/ /risk/ | 運営・方針ページ | ○ |
| /sitemap.xml /robots.txt /llms.txt /feed.xml /404.html | 機械向け | — |

将来：/pachinko/machines/{id}/、/new-machines/{yyyy-mm}/、/stores/{pref}/、/glossary/{term}/。
