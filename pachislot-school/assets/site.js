/* 共通：表の並べ替え・機種フィルター・比較への遷移 */
(function () {
  'use strict';
  // 表の並べ替え
  document.querySelectorAll('table.sortable').forEach(function (tbl) {
    var ths = tbl.querySelectorAll('thead th');
    ths.forEach(function (th, idx) {
      var type = th.getAttribute('data-sort');
      if (!type) return;
      th.tabIndex = 0;
      var go = function () {
        var asc = th.getAttribute('aria-sort') !== 'ascending';
        if (type === 'num' && !th.hasAttribute('aria-sort')) asc = false; // 数値は最初に降順
        ths.forEach(function (o) { o.removeAttribute('aria-sort'); });
        th.setAttribute('aria-sort', asc ? 'ascending' : 'descending');
        var tb = tbl.tBodies[0];
        var rows = Array.prototype.slice.call(tb.rows).filter(function (r) { return !r.classList.contains('total'); });
        var totals = Array.prototype.slice.call(tb.rows).filter(function (r) { return r.classList.contains('total'); });
        var key = function (r) {
          var c = r.cells[idx]; if (!c) return null;
          var v = c.hasAttribute('data-v') ? c.getAttribute('data-v') : c.textContent.trim();
          if (type === 'num') { var n = parseFloat(String(v).replace(/[^0-9.\-]/g, '')); return isNaN(n) ? null : n; }
          return v;
        };
        rows.sort(function (a, b) {
          var x = key(a), y = key(b);
          if (x === null || x === '') return 1; if (y === null || y === '') return -1; // 未確認・非搭載は常に末尾
          var r = type === 'num' ? x - y : String(x).localeCompare(String(y), 'ja');
          return asc ? r : -r;
        });
        rows.concat(totals).forEach(function (r) { tb.appendChild(r); });
      };
      th.addEventListener('click', go);
      th.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    });
  });

  // 機種フィルター
  var form = document.getElementById('mfilter');
  if (form) {
    var rows = Array.prototype.slice.call(document.querySelectorAll('tr[data-name]'));
    var count = document.getElementById('mcount');
    var q = form.elements.q, mk = form.elements.maker, ct = form.elements.cat;
    var params = new URLSearchParams(location.search);
    if (params.get('q')) q.value = params.get('q');
    if (params.get('maker')) mk.value = params.get('maker');
    if (params.get('cat')) ct.value = params.get('cat');
    var norm = function (s) { return (s || '').toLowerCase().replace(/[ァ-ン]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0x60); }).replace(/[\s・：:　]/g, ''); };
    var apply = function () {
      var qq = norm(q.value), n = 0;
      rows.forEach(function (r) {
        var ok = (!qq || norm(r.getAttribute('data-name') + r.getAttribute('data-maker')).indexOf(qq) >= 0) &&
          (!mk.value || r.getAttribute('data-maker') === mk.value) && (!ct.value || r.getAttribute('data-cat') === ct.value);
        r.hidden = !ok; if (ok) n++;
      });
      if (count) count.textContent = n + '機種';
    };
    form.addEventListener('input', apply); form.addEventListener('change', apply);
    form.addEventListener('submit', function (e) { e.preventDefault(); apply(); });
    apply();
    var go = document.getElementById('cmpgo');
    if (go) go.addEventListener('click', function () {
      var ids = Array.prototype.map.call(document.querySelectorAll('input.cmp:checked'), function (c) { return c.value; });
      if (ids.length < 2) { alert('比較する機種を2つ以上選んでください（最大10機種）。'); return; }
      location.href = new URL('../compare/?ids=' + ids.slice(0, 10).join(','), form.action).href;
    });
  }
})();
