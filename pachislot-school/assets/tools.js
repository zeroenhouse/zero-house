/* 計算ツール */
(function () {
  'use strict';
  var f1 = function (n, d) { return Number(n).toLocaleString('ja-JP', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }); };
  var sg = function (n, d) { return (n > 0 ? '+' : '') + f1(n, d); };
  var row = function (k, v) { return '<tr><th>' + k + '</th><td class="r">' + v + '</td></tr>'; };
  var table = function (rows) { return '<div class="tbl-wrap"><table class="tbl tbl-kv">' + rows.join('') + '</table></div>'; };
  var calc = {
    payout: function (v) {
      var inCoin = v.games * v.coin, diff = inCoin * (v.payout / 100 - 1);
      return table([row('総投入枚数', f1(inCoin) + '枚'), row('理論差枚', sg(Math.round(diff)) + '枚'), row('理論金額', sg(Math.round(diff * v.yen)) + '円')]);
    },
    probability: function (v) {
      var p = 1 / v.denom, n = v.trials, m = n * p, sd = Math.sqrt(n * p * (1 - p)), lo = Math.max(0, m - 1.96 * sd), hi = m + 1.96 * sd;
      var zero = Math.pow(1 - p, n);
      var r = [row('期待値（平均当選回数）', f1(m, 1) + '回'), row('標準偏差', f1(sd, 2) + '回'), row('95%の範囲（目安）', f1(lo, 1) + '〜' + f1(hi, 1) + '回'),
        row('見かけの確率の範囲', (lo > 0 ? '1/' + f1(n / lo, 1) : '—') + '〜1/' + f1(n / hi, 1)), row(f1(n) + '回で一度も当たらない確率', f1(zero * 100, 2) + '%')];
      [1, 2, 3].forEach(function (k) { r.push(row('分母の' + k + '倍（' + f1(v.denom * k) + '回）連続で当たらない確率', f1(Math.pow(1 - p, Math.round(v.denom * k)) * 100, 1) + '%')); });
      return table(r) + '<p class="note">正規分布で近似した目安です。試行回数が少ない、または当選回数の期待値が小さい場合は近似の誤差が大きくなります。</p>';
    },
    border: function (v) {
      var b = 1000 * v.denom / (v.out * v.exch), per = v.out * v.exch / v.denom;
      return table([row('ボーダー（1,000円あたり）', f1(b, 1) + '回'), row('1回転あたりの理論獲得額', f1(per, 2) + '円'), row('1,000円あたりの貸玉の交換換算額', f1(v.lend * v.exch) + '円')]);
    },
    payback: function (v) {
      var simple = v.gross > 0 ? v.price / v.gross : Infinity, cum = 0, day = 0, d = v.decay / 100;
      while (cum < v.price && day < 3650) { cum += v.gross * Math.pow(1 - d, Math.floor(day / 30)); day++; }
      var cap = d > 0 ? v.gross * 30 / d : Infinity;
      return table([row('投資総額', f1(v.price * v.units) + '円'), row('単純回収日数（低下なし）', isFinite(simple) ? f1(Math.ceil(simple)) + '日' : '—'),
        row('低下ありの回収日数', cum >= v.price ? f1(day) + '日' : '回収できない（10年以内）'), row('1台あたり累計台粗利の上限（理論）', isFinite(cap) ? f1(Math.round(cap)) + '円' : '上限なし')]);
    }
  };
  document.querySelectorAll('form.tool[data-tool]').forEach(function (form) {
    var fn = calc[form.getAttribute('data-tool')], out = form.parentNode.querySelector('.tool-out');
    if (!fn || !out) return;
    var run = function () {
      var v = {}, ok = true;
      Array.prototype.forEach.call(form.querySelectorAll('input[name]'), function (i) { var n = parseFloat(i.value); if (isNaN(n)) ok = false; v[i.name] = n; });
      if (!ok || (v.denom !== undefined && v.denom <= 1)) { out.innerHTML = '<p class="note">数値を正しく入力してください。</p>'; return; }
      out.innerHTML = fn(v);
    };
    form.addEventListener('input', run);
    var b = form.querySelector('.calc'); if (b) b.addEventListener('click', run);
    run();
  });
})();
