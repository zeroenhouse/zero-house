/* 機種比較（/slot/compare/?ids=s0001,s0002） */
(function () {
  'use strict';
  var out = document.getElementById('cmp-out'); if (!out) return;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var ids = (new URLSearchParams(location.search).get('ids') || '').split(',').filter(Boolean).slice(0, 10);
  var base = new URL('../../', location.href);
  fetch(out.getAttribute('data-json')).then(function (r) { return r.json(); }).then(function (all) {
    var list = ids.map(function (id) { return all.find(function (m) { return m.id === id; }); }).filter(Boolean);
    if (list.length < 2) { out.innerHTML = '<p>比較する機種が指定されていません。<a href="' + new URL('slot/machines/', base).href + '">機種一覧</a>で2機種以上にチェックを入れて「選択した機種を比較」を押してください。</p>'; return; }
    var cell = function (v) { return v === 'x' ? '<span class="na">非搭載</span>' : v == null ? '<span class="na">未確認</span>' : v.toFixed(1); };
    var h = '<div class="tbl-wrap"><table class="tbl tbl-num"><thead><tr><th>項目</th>' + list.map(function (m) { return '<th><a href="' + new URL(m.url.replace(/^\//, ''), base).href + '">' + esc(m.name) + '</a></th>'; }).join('') + '</tr></thead><tbody>';
    h += '<tr><th>メーカー</th>' + list.map(function (m) { return '<td>' + esc(m.maker) + '</td>'; }).join('') + '</tr>';
    h += '<tr><th>区分</th>' + list.map(function (m) { return '<td>' + esc(m.cat) + '</td>'; }).join('') + '</tr>';
    for (var i = 0; i < 6; i++) {
      var vals = list.map(function (m) { return typeof m.s[i] === 'number' ? m.s[i] : null; }).filter(function (v) { return v != null; });
      var mx = vals.length ? Math.max.apply(null, vals) : null;
      h += '<tr><th>設定' + (i + 1) + '（%）</th>' + list.map(function (m) { var v = m.s[i]; return '<td class="r' + (typeof v === 'number' && v === mx && vals.length > 1 ? ' hi' : '') + '">' + cell(v) + '</td>'; }).join('') + '</tr>';
    }
    h += '<tr><th>確認レベル</th>' + list.map(function (m) { return '<td class="c"><span class="conf conf-' + m.conf + '">' + m.conf + '</span></td>'; }).join('') + '</tr>';
    h += '</tbody></table></div><p class="note">赤字は各設定の中で最も高い値。数値は機種ページに記載の出典で確認した公表値・資料値です。</p>';
    out.innerHTML = h;
  }).catch(function () { out.innerHTML = '<p>データを読み込めませんでした。</p>'; });
})();
