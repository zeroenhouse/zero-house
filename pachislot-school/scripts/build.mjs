// パチスロ必勝教室 静的サイトジェネレータ（依存ライブラリなし）
// 使い方: node scripts/build.mjs   （環境変数 SITE_URL で公開URLを上書き）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCsv, esc, writeFile, fmtDate, fmtDateDot, readArticle, md, plain, num } from './lib/util.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'data');
const DIST = path.join(ROOT, 'dist');
const site = JSON.parse(fs.readFileSync(path.join(DATA, 'site.json'), 'utf8'));
site.siteUrl = (process.env.SITE_URL || site.siteUrl).replace(/\/$/, '');
for (const k of ['ga4Id', 'adsenseClient', 'searchConsoleVerification', 'contactUrl']) {
  const envKey = k.replace(/[A-Z]/g, c => '_' + c).toUpperCase();
  if (process.env[envKey]) site[k] = process.env[envKey];
}
const TODAY = process.env.BUILD_DATE || new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 公開ゲート：この確信度以上の機種だけ数値を公開する（A=メーカー公式照合 / B=複数・専門資料照合 / C=単一二次資料）
const PUBLISH_LEVELS = (process.env.PUBLISH_LEVELS || 'A,B').split(',');

fs.rmSync(DIST, { recursive: true, force: true });

// ------------------------------------------------------------ データ読込
const makers = readCsv(path.join(DATA, 'masters/makers.csv'));
const makerBySlugName = Object.fromEntries(makers.map(m => [m.name, m]));
const SET_KEYS = ['s1', 's2', 's3', 's4', 's5', 's6'];
const SRC_FILE = path.join(DATA, 'masters/slot_payout_sources.csv');
const sourcesBy = {};
if (fs.existsSync(SRC_FILE)) for (const r of readCsv(SRC_FILE)) (sourcesBy[r.machine_id] ||= []).push(r);
const machinesAll = readCsv(path.join(DATA, 'masters/slot_payout.csv')).map(r => {
  const settings = SET_KEYS.map((k, i) => {
    const raw = r[k];
    if (raw === '非搭載') return { n: i + 1, status: 'none', v: null };
    const v = num(raw);
    return v == null ? { n: i + 1, status: 'unknown', v: null } : { n: i + 1, status: 'ok', v };
  });
  const vals = settings.filter(s => s.status === 'ok');
  const lo = vals[0], hi = vals[vals.length - 1];
  return {
    ...r, settings, lo, hi,
    spread: lo && hi ? +(hi.v - lo.v).toFixed(1) : null,
    makerInfo: makerBySlugName[r.maker] || null,
    sources: sourcesBy[r.id] || (r.source_url ? [{ source: new URL(r.source_url).hostname, url: r.source_url, kind: '', checked_date: r.checked_date }] : []),
    publishable: PUBLISH_LEVELS.includes(r.confidence),
    url: `/slot/machines/${r.id}/`,
  };
});
const machines = machinesAll.filter(m => m.publishable);
const pending = machinesAll.filter(m => !m.publishable);
const prefs = readCsv(path.join(DATA, 'masters/store_counts_by_pref.csv')).map(p => ({ ...p, a: Number(p.portal_a_listed), b: Number(p.portal_b_listed) }));
const updates = readCsv(path.join(DATA, 'updates.csv')).sort((x, y) => y.date.localeCompare(x.date));
const articles = fs.readdirSync(path.join(DATA, 'articles')).filter(f => f.endsWith('.md')).map(f => {
  const a = readArticle(path.join(DATA, 'articles', f));
  return { ...a.meta, body: a.body, url: `/articles/${a.meta.id}/` };
}).filter(a => a.status !== 'draft').sort((x, y) => (y.updated || y.published).localeCompare(x.updated || x.published));

const CAT = {
  school: { name: '必勝講座', url: '/school/' },
  industry: { name: '業界分析', url: '/industry/' },
};
const CONF_LABEL = {
  A: 'メーカー公式資料で照合済',
  B: '複数の資料で照合（メーカー公式未照合）',
  C: '単一の二次資料のみ（数値非掲載）',
};
const pct = v => v == null ? '' : v.toFixed(1) + '%';
const setCell = s => s.status === 'ok' ? pct(s.v) : s.status === 'none' ? '<span class="na">非搭載</span>' : '<span class="na">未確認</span>';
const latestChecked = machines.map(m => m.checked_date).filter(Boolean).sort().pop() || TODAY;

// ------------------------------------------------------------ ページ登録
const pages = [];
function page(p) { pages.push({ noindex: false, lastmod: TODAY, jsonld: [], crumbs: [], ...p }); }

