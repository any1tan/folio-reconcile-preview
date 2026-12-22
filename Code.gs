/** @OnlyCurrentDoc */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Folio').addItem('Reconcile statement','showFolio').addToUi();
}
function showFolio() {
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('taskpane').setTitle('Folio · Reconcile'));
}
function safeTable_(rows, width) {
  if (!Array.isArray(rows) || !rows.length || rows.length>100000) throw Error('Invalid row count.');
  return rows.map(function(row) {
    if (!Array.isArray(row) || row.length!==width) throw Error('Invalid row width.');
    return row.map(function(value) {
      if (typeof value==='number' && Number.isSafeInteger(value))
        return Math.abs(value)>999999999999999 ? String(value) : value;
      if (typeof value!=='string'||value.length>49000) throw Error('Invalid cell.');
      return /^[\s\uFEFF]*[=@+\-']/.test(value) ? "'"+value : value;
    });
  });
}
function writeReview(data) {
  if (!data || !/^[a-f0-9]{12}$/.test(data.id)) throw Error('Invalid review identifier.');
  const tables=[safeTable_(data.summary,7),safeTable_(data.entries,6)];
  const names=['Summary '+data.id,'Entries '+data.id];
  const lock=LockService.getDocumentLock();
  lock.waitLock(10000);
  const created=[];
  try {
    const book=SpreadsheetApp.getActiveSpreadsheet();
    if (names.some(name=>book.getSheetByName(name))) throw Error('Sheet names are already in use for this review. See the workbook.');
    try {
      tables.forEach((values,i)=>{
        const sheet=book.insertSheet(names[i]);
        created.push(sheet);
        if (sheet.getMaxRows()<values.length)
          sheet.insertRowsAfter(sheet.getMaxRows(),values.length-sheet.getMaxRows());
        const range=sheet.getRange(1,1,values.length,values[0].length);
        range.setNumberFormats(values.map(row=>row.map(v=>typeof v==='string'?'@':'0')));
        range.setValues(values);
        sheet.getRange(1,1,1,values[0].length).setFontWeight('bold');
        sheet.setFrozenRows(1);
      });
      SpreadsheetApp.flush();
    } catch(e) {
      created.reverse().forEach(sheet=>book.deleteSheet(sheet));
      throw e;
    }
    return names;
  } finally { lock.releaseLock() }
}

