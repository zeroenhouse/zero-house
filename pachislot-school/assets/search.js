/* サイト内検索（静的インデックス） */
(function () {
  'use strict';
  var out = document.getElementById('sres'); if (!out) return;
  var q = new URLSearchParams(location.search).get('q') || '';
  var inp = document.getElementById('sq'); if (inp) inp.value = q;
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var norm = function (s) { return (s || '').toLowerCase().replace(/[ァ-ン]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); }).replace(/[・：:　\s]/g, ''); };
  var base = new URL('../', location.href);
  var render = function (idx, query) {
    var terms = query.split(/[\s　]+/).map(norm).filter(Boolean);
    if (!terms.length) { out.innerHTML = '<p>キーワードを入力してください。</p>'; return; }
    var hits = idx.map(function (d) {
      var t = norm(d.t), k = norm(d.k), s = 0;
      for (var i = 0; i < terms.length; i++) { var w = terms[i]; if (t.indexOf(w) >= 0) s += 3; else if (k.indexOf(w) >= 0) s += 1; else return null; }
      return { d: d, s: s };
    }).filter(Boolean).sort(function (a, b) { return b.s - a.s; });
    out.innerHTML = '<p>「' + esc(query) + '」の検索結果：<b>' + hits.length + '件</b></p>' + (hits.length ? '<ul class="alist">' + hits.slice(0, 100).map(function (h) { return '<li><a href="' + new URL(h.d.u.replace(/^\//, ''), base).href + '">' + esc(h.d.t) + '</a> <span class="tag">' + esc(h.d.c) + '</span></li>'; }).join('') + '</ul>' : '<p>該当するページが見つかりませんでした。別のキーワードでお試しください。</p>');
  };
  fetch(out.getAttribute('data-index')).then(function (r) { return r.json(); }).then(function (idx) {
    render(idx, q);
    if (inp) inp.addEventListener('input', function () { render(idx, inp.value); });
  }).catch(function () { out.innerHTML = '<p>検索データを読み込めませんでした。</p>'; });
})();
