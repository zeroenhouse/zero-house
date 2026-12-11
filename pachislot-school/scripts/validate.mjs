// 公開データ（data/masters）の整合性検査
import path from 'node:path';
import { readCsv } from './lib/util.mjs';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const errs = [], warns = [];
const rows = readCsv(path.join(ROOT, 'data/masters/slot_payout.csv'));
const REQ = ['id', 'name', 'maker', 'category', 'source_url', 'confidence', 'checked_date'];
const ids = new Set(), names = new Set();
const today = new Date().toISOString().slice(0, 10);
for (const r of rows) {
  const at = `${r.id || '?'} ${r.name || ''}`;
  for (const k of REQ) if (!r[k] && !(r.confidence === 'C' && ['source_url', 'checked_date'].includes(k))) (k === 'checked_date' ? warns : errs).push(`${at}: ${k} が空`);
  if (r.release_date && !/^\d{4}-\d{2}-\d{2}$/.test(r.release_date)) errs.push(`${at}: release_date不正`);
  if (/1geki\.jp/.test(r.source_url)) errs.push(`${at}: 一撃は照合元に使わない`);
  if (!/^s\d{4}$/.test(r.id)) errs.push(`${at}: idの形式`);
  if (ids.has(r.id)) errs.push(`${at}: id重複`); ids.add(r.id);
  if (names.has(r.name)) errs.push(`${at}: 機種名重複`); names.add(r.name);
  if (!['A', 'B', 'C'].includes(r.confidence)) errs.push(`${at}: confidenceはA/B/C`);
  if (r.source_url && !/^https:\/\//.test(r.source_url)) errs.push(`${at}: 出典URLがhttpsでない`);
  if (r.checked_date && (!/^\d{4}-\d{2}-\d{2}$/.test(r.checked_date) || r.checked_date > today)) errs.push(`${at}: checked_date不正`);
  const vals = [];
  for (let i = 1; i <= 6; i++) {
    const v = (r['s' + i] || '').trim();
    if (v === '' || v === '非搭載' || v === '未確認' || v === '非公表') continue;
    const n = Number(v);
    if (!isFinite(n)) { errs.push(`${at}: s${i}="${v}" は数値・非搭載・未確認・非公表のいずれか`); continue; }
    if (n === 0) errs.push(`${at}: s${i}=0（未確認値を0で埋めない）`);
    if (n < 90 || n > 125) errs.push(`${at}: s${i}=${n} が想定範囲外（90〜125%）`);
    vals.push([i, n]);
  }
  for (let j = 1; j < vals.length; j++) if (vals[j][1] < vals[j - 1][1]) warns.push(`${at}: 設定${vals[j][0]}が設定${vals[j - 1][0]}より低い（要確認）`);
  if (r.confidence !== 'C' && vals.length === 0) errs.push(`${at}: A/Bなのに数値がない`);
}
const srcs = readCsv(path.join(ROOT, 'data/masters/slot_payout_sources.csv'));
for (const s of srcs) { if (!ids.has(s.machine_id)) errs.push(`sources: 未知のID ${s.machine_id}`); if (/1geki\.jp/.test(s.url)) errs.push(`sources: ${s.machine_id} 一撃は使わない`); }
for (const r of rows) if (r.confidence === 'B' && new Set(srcs.filter(s => s.machine_id === r.id && s.kind === '全設定の機械割').map(s => s.source)).size < 2) errs.push(`${r.id}: B判定なのに全設定の照合資料が2つ未満`);
const prefs = readCsv(path.join(ROOT, 'data/masters/store_counts_by_pref.csv'));
if (prefs.length !== 47) errs.push(`store_counts_by_pref: ${prefs.length}行（47行であるべき）`);
for (const p of prefs) for (const k of ['portal_a_listed', 'portal_b_listed']) if (!/^\d+$/.test(p[k])) errs.push(`${p.pref}: ${k} が整数でない`);
warns.forEach(w => console.warn('WARN ' + w));
errs.forEach(e => console.error('ERROR ' + e));
console.log(`validate: ${rows.length} machines, ${prefs.length} prefs, ${errs.length} errors, ${warns.length} warnings`);
process.exit(errs.length ? 1 : 0);