// 相対リンク（どのディレクトリ階層・プレビュー環境でも動くように）
function relFrom(fromUrl) {
  const depth = fromUrl.split('/').filter(Boolean).length - (fromUrl.endsWith('/') ? 0 : 1);
  const prefix = '../'.repeat(depth);
  return to => {
    if (/^(https?:|#|mailto:)/.test(to)) return to;
    const r = prefix + to.replace(/^\//, '');
    return r === '' ? './' : r;
  };
}
const abs = u => site.siteUrl + u;

// ------------------------------------------------------------ 共通部品
const NAV = [
  ['TOP', '/'], ['パチンコ', '/pachinko/'], ['スロット', '/slot/'], ['新台情報', '/new-machines/'],
  ['店舗情報', '/stores/'], ['必勝講座', '/school/'], ['業界分析', '/industry/'], ['データ・ツール', '/tools/'],
];
const FOOT = [
  ['運営者情報', '/about/'], ['編集方針', '/policy/editorial/'], ['情報取得・出典方針', '/policy/sources/'],
  ['プライバシーポリシー', '/privacy/'], ['利用規約', '/terms/'], ['免責事項', '/disclaimer/'],
  ['広告掲載方針', '/ads-policy/'], ['お問い合わせ', '/contact/'], ['訂正依頼', '/corrections/'],
  ['著作権について', '/copyright/'], ['遊技に伴うリスク・相談窓口', '/risk/'], ['更新履歴', '/updates/'],
];

function sidebar(L) {
  const recent = [...machines].sort((a, b) => (b.checked_date || '').localeCompare(a.checked_date || '')).slice(0, 8);
  const picks = articles.slice(0, 6);
  return `
<section class="sb"><h2 class="sb-h">機種検索</h2>
<form action="${L('/slot/machines/')}" method="get" class="sb-form"><input type="search" name="q" placeholder="機種名（例：ジャグラー）" aria-label="機種名"><button>検索</button></form>
<p class="sb-note"><a href="${L('/slot/payout/')}">設定別機械割一覧</a>｜<a href="${L('/slot/makers/')}">メーカー別</a></p></section>
<section class="sb"><h2 class="sb-h">最新確認機種</h2><ul class="sb-list">${recent.map(m => `<li><a href="${L(m.url)}">${esc(m.name)}</a> <span class="dt">${(m.checked_date || '').slice(5).replace('-', '/')}</span></li>`).join('')}</ul></section>
<section class="sb"><h2 class="sb-h">編集部おすすめ記事</h2><ol class="sb-list">${picks.map(a => `<li><a href="${L(a.url)}">${esc(a.title)}</a></li>`).join('')}</ol></section>
<section class="sb"><h2 class="sb-h">カテゴリー</h2><ul class="sb-cat">
<li><a href="${L('/slot/')}">スロット</a></li><li><a href="${L('/pachinko/')}">パチンコ</a></li><li><a href="${L('/stores/')}">全国店舗情報</a></li>
<li><a href="${L('/school/')}">必勝講座</a></li><li><a href="${L('/industry/')}">業界分析・独自研究</a></li><li><a href="${L('/tools/')}">データ・計算ツール</a></li></ul></section>
${adSlot('side')}`;
}

function adSlot(kind) {
  if (!site.adsenseClient) return ''; // 広告未設定時は枠自体を出さない
  return `<aside class="ad ad-${kind}" aria-label="広告"><p class="ad-label">広告</p><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(site.adsenseClient)}" data-ad-format="auto" data-full-width-responsive="true"></ins><script>(adsbygoogle=window.adsbygoogle||[]).push({});</script></aside>`;
}

function crumbsHtml(L, crumbs) {
  if (!crumbs.length) return '';
  const all = [['TOP', '/'], ...crumbs];
  return `<nav class="bc" aria-label="パンくずリスト"><ol>${all.map(([t, u], i) => i === all.length - 1 ? `<li aria-current="page">${esc(t)}</li>` : `<li><a href="${L(u)}">${esc(t)}</a></li>`).join('')}</ol></nav>`;
}
function crumbsLd(crumbs) {
  const all = [['TOP', '/'], ...crumbs];
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: all.map(([t, u], i) => ({ '@type': 'ListItem', position: i + 1, name: t, item: abs(u) })) };
}

function layout(p) {
  const L = relFrom(p.url);
  const body = typeof p.body === 'function' ? p.body(L) : p.body;
  const fullTitle = p.url === '/' ? `${site.name}｜${site.tagline}` : `${p.title}｜${site.name}`;
  const ld = [...(p.crumbs.length ? [crumbsLd(p.crumbs)] : []), ...p.jsonld];
  const navCur = u => (u === '/' ? p.url === '/' : p.url.startsWith(u)) ? ' aria-current="page"' : '';
  const ga = site.ga4Id ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(site.ga4Id)}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(site.ga4Id)}');</script>` : '';
  const ads = site.adsenseClient ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(site.adsenseClient)}" crossorigin="anonymous"></script>` : '';
  const gsc = site.searchConsoleVerification ? `<meta name="google-site-verification" content="${esc(site.searchConsoleVerification)}">` : '';
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(p.desc)}">
<link rel="canonical" href="${abs(p.url)}">
${p.noindex ? '<meta name="robots" content="noindex,follow">' : ''}
<meta property="og:type" content="${p.ogType || 'website'}">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${abs(p.url)}">
<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:locale" content="ja_JP">
<meta name="twitter:card" content="summary">
<link rel="stylesheet" href="${L('/assets/style.css')}">
<link rel="alternate" type="application/atom+xml" title="${esc(site.name)} 更新情報" href="${L('/feed.xml')}">
${gsc}${ga}${ads}
${ld.map(o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<header class="gh">
<div class="wrap gh-in">
<a class="logo" href="${L('/')}"><span class="logo-mk">必勝</span><span class="logo-tx">パチスロ必勝教室</span></a>
<p class="gh-desc">${esc(site.tagline)}｜全ページ無料・会員登録不要</p>
<form class="gh-search" action="${L('/search/')}" method="get" role="search"><input type="search" name="q" placeholder="機種名・用語で検索" aria-label="サイト内検索"><button>検索</button></form>
</div>
<nav class="gn" aria-label="グローバルナビゲーション"><ul class="wrap">${NAV.map(([t, u]) => `<li><a href="${L(u)}"${navCur(u)}>${t}</a></li>`).join('')}</ul></nav>
</header>
<div class="wrap">${crumbsHtml(L, p.crumbs)}</div>
<div class="wrap cols">
<main id="main">${body}</main>
<aside class="side">${sidebar(L)}</aside>
</div>
<footer class="gf">
<div class="wrap">
<ul class="gf-links">${FOOT.map(([t, u]) => `<li><a href="${L(u)}">${t}</a></li>`).join('')}</ul>
<p class="gf-note">当サイトの数値は理論値・公表値であり、遊技の結果や利益を保証するものではありません。18歳未満の方は遊技できません。のめり込みに注意し、無理のない範囲でお楽しみください。<a href="${L('/risk/')}">相談窓口</a></p>
<p class="gf-copy">© ${TODAY.slice(0, 4)} ${esc(site.name)}</p>
</div>
</footer>
<script src="${L('/assets/site.js')}" defer></script>
${p.scripts ? p.scripts.map(s => `<script src="${L(s)}" defer></script>`).join('') : ''}
</body>
</html>`;
}

const updatedLine = (date, extra = '') => `<p class="meta">更新日：<time datetime="${date}">${fmtDate(date)}</time>${extra}</p>`;

// ------------------------------------------------------------ 集計（独自分析）
const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
function catStats(cat) {
  const list = machines.filter(m => m.category === cat);
  const s1 = list.map(m => m.settings[0]).filter(s => s.status === 'ok').map(s => s.v);
  const s6 = list.map(m => m.settings[5]).filter(s => s.status === 'ok').map(s => s.v);
  return { list, n: list.length, avgS1: avg(s1), avgS6: avg(s6), s1, s6 };
}
const STATS = { 'スマスロ': catStats('スマスロ'), 'メダル機': catStats('メダル機'), '未確認': catStats('未確認') };
const allS1 = machines.map(m => m.settings[0]).filter(s => s.status === 'ok').map(s => s.v);
const allS6 = machines.map(m => m.settings[5]).filter(s => s.status === 'ok').map(s => s.v);
const missing = n => machines.filter(m => m.settings[n - 1].status === 'none').length;
const freq = arr => { const f = {}; arr.forEach(v => f[v.toFixed(1)] = (f[v.toFixed(1)] || 0) + 1); return Object.entries(f).sort((a, b) => b[1] - a[1]); };

// 理論計算（前提：1G=3枚投入、20円スロット）
const COIN_PER_G = 3, YEN_PER_COIN = 20, DAY_G = 8000;
const diffCoins = (v, games) => Math.round((v / 100 - 1) * games * COIN_PER_G);
const hallGross = (v, games) => Math.round(games * COIN_PER_G * YEN_PER_COIN * (1 - v / 100));
const yen = n => (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ja-JP') + '円';
const coins = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toLocaleString('ja-JP') + '枚';

// ------------------------------------------------------------ 機種詳細ページ
function similar(m) {
  if (!m.lo || !m.hi) return [];
  return machines.filter(o => o.id !== m.id && o.category === m.category && o.settings[0].v && o.settings[5].v && m.settings[0].v && m.settings[5].v)
    .map(o => ({ o, d: Math.hypot(o.settings[0].v - m.settings[0].v, o.settings[5].v - m.settings[5].v) }))
    .sort((a, b) => a.d - b.d).slice(0, 4).map(x => x.o);
}
function rankIn(list, m, idx) {
  const vals = list.filter(o => o.settings[idx].status === 'ok').sort((a, b) => b.settings[idx].v - a.settings[idx].v);
  const pos = vals.findIndex(o => o.id === m.id);
  return pos < 0 ? null : { pos: pos + 1, of: vals.length };
}

for (const m of machines) {
  const st = STATS[m.category] || STATS['未確認'];
  const okSets = m.settings.filter(s => s.status === 'ok');
  const noneSets = m.settings.filter(s => s.status === 'none').map(s => s.n);
  const over100 = okSets.find(s => s.v >= 100);
  const r1 = rankIn(st.list, m, 0), r6 = rankIn(st.list, m, 5);
  const sims = similar(m);
  const sameMaker = machines.filter(o => o.maker === m.maker && o.id !== m.id && m.maker !== '未確認');
  const crumbs = [['スロット', '/slot/'], ['機種一覧', '/slot/machines/'], [m.name, m.url]];
  const summary = `${m.name}の機械割（出玉率）は、${okSets.map(s => `設定${s.n}が${pct(s.v)}`).join('、')}です。${noneSets.length ? `設定${noneSets.join('・')}は非搭載です。` : ''}`;
  const faq = [
    { q: `${m.name}の設定6の機械割は？`, a: m.settings[5].status === 'ok' ? `設定6の機械割（出玉率）は${pct(m.settings[5].v)}です（${CONF_LABEL[m.confidence]}）。` : `設定6の機械割は${m.settings[5].status === 'none' ? '非搭載のため存在しません' : '未確認です'}。` },
    { q: `${m.name}に非搭載の設定はありますか？`, a: noneSets.length ? `設定${noneSets.join('・')}は非搭載です。搭載されている設定は${okSets.map(s => s.n).join('・')}です。` : `当サイトで確認した範囲では、設定1〜6のすべてに機械割の数値があります。` },
    ...(over100 ? [{ q: `${m.name}で機械割が100%を超えるのは設定いくつから？`, a: `確認できた数値では、設定${over100.n}（${pct(over100.v)}）から100%以上になります。機械割は長期間遊技したときの理論値で、短期の結果は大きくばらつきます。` }] : []),
  ];
  const ld = [
    { '@context': 'https://schema.org', '@type': 'Dataset', name: `${m.name} 設定別機械割（出玉率）`, description: `${summary}確認状況：${CONF_LABEL[m.confidence]}。出典URLと確認日をページに記載しています。`, url: abs(m.url), creator: { '@type': 'Organization', name: site.publisher }, dateModified: m.checked_date || TODAY, isAccessibleForFree: true, variableMeasured: '設定別機械割（%）', inLanguage: 'ja' },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
  ];
  page({
    url: m.url, crumbs, jsonld: ld, lastmod: m.checked_date || TODAY,
    title: `${m.name}の機械割（設定1〜6）・スペック`,
    desc: plain(summary + `確認状況と出典、理論差枚の計算、同タイプ機種との比較を掲載。`).slice(0, 120),
    body: L => `
<article class="mc">
<h1>${esc(m.name)}<span class="h1-sub">機械割（設定1〜6）・スペック</span></h1>
<p class="meta">メーカー：${m.makerInfo && machines.filter(x => x.maker === m.maker).length >= 3 ? `<a href="${L('/slot/makers/' + m.makerInfo.slug + '/')}">${esc(m.maker)}</a>` : esc(m.maker)}｜区分：${esc(m.category)}｜タイプ：${esc(m.game_type)}｜確認日：${m.checked_date ? `<time datetime="${m.checked_date}">${fmtDate(m.checked_date)}</time>` : '記録なし'}</p>
<div class="box box-summary"><p class="box-title">結論</p><p>${esc(summary)}</p><p class="small">確認状況：<span class="conf conf-${m.confidence}">${m.confidence}</span> ${esc(CONF_LABEL[m.confidence])}</p></div>
<nav class="toc-inline" aria-label="ページ内目次"><a href="#spec">設定別機械割</a><a href="#info">基本情報</a><a href="#analysis">独自分析</a><a href="#compare">比較</a><a href="#faq">よくある質問</a><a href="#source">出典</a></nav>

<h2 id="spec">設定別機械割（出玉率）</h2>
<div class="tbl-wrap"><table class="tbl tbl-num">
<thead><tr><th>設定</th><th>機械割</th><th>1,000Gあたり理論差枚</th><th>8,000Gあたり理論差枚</th></tr></thead>
<tbody>${m.settings.map(s => `<tr><th>設定${s.n}</th><td>${setCell(s)}</td><td>${s.status === 'ok' ? coins(diffCoins(s.v, 1000)) : '—'}</td><td>${s.status === 'ok' ? coins(diffCoins(s.v, 8000)) : '—'}</td></tr>`).join('')}</tbody>
</table></div>
<p class="note">理論差枚＝ゲーム数×3枚×（機械割−1）。1Gあたり3枚投入を仮定した当サイトの計算値です（機種により異なる場合があります）。${m.public_note ? esc(m.public_note) + '。' : ''}</p>
${adSlot('in')}
<h2 id="info">基本情報</h2>
<table class="tbl tbl-kv"><tbody>
<tr><th>機種名</th><td>${esc(m.name)}</td></tr>
<tr><th>メーカー</th><td>${esc(m.maker)}</td></tr>
<tr><th>区分</th><td>${esc(m.category)}</td></tr>
<tr><th>タイプ</th><td>${esc(m.game_type)}</td></tr>
<tr><th>型式名</th><td>${m.model_no ? esc(m.model_no) : '<span class="na">未確認</span>'}</td></tr>
<tr><th>検定番号</th><td>${m.kentei_no ? esc(m.kentei_no) : '<span class="na">未確認</span>'}</td></tr>
<tr><th>導入開始日</th><td>${m.release_date ? `<time datetime="${m.release_date}">${fmtDate(m.release_date)}</time>` : '<span class="na">未確認</span>'}</td></tr>
<tr><th>設定段階</th><td>${okSets.length}段階の数値を確認${noneSets.length ? `（設定${noneSets.join('・')}は非搭載）` : ''}</td></tr>
<tr><th>情報の確認状況</th><td><span class="conf conf-${m.confidence}">${m.confidence}</span> ${esc(m.verify_note)}</td></tr>
<tr><th>最終確認日</th><td>${m.checked_date ? fmtDate(m.checked_date) : '記録なし'}</td></tr>
</tbody></table>
<p class="note">「未確認」は当サイトで公表情報を確認できていない項目、「非搭載」はその設定が存在しないことを示します。天井・小役確率・設定示唆などの解析情報は、出典を確認できたものから順次追加します。</p>

<h2 id="analysis">パチスロ必勝教室 独自分析</h2>
<p class="small">各項目に【事実】【計算】【仮定】【見解】の区分を付けています。</p>
<h3>設定差の大きさ</h3>
<ul class="facts">
${m.spread != null ? `<li><span class="lbl lbl-calc">計算</span>確認できた最低設定（設定${m.lo.n}：${pct(m.lo.v)}）と最高設定（設定${m.hi.n}：${pct(m.hi.v)}）の差は<strong>${m.spread.toFixed(1)}ポイント</strong>です。</li>` : ''}
${r6 && m.category !== "未確認" ? `<li><span class="lbl lbl-calc">計算</span>当サイト掲載の${esc(m.category)}${r6.of}機種中、設定6の機械割は<strong>${r6.pos}位</strong>（平均${pct(st.avgS6)}）です。</li>` : ''}
${r1 && m.category !== "未確認" ? `<li><span class="lbl lbl-calc">計算</span>同じく設定1の機械割は${r1.of}機種中<strong>${r1.pos}位</strong>（平均${pct(st.avgS1)}）です。</li>` : ''}
</ul>
<h3>ホール側から見た理論上の台粗利</h3>
<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>設定</th><th>1日8,000G稼働時の理論台粗利</th></tr></thead>
<tbody>${okSets.map(s => `<tr><th>設定${s.n}</th><td>${yen(hallGross(s.v, DAY_G))}</td></tr>`).join('')}</tbody></table></div>
<ul class="facts">
<li><span class="lbl lbl-asm">仮定</span>20円スロット（1枚20円）、1G=3枚、1日8,000G、貸出単価と交換単価の差（交換差益）・貯メダル再プレイは考慮していません。</li>
<li><span class="lbl lbl-calc">計算</span>理論台粗利＝ゲーム数×3枚×20円×（1−機械割）。マイナスは理論上ホール側の持ち出しを意味します。</li>
<li><span class="lbl lbl-op">見解</span>高設定の理論上の持ち出しを、低設定の台粗利や交換差益でどう補うかが、ホールの設定配分の考え方の基本です。詳しくは<a href="${L('/articles/hall-profit-structure/')}">パチンコ店の利益構造</a>で解説しています。</li>
</ul>

<h2 id="compare">比較対象機種・関連機種</h2>
${sims.length ? `<h3>機械割の近い${esc(m.category)}</h3><div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>機種名</th><th>設定1</th><th>設定6</th><th>設定差</th></tr></thead><tbody>
<tr class="self"><th>${esc(m.name)}（このページ）</th><td>${setCell(m.settings[0])}</td><td>${setCell(m.settings[5])}</td><td>${m.spread != null ? m.spread.toFixed(1) : '—'}</td></tr>
${sims.map(o => `<tr><th><a href="${L(o.url)}">${esc(o.name)}</a></th><td>${setCell(o.settings[0])}</td><td>${setCell(o.settings[5])}</td><td>${o.spread != null ? o.spread.toFixed(1) : '—'}</td></tr>`).join('')}
</tbody></table></div><p class="note"><a href="${L('/slot/compare/?ids=' + [m, ...sims].map(o => o.id).join(','))}">この5機種を比較表で見る</a></p>` : ''}
${sameMaker.length ? `<h3>${esc(m.maker)}の他の機種</h3><ul class="inline-list">${sameMaker.map(o => `<li><a href="${L(o.url)}">${esc(o.name)}</a></li>`).join('')}</ul>` : ''}

<h2 id="faq">よくある質問</h2>
<dl class="faq">${faq.map(f => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join('')}</dl>

<h2 id="source">出典・確認状況</h2>
<ul class="src">
<li>確認方法：${esc(m.verify_note)}</li>
${m.sources.map(o => `<li>照合資料：<a href="${esc(o.url)}" rel="nofollow noopener" target="_blank">${esc(o.source)}</a>${o.kind ? `（${esc(o.kind)}）` : ''}${o.checked_date ? ` 確認日${esc(o.checked_date)}` : ''}</li>`).join('')}
<li>メーカー公式資料での照合：${m.confidence === 'A' ? '済' : '未完了（確認でき次第更新します）'}</li>
<li>当サイトの計算値（理論差枚・台粗利・順位）は、上記の機械割から算出したものです。</li>
</ul>
<h2>注意事項</h2>
<p class="note">機械割は非常に多くのゲーム数を消化したときに収束する理論上の値です。実際の遊技では短期間の結果が大きくばらつき、利益を保証するものではありません。数値の誤りを見つけた場合は<a href="${L('/corrections/')}">訂正依頼</a>からお知らせください。</p>
</article>`,
  });
}

// ------------------------------------------------------------ スロット一覧系
const machineRow = (L, m) => `<tr data-name="${esc(m.name)}" data-maker="${esc(m.maker)}" data-cat="${esc(m.category)}"><td class="nm"><a href="${L(m.url)}">${esc(m.name)}</a></td><td>${esc(m.maker)}</td><td>${esc(m.category)}</td>${m.settings.map(s => `<td class="r" data-v="${s.v ?? ''}">${setCell(s)}</td>`).join('')}<td class="r" data-v="${m.spread ?? ''}">${m.spread != null ? m.spread.toFixed(1) : '—'}</td><td><span class="conf conf-${m.confidence}" title="${esc(CONF_LABEL[m.confidence])}">${m.confidence}</span></td><td class="r" data-v="${m.checked_date || ''}">${(m.checked_date || '').slice(5).replace('-', '/') || '—'}</td><td class="c"><input type="checkbox" class="cmp" value="${m.id}" aria-label="${esc(m.name)}を比較に追加"></td></tr>`;
const machineTable = (L, list, id = 'mtable') => `<div class="tbl-wrap"><table class="tbl tbl-list sortable" id="${id}"><thead><tr><th data-sort="text">機種名</th><th data-sort="text">メーカー</th><th data-sort="text">区分</th>${SET_KEYS.map((_, i) => `<th data-sort="num" class="r">設定${i + 1}</th>`).join('')}<th data-sort="num" class="r">設定差</th><th>確認</th><th data-sort="text" class="r">確認日</th><th class="c">比較</th></tr></thead><tbody>${list.map(m => machineRow(L, m)).join('')}</tbody></table></div>`;
const confLegend = `<p class="note">確認：<span class="conf conf-A">A</span> ${CONF_LABEL.A}／<span class="conf conf-B">B</span> ${CONF_LABEL.B}。数値は％。「非搭載」はその設定が存在しないこと、「未確認」は公表値を確認できていないことを示します。見出しをクリックすると並べ替えできます。</p>`;
const filterBar = L => `<form class="filter" id="mfilter" action="${L('/slot/machines/')}" method="get"><label>機種名 <input type="search" name="q" placeholder="例：北斗"></label>
<label>メーカー <select name="maker"><option value="">すべて</option>${[...new Set(machines.map(m => m.maker))].sort().map(x => `<option>${esc(x)}</option>`).join('')}</select></label>
<label>区分 <select name="cat"><option value="">すべて</option><option>スマスロ</option><option>メダル機</option><option>未確認</option></select></label>
<span class="filter-count" id="mcount">${machines.length}機種</span><button type="button" id="cmpgo" class="btn">選択した機種を比較</button></form>`;

page({
  url: '/slot/machines/', crumbs: [['スロット', '/slot/'], ['機種一覧', '/slot/machines/']], lastmod: latestChecked,
  title: 'スロット機種一覧（設定別機械割つき）',
  desc: `スロット${machines.length}機種の設定1〜6の機械割（出玉率）を一覧で掲載。機種名・メーカー・区分で絞り込み、並べ替え、比較ができます。`,
  jsonld: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: 'スロット機種一覧', numberOfItems: machines.length, itemListElement: machines.map((m, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(m.url), name: m.name })) }],
  body: L => `<h1>スロット機種一覧<span class="h1-sub">設定別機械割つき・${machines.length}機種</span></h1>
${updatedLine(latestChecked, `｜掲載${machines.length}機種（確認作業中${pending.length}機種は<a href="${L('/slot/payout/#pending')}">別掲</a>）`)}
${filterBar(L)}${machineTable(L, machines)}${confLegend}`,
});

const payoutDesc = `スロット${machines.length}機種の設定1〜6の機械割（出玉率）を一覧表で比較。設定差の大きい機種、設定1が高い機種などを並べ替えで確認できます。確認状況と出典を機種ごとに明示。`;
page({
  url: '/slot/payout/', crumbs: [['スロット', '/slot/'], ['設定別機械割一覧', '/slot/payout/']], lastmod: latestChecked,
  title: 'スロット設定別機械割（出玉率）一覧',
  desc: payoutDesc,
  jsonld: [{ '@context': 'https://schema.org', '@type': 'Dataset', name: 'スロット設定別機械割（出玉率）一覧', description: payoutDesc, url: abs('/slot/payout/'), creator: { '@type': 'Organization', name: site.publisher }, dateModified: latestChecked, isAccessibleForFree: true, inLanguage: 'ja', variableMeasured: ['設定1〜6の機械割（%）', '設定差（ポイント）'] }],
  body: L => {
    const top = (idx, n = 10) => [...machines].filter(m => m.settings[idx].status === 'ok').sort((a, b) => b.settings[idx].v - a.settings[idx].v).slice(0, n);
    const spreadTop = [...machines].filter(m => m.spread != null).sort((a, b) => b.spread - a.spread).slice(0, 10);
    const mini = (list, f) => `<table class="tbl tbl-rank"><tbody>${list.map((m, i) => `<tr><td class="rk">${i + 1}</td><td><a href="${L(m.url)}">${esc(m.name)}</a></td><td class="r">${f(m)}</td></tr>`).join('')}</tbody></table>`;
    return `<h1>スロット設定別機械割（出玉率）一覧</h1>
${updatedLine(latestChecked, `｜${machines.length}機種`)}
<div class="box box-summary"><p class="box-title">要約</p><p>掲載${machines.length}機種の設定1の機械割は平均${pct(avg(allS1))}、設定6は平均${pct(avg(allS6))}です（当サイト集計）。機械割＝払い出し枚数÷投入枚数×100で、100%を超えると理論上は遊技者側がプラスになります。</p></div>
<div class="grid3">
<section><h2 class="h-sm">設定6が高い機種</h2>${mini(top(5), m => pct(m.settings[5].v))}</section>
<section><h2 class="h-sm">設定1が高い機種</h2>${mini(top(0), m => pct(m.settings[0].v))}</section>
<section><h2 class="h-sm">設定差が大きい機種</h2>${mini(spreadTop, m => m.spread.toFixed(1) + 'pt')}</section>
</div>
<p class="note">同率の場合は掲載順。設定差＝確認できた最高設定と最低設定の機械割の差。</p>
<h2>全機種の設定別機械割</h2>
${filterBar(L)}${machineTable(L, machines)}${confLegend}
<h2 id="pending">確認作業中の機種（数値非掲載）</h2>
<p>以下の${pending.length}機種は、単一の二次資料でしか数値を確認できていないため、数値を掲載していません。複数資料またはメーカー公式資料で確認でき次第、掲載します。</p>
<ul class="inline-list">${pending.map(m => `<li>${esc(m.name)}（${esc(m.maker)}）</li>`).join('')}</ul>
<h2>機械割の読み方</h2>
<p>機械割の意味や、設定差・試行回数との関係は<a href="${L('/articles/kikaiwari/')}">機械割（出玉率）とは</a>、<a href="${L('/articles/probability-convergence/')}">確率の収束とは</a>で解説しています。集計結果の詳細は<a href="${L('/research/payout-analysis/')}">掲載機種の機械割を集計した独自分析</a>をご覧ください。</p>`;
  },
});

page({
  url: '/slot/compare/', crumbs: [['スロット', '/slot/'], ['機種比較', '/slot/compare/']], noindex: true,
  title: 'スロット機種比較', desc: '選択したスロット機種の設定別機械割を横並びで比較します。',
  scripts: ['/assets/compare.js'],
  body: L => `<h1>スロット機種比較</h1><p>一覧ページでチェックした機種（最大6機種）の設定別機械割を横並びで表示します。</p>
<div id="cmp-out" data-json="${L('/assets/machines.json')}"><p class="note">比較表を表示するにはJavaScriptが必要です。<a href="${L('/slot/payout/')}">設定別機械割一覧</a>でも同じ数値を確認できます。</p></div>`,
});

// メーカー
const makerGroups = makers.map(mk => ({ ...mk, list: machines.filter(m => m.maker === mk.name) })).filter(g => g.list.length);
page({
  url: '/slot/makers/', crumbs: [['スロット', '/slot/'], ['メーカー別', '/slot/makers/']],
  title: 'スロットメーカー別機種一覧', desc: `スロット${makerGroups.length}メーカー・${machines.length}機種をメーカー別に掲載。各機種の設定別機械割へリンクしています。`,
  body: L => `<h1>スロットメーカー別機種一覧</h1>${updatedLine(latestChecked)}
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>メーカー</th><th class="r">掲載機種数</th><th>機種</th></tr></thead><tbody>
${makerGroups.sort((a, b) => a.kana.localeCompare(b.kana, 'ja')).map(g => `<tr><th>${g.list.length >= 3 ? `<a href="${L('/slot/makers/' + g.slug + '/')}">${esc(g.name)}</a>` : esc(g.name)}</th><td class="r">${g.list.length}</td><td>${g.list.map(m => `<a href="${L(m.url)}">${esc(m.name)}</a>`).join('、')}</td></tr>`).join('')}
</tbody></table></div><p class="note">メーカー名が未確認の機種は<a href="${L('/slot/machines/')}">機種一覧</a>に掲載しています。掲載3機種以上のメーカーには個別ページがあります。</p>`,
});
for (const g of makerGroups.filter(g => g.list.length >= 3)) {
  const u = `/slot/makers/${g.slug}/`;
  const s6 = g.list.map(m => m.settings[5]).filter(s => s.status === 'ok').map(s => s.v);
  page({
    url: u, crumbs: [['スロット', '/slot/'], ['メーカー別', '/slot/makers/'], [g.name, u]],
    title: `${g.name}のスロット機種一覧と設定別機械割`,
    desc: `${g.name}のスロット${g.list.length}機種の設定1〜6の機械割（出玉率）を一覧で掲載。設定6の平均は${pct(avg(s6))}（当サイト集計）。`,
    body: L => `<h1>${esc(g.name)}のスロット機種一覧<span class="h1-sub">設定別機械割</span></h1>${updatedLine(latestChecked)}
<div class="box box-summary"><p>当サイトに掲載している${esc(g.name)}のスロットは${g.list.length}機種です。設定6の機械割の平均は${pct(avg(s6))}です（確認できた機種のみで計算）。</p></div>
${machineTable(L, g.list, 'mk')}${confLegend}`,
  });
}

// スロットTOP
page({
  url: '/slot/', crumbs: [['スロット', '/slot/']], lastmod: latestChecked,
  title: 'スロット（パチスロ）機種情報・設定別機械割',
  desc: `スロット${machines.length}機種の設定別機械割（出玉率）、メーカー別一覧、機種比較。スマスロ・メダル機の区分ごとの平均値も掲載しています。`,
  body: L => `<h1>スロット（パチスロ）機種情報</h1>${updatedLine(latestChecked)}
<ul class="subnav"><li><a href="${L('/slot/machines/')}">機種一覧</a></li><li><a href="${L('/slot/payout/')}">設定別機械割一覧</a></li><li><a href="${L('/slot/makers/')}">メーカー別</a></li><li><a href="${L('/new-machines/')}">新台情報</a></li><li><a href="${L('/tools/payout-calc/')}">理論収支計算</a></li></ul>
<h2>区分別の掲載状況</h2>
<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>区分</th><th>掲載機種数</th><th>設定1の平均</th><th>設定6の平均</th></tr></thead><tbody>
${Object.entries(STATS).filter(([, s]) => s.n).map(([k, s]) => `<tr><th>${k}</th><td>${s.n}</td><td>${pct(s.avgS1)}</td><td>${pct(s.avgS6)}</td></tr>`).join('')}
<tr class="total"><th>合計</th><td>${machines.length}</td><td>${pct(avg(allS1))}</td><td>${pct(avg(allS6))}</td></tr></tbody></table></div>
<p class="note">区分「未確認」は、当サイトでスマスロ・メダル機の区分を確認できていない機種です。</p>
<h2>最近確認した機種</h2>
${machineTable(L, [...machines].sort((a, b) => (b.checked_date || '').localeCompare(a.checked_date || '')).slice(0, 15), 'recent')}
<p class="more"><a href="${L('/slot/machines/')}">全${machines.length}機種の一覧へ</a></p>
<h2>スロットの基礎知識</h2>
<ul>${articles.filter(a => a.tags?.includes('slot')).map(a => `<li><a href="${L(a.url)}">${esc(a.title)}</a></li>`).join('')}</ul>`,
});

// ------------------------------------------------------------ パチンコ・新台・店舗
page({
  url: '/pachinko/', crumbs: [['パチンコ', '/pachinko/']],
  title: 'パチンコ機種情報・ボーダーライン',
  desc: 'パチンコのスペックの読み方、ボーダーラインの計算方法、交換率による違いを解説。ボーダー計算ツールで自分の条件の理論値を計算できます。',
  body: L => `<h1>パチンコ機種情報</h1>${updatedLine(TODAY)}
<div class="box box-notice"><p><strong>機種別スペックは掲載準備中です。</strong>メーカー公表のスペック（大当たり確率・RUSH突入率・継続率・出玉）を出典つきで確認できた機種から順次掲載します。未確認の数値は掲載しません。</p></div>
<h2>今すぐ使えるツール・解説</h2>
<ul class="link-list">
<li><a href="${L('/tools/border/')}">パチンコのボーダー計算ツール</a>：大当たり確率・平均出玉・交換率から、1,000円あたりのボーダー回転数を計算</li>
<li><a href="${L('/articles/pachinko-border/')}">ボーダーラインとは？計算式と交換率の影響</a></li>
<li><a href="${L('/tools/probability/')}">確率の変動シミュレーター</a>：大当たり確率と試行回数から、当選回数のばらつきを計算</li>
</ul>
<h2>パチンコのスペック表の主な項目</h2>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>項目</th><th>意味</th></tr></thead><tbody>
<tr><th>大当たり確率</th><td>通常時に大当たりを引く確率。「1/319.7」のように分数で表す。分母が大きいほど当たりにくい。</td></tr>
<tr><th>RUSH突入率</th><td>大当たり後に連チャンしやすい状態（RUSH）へ入る割合。</td></tr>
<tr><th>RUSH継続率</th><td>RUSH中に次の大当たりを引いてRUSHが続く割合。</td></tr>
<tr><th>ST・時短回数</th><td>大当たり確率が上がる（ST）または電チューの開放が増える（時短）状態の回転数。</td></tr>
<tr><th>ラウンド振り分け</th><td>大当たり1回あたりのラウンド数と、その選ばれる割合。出玉量に直結する。</td></tr>
<tr><th>賞球数・カウント数</th><td>1個入賞あたりの払い出し個数と、1ラウンドで入賞できる上限個数。</td></tr>
<tr><th>ラッキートリガー</th><td>特定の条件で、より出玉性能の高い状態へ移行する仕組み。搭載の有無は機種ごとに異なる。</td></tr>
<tr><th>ボーダーライン</th><td>理論上の収支がちょうど0になる、1,000円あたりの回転数。</td></tr>
</tbody></table></div>`,
});

page({
  url: '/new-machines/', crumbs: [['新台情報', '/new-machines/']], noindex: true,
  title: 'パチンコ・スロット新台情報', desc: 'パチンコ・スロットの新台導入情報（準備中）。',
  body: L => `<h1>新台情報</h1>${updatedLine(TODAY)}
<div class="box box-notice"><p><strong>新台情報は掲載準備中です。</strong>導入日はメーカー公式発表で確認できたものだけを掲載する方針のため、確認体制が整うまで公開を控えています。</p></div>
<p>現在は<a href="${L('/slot/machines/')}">スロット機種一覧</a>で、確認済みの機種の設定別機械割を公開しています。</p>`,
});

const totalA = prefs.reduce((s, p) => s + p.a, 0), totalB = prefs.reduce((s, p) => s + p.b, 0);
const regions = [...new Set(prefs.map(p => p.region))].map(r => ({ r, a: prefs.filter(p => p.region === r).reduce((s, p) => s + p.a, 0), b: prefs.filter(p => p.region === r).reduce((s, p) => s + p.b, 0), n: prefs.filter(p => p.region === r).length }));
const storeDesc = `全国47都道府県のパチンコ店の掲載件数を、2つの店舗検索サイトで数えて比較。全国合計は${totalA.toLocaleString()}件と${totalB.toLocaleString()}件（${fmtDate(prefs[0].checked_date)}時点、当サイト調べ）。`;
page({
  url: '/stores/', crumbs: [['店舗情報', '/stores/']], lastmod: prefs[0].checked_date,
  title: '全国パチンコ店舗数（都道府県別）',
  desc: storeDesc,
  jsonld: [{ '@context': 'https://schema.org', '@type': 'Dataset', name: '都道府県別パチンコ店舗掲載件数', description: storeDesc, url: abs('/stores/'), creator: { '@type': 'Organization', name: site.publisher }, dateModified: prefs[0].checked_date, isAccessibleForFree: true, inLanguage: 'ja', spatialCoverage: '日本', temporalCoverage: prefs[0].checked_date }],
  body: L => `<h1>全国パチンコ店舗数（都道府県別）</h1>${updatedLine(prefs[0].checked_date, '（集計時点）')}
<div class="box box-summary"><p class="box-title">要約</p><p>${fmtDate(prefs[0].checked_date)}時点で、店舗検索サイトAの全国掲載件数は<strong>${totalA.toLocaleString()}件</strong>、サイトBは<strong>${totalB.toLocaleString()}件</strong>でした。掲載件数が最も多いのは東京都、少ないのは鳥取県です（サイトA）。</p></div>
<p class="note">サイトA＝DMMぱちタウン、サイトB＝P-WORLD。各サイトの都道府県別の掲載件数を当サイトが数えた集計値です。店舗検索サイトの掲載件数は、実際の営業店舗数（警察庁統計の営業所数など）と一致するとは限りません。店舗ごとの情報は掲載していません。</p>
<ul class="subnav"><li><a href="#pref">都道府県別</a></li><li><a href="#region">地方別</a></li><li><a href="${L('/research/store-count/')}">独自分析：掲載件数の差を読む</a></li><li><a href="${L('/stores/open/')}">新規出店</a></li><li><a href="${L('/stores/closed/')}">閉店情報</a></li></ul>
<h2 id="region">地方別</h2>
<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>地方</th><th>都道府県数</th><th>サイトA</th><th>サイトB</th><th>差（A−B）</th></tr></thead><tbody>
${regions.map(x => `<tr><th>${x.r}</th><td>${x.n}</td><td>${x.a.toLocaleString()}</td><td>${x.b.toLocaleString()}</td><td>${(x.a - x.b).toLocaleString()}</td></tr>`).join('')}
<tr class="total"><th>全国</th><td>47</td><td>${totalA.toLocaleString()}</td><td>${totalB.toLocaleString()}</td><td>${(totalA - totalB).toLocaleString()}</td></tr></tbody></table></div>
<h2 id="pref">都道府県別</h2>
<div class="tbl-wrap"><table class="tbl tbl-num sortable"><thead><tr><th data-sort="num">No.</th><th data-sort="text">都道府県</th><th data-sort="text">地方</th><th data-sort="num">サイトA</th><th data-sort="num">サイトB</th><th data-sort="num">差（A−B）</th><th data-sort="num">全国シェア（A）</th></tr></thead><tbody>
${prefs.map(p => `<tr><td data-v="${p.pref_code}">${Number(p.pref_code)}</td><th>${p.pref}</th><td>${p.region}</td><td data-v="${p.a}">${p.a}</td><td data-v="${p.b}">${p.b}</td><td data-v="${p.a - p.b}">${p.a - p.b}</td><td data-v="${p.a / totalA}">${(p.a / totalA * 100).toFixed(1)}%</td></tr>`).join('')}
</tbody></table></div>
<p class="note">集計日：${fmtDate(prefs[0].checked_date)}。見出しをクリックすると並べ替えできます。</p>`,
});
for (const [u, t, d] of [['/stores/open/', 'パチンコ店 新規出店情報', '新規出店'], ['/stores/closed/', 'パチンコ店 閉店情報', '閉店']]) {
  page({
    url: u, crumbs: [['店舗情報', '/stores/'], [t, u]], noindex: true, title: t, desc: `${t}（準備中）`,
    body: L => `<h1>${t}</h1><div class="box box-notice"><p><strong>${d}情報は掲載準備中です。</strong>店舗の公式発表などで確認できた情報のみを掲載する方針です。</p></div><p><a href="${L('/stores/')}">都道府県別の店舗掲載件数</a>へ</p>`,
  });
}

// ------------------------------------------------------------ 独自研究（データから自動生成）
{
  const u = '/research/payout-analysis/';
  const f6 = freq(allS6), f1 = freq(allS1);
  const s3none = missing(3), s4none = missing(4), s1none = missing(1);
  const sm = STATS['スマスロ'], md_ = STATS['メダル機'];
  const top6 = f6[0];
  const desc = `当サイト掲載のスロット${machines.length}機種の設定別機械割を集計。設定1の平均${pct(avg(allS1))}、設定6の平均${pct(avg(allS6))}、設定6で最も多い値は${top6[0]}%（${top6[1]}機種）。非搭載設定の割合も分析。`;
  const faq = [
    { q: 'スロットの設定1の機械割は平均どのくらい？', a: `当サイト掲載${allS1.length}機種の設定1の平均は${pct(avg(allS1))}、最小${pct(Math.min(...allS1))}、最大${pct(Math.max(...allS1))}です（${TODAY}時点の集計）。` },
    { q: 'スマスロの設定6の機械割で多い値は？', a: `当サイト掲載のスマスロ${sm.s6.length}機種のうち、設定6の機械割が${freq(sm.s6)[0][0]}%の機種が${freq(sm.s6)[0][1]}機種で最多でした。` },
  ];
  page({
    url: u, crumbs: [['業界分析', '/industry/'], ['機械割の集計分析', u]], ogType: 'article',
    title: `スロット${machines.length}機種の設定別機械割を集計【独自分析】`, desc,
    jsonld: [
      { '@context': 'https://schema.org', '@type': 'Article', headline: `スロット${machines.length}機種の設定別機械割を集計`, description: desc, datePublished: '2026-12-11', dateModified: TODAY, author: { '@type': 'Organization', name: site.author }, publisher: { '@type': 'Organization', name: site.publisher }, mainEntityOfPage: abs(u) },
      { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
    ],
    body: L => `<article><h1>スロット${machines.length}機種の設定別機械割を集計<span class="h1-sub">独自分析</span></h1>
<p class="meta">更新日：<time datetime="${TODAY}">${fmtDate(TODAY)}</time>（データ更新時に自動再集計）｜著者：${esc(site.author)}</p>
<div class="box box-summary"><p class="box-title">結論</p><ul>
<li>掲載${machines.length}機種の設定1の機械割は平均<strong>${pct(avg(allS1))}</strong>、設定6は平均<strong>${pct(avg(allS6))}</strong>。</li>
<li>設定6で最も多い値は<strong>${top6[0]}%</strong>で、${allS6.length}機種中${top6[1]}機種（${(top6[1] / allS6.length * 100).toFixed(0)}%）が同じ値でした。</li>
<li>設定3が非搭載の機種は${s3none}機種、設定4が非搭載は${s4none}機種、設定1が非搭載は${s1none}機種でした。</li>
</ul></div>
<h2>集計の対象と方法</h2>
<p>当サイトの<a href="${L('/slot/payout/')}">設定別機械割一覧</a>に掲載している${machines.length}機種（確認状況A・B）が対象です。数値を確認できていない${pending.length}機種は除外しています。平均は単純平均（機種ごとの設置台数で重み付けしていない）です。</p>
<h2>区分別の平均</h2>
<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>区分</th><th>機種数</th><th>設定1平均</th><th>設定6平均</th><th>設定6最大</th><th>設定6最小</th></tr></thead><tbody>
${[['スマスロ', sm], ['メダル機', md_]].filter(([, s]) => s.n).map(([k, s]) => `<tr><th>${k}</th><td>${s.n}</td><td>${pct(s.avgS1)}</td><td>${pct(s.avgS6)}</td><td>${pct(Math.max(...s.s6))}</td><td>${pct(Math.min(...s.s6))}</td></tr>`).join('')}
</tbody></table></div>
<p class="note">区分を確認できていない${STATS['未確認'].n}機種は上表から除外しています。</p>
<h2>設定6の機械割の分布</h2>
<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>設定6の機械割</th><th>機種数</th><th>割合</th></tr></thead><tbody>
${f6.slice(0, 12).map(([v, c]) => `<tr><th>${v}%</th><td>${c}</td><td>${(c / allS6.length * 100).toFixed(1)}%</td></tr>`).join('')}
</tbody></table></div>
<h2>設定1の機械割の分布</h2>
<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>設定1の機械割</th><th>機種数</th><th>割合</th></tr></thead><tbody>
${f1.slice(0, 12).map(([v, c]) => `<tr><th>${v}%</th><td>${c}</td><td>${(c / allS1.length * 100).toFixed(1)}%</td></tr>`).join('')}
</tbody></table></div>
<h2>考察</h2>
<ul class="facts">
<li><span class="lbl lbl-fact">事実</span>スマスロの設定6は特定の値に集中しており、機種間の差は設定6よりも中間設定（設定4・5）や設定1に表れやすい傾向があります（上表と<a href="${L('/slot/payout/')}">一覧表</a>参照）。</li>
<li><span class="lbl lbl-op">見解</span>設定6の値が横並びの機種同士を比べるときは、設定1の高さや設定差の大きさが「機種の性格」を見分ける手がかりになります。設定差が大きい機種ほど、設定による理論上の差が大きいことを意味します。</li>
<li><span class="lbl lbl-op">見解</span>非搭載の設定がある機種は、設定段階の数が少ない分、ホールの設定配分の選択肢も少なくなります。</li>
</ul>
<h2>よくある質問</h2><dl class="faq">${faq.map(f => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join('')}</dl>
<h2>出典・注意事項</h2>
<p class="note">各機種の数値の出典と確認状況は、機種ページに記載しています。メーカー公式資料での照合は未完了の機種を含みます。集計値はデータの追加・修正により変わります。</p>
</article>`,
  });
}
{
  const u = '/research/store-count/';
  const diffs = [...prefs].map(p => ({ ...p, d: p.a - p.b, r: p.b ? p.b / p.a : 0 })).sort((x, y) => x.r - y.r);
  const desc = `2つの店舗検索サイトの都道府県別パチンコ店掲載件数を比較。全国では${totalA.toLocaleString()}件と${totalB.toLocaleString()}件で差は${(totalA - totalB).toLocaleString()}件。差が大きい県と、その読み方を解説。`;
  page({
    url: u, crumbs: [['業界分析', '/industry/'], ['店舗掲載件数の比較', u]], ogType: 'article', lastmod: prefs[0].checked_date,
    title: 'パチンコ店の掲載件数は検索サイトでどれだけ違う？47都道府県比較【独自集計】', desc,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'Article', headline: 'パチンコ店の掲載件数を検索サイト間で比較（47都道府県）', description: desc, datePublished: '2026-12-11', dateModified: TODAY, author: { '@type': 'Organization', name: site.author }, publisher: { '@type': 'Organization', name: site.publisher }, mainEntityOfPage: abs(u) }],
    body: L => `<article><h1>パチンコ店の掲載件数を検索サイト間で比較<span class="h1-sub">47都道府県・独自集計</span></h1>
<p class="meta">集計日：${fmtDate(prefs[0].checked_date)}｜著者：${esc(site.author)}</p>
<div class="box box-summary"><p class="box-title">結論</p><ul>
<li>全国の掲載件数はサイトA（DMMぱちタウン）${totalA.toLocaleString()}件、サイトB（P-WORLD）${totalB.toLocaleString()}件で、差は${(totalA - totalB).toLocaleString()}件（${((totalA - totalB) / totalA * 100).toFixed(1)}%）でした。</li>
<li>サイトBの件数がサイトAに比べて最も少なかったのは${diffs[0].pref}（${diffs[0].b}件／${diffs[0].a}件）でした。</li>
<li>どちらの件数も「サイトに掲載されている件数」であり、営業中の店舗数そのものではありません。</li>
</ul></div>
<h2>差が大きい都道府県</h2>
<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>都道府県</th><th>サイトA</th><th>サイトB</th><th>B÷A</th></tr></thead><tbody>
${diffs.slice(0, 10).map(p => `<tr><th>${p.pref}</th><td>${p.a}</td><td>${p.b}</td><td>${(p.r * 100).toFixed(0)}%</td></tr>`).join('')}
</tbody></table></div>
<h2>件数の差をどう読むか</h2>
<ul class="facts">
<li><span class="lbl lbl-fact">事実</span>店舗検索サイトは、掲載の基準（休業中の店舗、新規店の登録時期、ゲームセンター併設の扱いなど）がサイトごとに異なります。</li>
<li><span class="lbl lbl-op">見解</span>市場規模や店舗数の推移を分析するときは、1つの検索サイトの件数だけに頼らず、警察庁が公表する営業所数などの公的統計と組み合わせることが重要です。当サイトでは公的統計との比較を今後追加します。</li>
<li><span class="lbl lbl-op">見解</span>差が大きい地域は、どちらかのサイトの情報更新が追いついていない可能性もあるため、店舗の公式情報で確認するのが確実です。</li>
</ul>
<p>全都道府県の件数は<a href="${L('/stores/')}">全国パチンコ店舗数（都道府県別）</a>に掲載しています。</p>
<h2>出典・注意事項</h2><p class="note">DMMぱちタウン・P-WORLDの都道府県別掲載件数を当サイトが${fmtDate(prefs[0].checked_date)}に数えた値です。店舗ごとの情報は転載していません。</p>
</article>`,
  });
}

// ------------------------------------------------------------ 記事
for (const a of articles) {
  const { html, toc } = md(a.body, { linkFn: u => relFrom(a.url)(u) });
  const cat = CAT[a.category];
  const crumbs = [[cat.name, cat.url], [a.title, a.url]];
  const related = (a.related || []).map(id => articles.find(x => x.id === id)).filter(Boolean);
  const more = related.length ? related : articles.filter(x => x.category === a.category && x.id !== a.id).slice(0, 5);
  const ld = [{ '@context': 'https://schema.org', '@type': 'Article', headline: a.title, description: a.description, datePublished: a.published, dateModified: a.updated || a.published, author: { '@type': 'Organization', name: site.author }, publisher: { '@type': 'Organization', name: site.publisher }, mainEntityOfPage: abs(a.url), inLanguage: 'ja' }];
  if (a.faq?.length) ld.push({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: a.faq.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  page({
    url: a.url, crumbs, jsonld: ld, ogType: 'article', lastmod: a.updated || a.published,
    title: a.title, desc: a.description,
    scripts: a.scripts,
    body: L => `<article class="art">
<h1>${esc(a.title)}</h1>
<p class="meta">公開日：<time datetime="${a.published}">${fmtDate(a.published)}</time>${a.updated && a.updated !== a.published ? `｜更新日：<time datetime="${a.updated}">${fmtDate(a.updated)}</time>` : ''}｜著者：<a href="${L('/about/')}">${esc(site.author)}</a>｜カテゴリー：<a href="${L(cat.url)}">${cat.name}</a></p>
<div class="box box-summary"><p class="box-title">結論・要約</p><ul>${a.summary.map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>
${toc.length > 2 ? `<nav class="toc" aria-label="目次"><p class="toc-h">目次</p><ol>${toc.filter(t => t.lv === 2).map(t => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}${a.faq?.length ? '<li><a href="#faq">よくある質問</a></li>' : ''}<li><a href="#src">出典</a></li></ol></nav>` : ''}
${html}
${adSlot('in')}
${a.faq?.length ? `<h2 id="faq">よくある質問</h2><dl class="faq">${a.faq.map(f => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join('')}</dl>` : ''}
<h2 id="src">出典</h2>
${a.sources?.length ? `<ul class="src">${a.sources.map(s => `<li>${s.url ? `<a href="${esc(s.url)}" rel="nofollow noopener" target="_blank">${esc(s.title)}</a>` : esc(s.title)}${s.note ? `（${esc(s.note)}）` : ''}</li>`).join('')}</ul>` : '<p class="note">本記事は当サイトの計算・解説によるもので、特定の外部資料に依拠していません。計算式は本文に記載しています。</p>'}
<h2>注意事項</h2><p class="note">本記事の数値は理論値や計算例であり、実際の遊技結果や利益を保証するものではありません。遊技は余裕のある範囲で楽しみましょう（<a href="${L('/risk/')}">相談窓口</a>）。</p>
${more.length ? `<h2>関連記事</h2><ul class="link-list">${more.map(x => `<li><a href="${L(x.url)}">${esc(x.title)}</a></li>`).join('')}</ul>` : ''}
</article>`,
  });
}

// 記事一覧
const listArticles = (L, list) => `<ul class="alist">${list.map(a => `<li><time datetime="${a.updated || a.published}">${fmtDateDot(a.updated || a.published)}</time><a href="${L(a.url)}">${esc(a.title)}</a><p>${esc(a.description)}</p></li>`).join('')}</ul>`;
page({
  url: '/school/', crumbs: [['必勝講座', '/school/']],
  title: '必勝講座：機械割・確率・期待値の基礎', desc: '機械割、設定、確率の収束、期待値、ボーダーライン、データ表示機の読み方など、パチンコ・スロットを理論で理解するための基礎講座。',
  body: L => `<h1>必勝講座</h1><p class="lead">「必勝」はサイト名であり、勝ちを約束するものではありません。この講座では、数字の意味と計算方法を正しく理解することを目的にしています。</p>${listArticles(L, articles.filter(a => a.category === 'school'))}`,
});
const researchLinks = [['/research/payout-analysis/', `スロット${machines.length}機種の設定別機械割を集計【独自分析】`, '設定1・設定6の平均と分布、非搭載設定の割合をデータから自動集計。'], ['/research/store-count/', 'パチンコ店の掲載件数を検索サイト間で比較【独自集計】', '47都道府県の掲載件数を2サイトで比較し、件数の差の読み方を解説。']];
page({
  url: '/industry/', crumbs: [['業界分析', '/industry/']],
  title: '業界分析・独自研究', desc: 'パチンコ店の利益構造、新台入替の経済性、機械割データの集計、全国店舗数の比較など、経営者目線の業界分析と独自研究。',
  body: L => `<h1>業界分析・独自研究</h1>
<h2>独自研究（データ集計）</h2><ul class="alist">${researchLinks.map(([u, t, d]) => `<li><a href="${L(u)}">${t}</a><p>${d}</p></li>`).join('')}</ul>
<h2>経営・業界の解説</h2>${listArticles(L, articles.filter(a => a.category === 'industry'))}
<h2>業界ニュース</h2><p class="note">業界ニュースは、一次情報（企業・団体の公式発表）を確認できる体制が整い次第掲載します。</p>`,
});
page({
  url: '/research/', crumbs: [['業界分析', '/industry/'], ['独自研究', '/research/']],
  title: '独自研究一覧', desc: '当サイトがデータを集計・分析した独自研究の一覧。',
  body: L => `<h1>独自研究</h1><ul class="alist">${researchLinks.map(([u, t, d]) => `<li><a href="${L(u)}">${t}</a><p>${d}</p></li>`).join('')}</ul>`,
});

// ------------------------------------------------------------ ツール
const TOOLS = [
  ['/tools/payout-calc/', '理論収支計算（機械割から理論差枚）', '機械割・ゲーム数から理論上の差枚と金額を計算'],
  ['/tools/probability/', '確率の変動シミュレーター', '確率と試行回数から、当選回数のばらつき（95%の範囲）を計算'],
  ['/tools/border/', 'パチンコのボーダー計算', '大当たり確率・平均出玉・交換率からボーダー回転数を計算'],
  ['/tools/payback/', '機械代の投資回収シミュレーション', '機械代・台粗利・稼働日数から回収期間を計算（ホール経営者向け）'],
];
page({
  url: '/tools/', crumbs: [['データ・ツール', '/tools/']],
  title: 'データ・計算ツール', desc: '機械割からの理論収支、確率の変動、パチンコのボーダー、機械代の投資回収を計算できる無料ツール。計算式と前提条件を明示しています。',
  body: L => `<h1>データ・計算ツール</h1><p>すべてのツールで計算式・前提条件・限界を明示しています。計算結果は理論値であり、実際の利益を保証するものではありません。</p>
<div class="tbl-wrap"><table class="tbl"><thead><tr><th>ツール</th><th>内容</th></tr></thead><tbody>${TOOLS.map(([u, t, d]) => `<tr><th><a href="${L(u)}">${t}</a></th><td>${d}</td></tr>`).join('')}
<tr><th><a href="${L('/slot/payout/')}">設定別機械割一覧</a></th><td>スロットの設定別機械割を並べ替え・比較</td></tr>
<tr><th><a href="${L('/slot/machines/')}">機種比較</a></th><td>一覧でチェックした機種を横並びで比較</td></tr>
</tbody></table></div>`,
});
const toolPages = JSON.parse(fs.readFileSync(path.join(DATA, 'tools.json'), 'utf8'));
for (const t of toolPages) {
  page({
    url: t.url, crumbs: [['データ・ツール', '/tools/'], [t.title, t.url]], title: t.title, desc: t.description,
    scripts: ['/assets/tools.js'],
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebApplication', name: t.title, description: t.description, url: abs(t.url), applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' } }],
    body: L => `<h1>${esc(t.title)}</h1>${updatedLine('2026-12-11')}
<div class="box box-summary"><p>${esc(t.lead)}</p></div>
<form class="tool" data-tool="${t.tool}" onsubmit="return false">${t.inputs.map(i => `<label><span>${esc(i.label)}</span><input type="number" name="${i.name}" value="${i.value}" step="${i.step || 'any'}" ${i.min != null ? `min="${i.min}"` : ''} inputmode="decimal">${i.unit ? `<em>${esc(i.unit)}</em>` : ''}</label>`).join('')}
<button type="button" class="btn calc">計算する</button></form>
<div class="tool-out" aria-live="polite"><noscript><p class="note">計算にはJavaScriptが必要です。下の計算式で手計算もできます。</p></noscript></div>
${md(t.explain, { linkFn: u => L(u), idPrefix: 't' }).html}`,
  });
}

// ------------------------------------------------------------ 固定ページ
const staticPages = JSON.parse(fs.readFileSync(path.join(DATA, 'static-pages.json'), 'utf8'));
for (const s of staticPages) {
  page({
    url: s.url, crumbs: [[s.title, s.url]], title: s.title, desc: s.description, lastmod: s.updated,
    body: L => `<h1>${esc(s.title)}</h1>${updatedLine(s.updated)}${md(s.body.replace(/\{\{contact\}\}/g, site.contactUrl ? `[お問い合わせフォーム](${site.contactUrl})` : 'お問い合わせフォームは現在準備中です。準備が整い次第、このページに掲載します'), { linkFn: u => L(u) }).html}`,
  });
}

page({
  url: '/updates/', crumbs: [['更新履歴', '/updates/']], title: '更新履歴', desc: 'パチスロ必勝教室のデータ・記事の更新履歴。',
  body: L => `<h1>更新履歴</h1><ul class="upd">${updates.map(u => `<li><time datetime="${u.date}">${fmtDateDot(u.date)}</time><span class="tag">${esc(u.type)}</span><a href="${L(u.url)}">${esc(u.title)}</a></li>`).join('')}</ul>`,
});

page({
  url: '/search/', crumbs: [['サイト内検索', '/search/']], noindex: true, title: 'サイト内検索', desc: 'パチスロ必勝教室のサイト内検索。',
  scripts: ['/assets/search.js'],
  body: L => `<h1>サイト内検索</h1><form action="${L('/search/')}" method="get" class="filter"><label>キーワード <input type="search" name="q" id="sq"></label><button class="btn">検索</button></form>
<div id="sres" data-index="${L('/assets/search-index.json')}"><noscript><p>検索にはJavaScriptが必要です。<a href="${L('/slot/machines/')}">スロット機種一覧</a>、<a href="${L('/school/')}">必勝講座</a>から探すこともできます。</p></noscript></div>`,
});

// ------------------------------------------------------------ トップページ
page({
  url: '/', title: site.name, desc: site.description,
  jsonld: [
    { '@context': 'https://schema.org', '@type': 'WebSite', name: site.name, url: abs('/'), inLanguage: 'ja', description: site.description, potentialAction: { '@type': 'SearchAction', target: abs('/search/') + '?q={search_term_string}', 'query-input': 'required name=search_term_string' } },
    { '@context': 'https://schema.org', '@type': 'Organization', name: site.publisher, url: abs('/') },
  ],
  body: L => {
    const top6 = [...machines].filter(m => m.settings[5].status === 'ok').sort((a, b) => b.settings[5].v - a.settings[5].v || b.settings[0].v - a.settings[0].v).slice(0, 10);
    const top1 = [...machines].filter(m => m.settings[0].status === 'ok').sort((a, b) => b.settings[0].v - a.settings[0].v).slice(0, 10);
    const recent = [...machines].sort((a, b) => (b.checked_date || '').localeCompare(a.checked_date || '')).slice(0, 12);
    const topPrefs = [...prefs].sort((a, b) => b.a - a.a).slice(0, 10);
    return `<h1 class="top-h1">${esc(site.name)}<span class="h1-sub">${esc(site.tagline)}</span></h1>
<nav class="toc-inline" aria-label="ページ内目次"><a href="#upd">更新情報</a><a href="#slot">スロット</a><a href="#payout">機械割</a><a href="#pachinko">パチンコ</a><a href="#stores">店舗</a><a href="#research">独自分析</a><a href="#school">必勝講座</a><a href="#tools">ツール</a></nav>
<section id="upd"><h2 class="h-bar">パチンコ・スロット更新情報</h2>
<ul class="upd">${updates.slice(0, 6).map(u => `<li><time datetime="${u.date}">${fmtDateDot(u.date)}</time><span class="tag">${esc(u.type)}</span><a href="${L(u.url)}">${esc(u.title)}</a></li>`).join('')}
${recent.slice(0, 6).map(m => `<li><time datetime="${m.checked_date}">${fmtDateDot(m.checked_date)}</time><span class="tag">機種</span><a href="${L(m.url)}">${esc(m.name)}</a> 設定別機械割を確認</li>`).join('')}</ul>
<p class="more"><a href="${L('/updates/')}">更新履歴をすべて見る</a></p></section>
<section id="slot"><h2 class="h-bar">スロット 機種検索</h2>
<form class="filter" action="${L('/slot/machines/')}" method="get"><label>機種名 <input type="search" name="q" placeholder="例：ジャグラー"></label><label>メーカー <select name="maker"><option value="">すべて</option>${[...new Set(machines.map(m => m.maker))].filter(x => x !== '未確認').sort().map(x => `<option>${esc(x)}</option>`).join('')}</select></label><button class="btn">検索</button></form>
<h3 class="h-sm">最近確認した機種</h3>
<ul class="mgrid">${recent.map(m => `<li><a href="${L(m.url)}"><span class="mg-name">${esc(m.name)}</span><span class="mg-sub">${esc(m.maker)}｜設定6 ${m.settings[5].status === 'ok' ? pct(m.settings[5].v) : '—'}</span></a></li>`).join('')}</ul>
<h3 class="h-sm">メーカーから探す</h3>
<p class="kana-idx">${makerGroups.sort((a, b) => a.kana.localeCompare(b.kana, 'ja')).map(g => `<a href="${L(g.list.length >= 3 ? '/slot/makers/' + g.slug + '/' : '/slot/makers/')}">${esc(g.name)}<small>(${g.list.length})</small></a>`).join('')}</p>
</section>
${adSlot('in')}
<section id="payout"><h2 class="h-bar">設定別機械割ランキング</h2>
<div class="grid2">
<div><h3 class="h-sm">設定6の機械割 上位10機種</h3><table class="tbl tbl-rank"><tbody>${top6.map((m, i) => `<tr><td class="rk">${i + 1}</td><td><a href="${L(m.url)}">${esc(m.name)}</a></td><td class="r">${pct(m.settings[5].v)}</td></tr>`).join('')}</tbody></table></div>
<div><h3 class="h-sm">設定1の機械割 上位10機種</h3><table class="tbl tbl-rank"><tbody>${top1.map((m, i) => `<tr><td class="rk">${i + 1}</td><td><a href="${L(m.url)}">${esc(m.name)}</a></td><td class="r">${pct(m.settings[0].v)}</td></tr>`).join('')}</tbody></table></div>
</div>
<p class="more"><a href="${L('/slot/payout/')}">全${machines.length}機種の設定別機械割一覧</a>｜<a href="${L('/slot/machines/')}">機種を比較する</a></p></section>
<section id="pachinko"><h2 class="h-bar">パチンコ</h2>
<p>機種別スペックは掲載準備中です（出典を確認できた機種から掲載）。<a href="${L('/tools/border/')}">ボーダー計算ツール</a>｜<a href="${L('/articles/pachinko-border/')}">ボーダーラインの仕組み</a>｜<a href="${L('/pachinko/')}">スペック表の読み方</a></p></section>
<section id="stores"><h2 class="h-bar">全国パチンコ店舗情報</h2>
<table class="tbl tbl-rank"><thead><tr><th>順</th><th>都道府県</th><th class="r">掲載件数（サイトA）</th></tr></thead><tbody>${topPrefs.map((p, i) => `<tr><td class="rk">${i + 1}</td><td>${p.pref}</td><td class="r">${p.a}</td></tr>`).join('')}</tbody></table>
<p class="more"><a href="${L('/stores/')}">47都道府県の一覧（全国${totalA.toLocaleString()}件・${fmtDate(prefs[0].checked_date)}時点）</a></p></section>
<section id="research"><h2 class="h-bar">独自分析・業界分析</h2><ul class="alist">${researchLinks.map(([u, t]) => `<li><a href="${L(u)}">${t}</a></li>`).join('')}${articles.filter(a => a.category === 'industry').map(a => `<li><a href="${L(a.url)}">${esc(a.title)}</a></li>`).join('')}</ul></section>
<section id="school"><h2 class="h-bar">必勝講座</h2>${listArticles(L, articles.filter(a => a.category === 'school').slice(0, 8))}</section>
<section id="tools"><h2 class="h-bar">データ・計算ツール</h2><ul class="link-list">${TOOLS.map(([u, t, d]) => `<li><a href="${L(u)}">${t}</a>：${d}</li>`).join('')}</ul></section>`;
  },
});

// ------------------------------------------------------------ 書き出し
for (const p of pages) writeFile(path.join(DIST, p.url, 'index.html'), layout(p));

// 404（どの階層でも表示されるため、リンクはルート相対）
writeFile(path.join(DIST, '404.html'), layout({ url: '/404/', title: 'ページが見つかりません', desc: 'お探しのページは見つかりませんでした。', noindex: true, jsonld: [], crumbs: [], body: () => `<h1>ページが見つかりません（404）</h1><p>URLが変更されたか、削除された可能性があります。</p><ul class="link-list"><li><a href="/">トップページ</a></li><li><a href="/slot/machines/">スロット機種一覧</a></li><li><a href="/search/">サイト内検索</a></li></ul>` }).replace(/(href|src)="(\.\.\/)+/g, '$1="/'));

// 静的アセット
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
for (const f of fs.readdirSync(path.join(ROOT, 'assets'))) fs.copyFileSync(path.join(ROOT, 'assets', f), path.join(DIST, 'assets', f));

// 機種データJSON（比較・検索用）
writeFile(path.join(DIST, 'assets/machines.json'), JSON.stringify(machines.map(m => ({ id: m.id, name: m.name, maker: m.maker, cat: m.category, conf: m.confidence, s: m.settings.map(s => s.status === 'ok' ? s.v : s.status === 'none' ? 'x' : null), url: m.url }))));
const index = [
  ...machines.map(m => ({ t: m.name, u: m.url, k: `${m.maker} ${m.category} ${m.model_no}`, c: 'スロット機種' })),
  ...articles.map(a => ({ t: a.title, u: a.url, k: a.description + ' ' + (a.keywords || []).join(' '), c: CAT[a.category].name })),
  ...researchLinks.map(([u, t, d]) => ({ t, u, k: d, c: '独自研究' })),
  ...TOOLS.map(([u, t, d]) => ({ t, u, k: d, c: 'ツール' })),
  { t: '全国パチンコ店舗数（都道府県別）', u: '/stores/', k: '店舗 都道府県 件数', c: '店舗情報' },
];
writeFile(path.join(DIST, 'assets/search-index.json'), JSON.stringify(index));

// sitemap.xml（noindexページは除外）
const indexable = pages.filter(p => !p.noindex);
writeFile(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map(p => `<url><loc>${abs(p.url)}</loc><lastmod>${p.lastmod}</lastmod></url>`).join('\n')}\n</urlset>\n`);

// robots.txt：検索・AI検索（回答時の参照）は許可、AI学習目的は拒否
writeFile(path.join(DIST, 'robots.txt'), `# パチスロ必勝教室 robots.txt
# 方針：検索エンジンとAI検索（回答時の参照・引用）は許可。AIの学習目的の収集は拒否。
User-agent: *
Allow: /
Disallow: /search/
Disallow: /slot/compare/

# AI学習目的のクローラー（拒否）
User-agent: GPTBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Bytespider
Disallow: /

# AI検索・ユーザー操作による取得（許可：明示）
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Perplexity-User
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: Claude-User
Allow: /

Sitemap: ${abs('/sitemap.xml')}
`);

// llms.txt（AI向けのサイト概要）
writeFile(path.join(DIST, 'llms.txt'), `# ${site.name}
> ${site.description}

- 運営方針：数値には確認状況（A=メーカー公式照合済、B=専門資料で照合・メーカー未照合）と出典URL・確認日を付けています。未確認の値は「未確認」、存在しない設定は「非搭載」と表示し、推測値は掲載しません。
- 更新日：${TODAY}

## 主要データ
- [スロット設定別機械割一覧](${abs('/slot/payout/')})：${machines.length}機種
- [スロット機種一覧](${abs('/slot/machines/')})
- [全国パチンコ店舗数（都道府県別）](${abs('/stores/')})
- [機械割の集計分析](${abs('/research/payout-analysis/')})

## 解説記事
${articles.map(a => `- [${a.title}](${abs(a.url)})：${a.description}`).join('\n')}

## ポリシー
- [編集方針](${abs('/policy/editorial/')})
- [情報取得・出典方針](${abs('/policy/sources/')})
`);

// Atom フィード
const feedItems = [...articles.map(a => ({ t: a.title, u: a.url, d: a.updated || a.published, s: a.description })), ...updates.map(u => ({ t: u.title, u: u.url, d: u.date, s: u.type }))].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 30);
writeFile(path.join(DIST, 'feed.xml'), `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom"><title>${esc(site.name)}</title><link href="${abs('/')}"/><link rel="self" href="${abs('/feed.xml')}"/><id>${abs('/')}</id><updated>${TODAY}T00:00:00+09:00</updated>
${feedItems.map(i => `<entry><title>${esc(i.t)}</title><link href="${abs(i.u)}"/><id>${abs(i.u)}#${i.d}</id><updated>${i.d}T00:00:00+09:00</updated><summary>${esc(i.s)}</summary></entry>`).join('\n')}
</feed>`);

// Cloudflare Pages 用ヘッダー
writeFile(path.join(DIST, '_headers'), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  X-Frame-Options: SAMEORIGIN
/assets/*
  Cache-Control: public, max-age=86400
`);

// ビルドレポート
const report = { built: TODAY, siteUrl: site.siteUrl, pages: pages.length, indexable: indexable.length, noindex: pages.length - indexable.length, machinesPublished: machines.length, machinesPending: pending.length, articles: articles.length, prefectures: prefs.length };
writeFile(path.join(DIST, 'build-report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
