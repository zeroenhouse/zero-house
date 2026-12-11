/**
 * パチスロ必勝教室：非公開台帳 → 公開用マスタ へのホワイトリスト転記（Google Apps Script）
 *
 * 目的：業務用の非公開台帳（店舗名・法人名などを含む）を直接サイトに読ませないため、
 *       公開してよい列だけを、別のスプレッドシート（公開用マスタ）にコピーする。
 * 設置：公開用マスタ側のスプレッドシートに「拡張機能 → Apps Script」で貼り付け、
 *       スクリプトプロパティに以下を設定し、installTrigger() を一度だけ手動実行する。
 *   SOURCE_SPREADSHEET_ID … 非公開台帳のID（読み取りのみ。台帳には一切書き込まない）
 *   SOURCE_SHEET_NAME     … 台帳のタブ名
 *   BLOCKLIST             … 公開禁止語（改行区切り。支援先法人名・店舗名など）
 * 公開：公開用マスタの「public_slot_payout」タブを「ファイル → 共有 → ウェブに公開（CSV）」し、
 *       そのURLを GitHub の Secret SHEET_CSV_SLOT_PAYOUT に登録する。
 */
var TARGET_SHEET = 'public_slot_payout';
// 台帳の列名 → 公開列名。ここにない列（店舗関連・備考など）は絶対にコピーされない。
var COLUMN_MAP = {
  'id': 'id', '機種名': 'name', 'メーカー': 'maker', '種別': 'category', 'タイプ': 'game_type', '型式名': 'model_no',
  '設定1': 's1', '設定2': 's2', '設定3': 's3', '設定4': 's4', '設定5': 's5', '設定6': 's6',
  '出典URL': 'source_url', '確認状況': 'verify_note', '確認レベル': 'confidence', '確認日': 'checked_date', '公開注記': 'public_note'
};
var PUBLIC_COLS = ['id', 'name', 'maker', 'category', 'game_type', 'model_no', 's1', 's2', 's3', 's4', 's5', 's6', 'source_url', 'verify_note', 'confidence', 'checked_date', 'public_note'];

function syncPublicMaster() {
  var props = PropertiesService.getScriptProperties();
  var src = SpreadsheetApp.openById(props.getProperty('SOURCE_SPREADSHEET_ID')).getSheetByName(props.getProperty('SOURCE_SHEET_NAME'));
  var values = src.getDataRange().getDisplayValues();
  var header = values.shift();
  var idx = {};
  header.forEach(function (h, i) { if (COLUMN_MAP[h.trim()]) idx[COLUMN_MAP[h.trim()]] = i; });
  var block = (props.getProperty('BLOCKLIST') || '').split(/\n/).map(function (s) { return s.trim(); }).filter(String);
  var out = [PUBLIC_COLS], blocked = 0;
  values.forEach(function (row) {
    var rec = PUBLIC_COLS.map(function (c) { return idx[c] === undefined ? '' : String(row[idx[c]]).trim(); });
    if (!rec[0] || !rec[1]) return;
    // 未確認値を0にしない
    for (var k = 6; k <= 11; k++) if (rec[k] === '0' || rec[k] === '0.0') rec[k] = '未確認';
    var joined = rec.join('\t');
    if (block.some(function (b) { return joined.indexOf(b) >= 0; })) { blocked++; return; }
    out.push(rec);
  });
  var ss = SpreadsheetApp.getActive();
  var dst = ss.getSheetByName(TARGET_SHEET) || ss.insertSheet(TARGET_SHEET);
  dst.clearContents();
  dst.getRange(1, 1, out.length, PUBLIC_COLS.length).setValues(out);
  console.log('synced rows=' + (out.length - 1) + ' blocked=' + blocked);
  if (blocked) MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[パチスロ必勝教室] 公開禁止語を含む行を除外しました', blocked + '行を公開用マスタから除外しました。台帳を確認してください。');
}

function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncPublicMaster') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncPublicMaster').timeBased().everyDays(1).atHour(5).create();
}
