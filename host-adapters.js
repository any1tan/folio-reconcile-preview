(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FolioHost = api;
})(globalThis, function () {
  'use strict';
  function workbook(report, id) {
    if (!/^[a-f0-9]{12}$/.test(id)) throw Error('Invalid review identifier.');
    return {id, summary:report.summary, entries:report.rows};
  }
  function matrix(data, width = data?.[0]?.length) {
    if (!Array.isArray(data) || !data.length || data.length > 100000 || !width ||
        data.some(row=>!Array.isArray(row) || row.length!==width)) throw Error('Invalid worksheet dimensions.');
    return data.map(row=>row.map(value=>{
      if (typeof value === 'number') {
        if (!Number.isSafeInteger(value)) throw Error('A cell exceeds the integer range.');
        return Math.abs(value) > 999999999999999 ? String(value) : value;
      }
      if (typeof value !== 'string' || value.length > 32766) throw Error('Unsupported cell value.');
      return /^[\s\uFEFF]*[=@+\-']/.test(value) ? "'"+value : value;
    }));
  }
  async function excel(host, payload) {
    if (!payload || !/^[a-f0-9]{12}$/.test(payload.id)) throw Error('Invalid review identifier.');
    const tables=[matrix(payload.summary,7),matrix(payload.entries,6)];
    return host.run(async context=>{
      const sheets=context.workbook.worksheets;
      const names=['Summary '+payload.id,'Entries '+payload.id];
      const matches=names.map(name=>sheets.getItemOrNullObject(name));
      matches.forEach(s=>s.load('isNullObject'));
      await context.sync();
      if (matches.some(s=>!s.isNullObject)) throw Error('Sheet names are already in use for this review. See the workbook.');
      const created=[];
      try {
        // Obtain host-assigned IDs before using any user-visible names.
        for (const name of names) {
          const sheet=sheets.add();
          sheet.load('id');
          await context.sync();
          created.push(sheet.id);
          sheet.name=name;
        }
        for (let i=0;i<created.length;i++) {
          const sheet=sheets.getItem(created[i]), values=tables[i];
          const range=sheet.getRangeByIndexes(0,0,values.length,values[0].length);
          range.numberFormat=values.map(row=>row.map(v=>typeof v==='string'?'@':'0'));
          range.values=values;
          sheet.getRangeByIndexes(0,0,1,values[0].length).format.font.bold=true;
        }
        await context.sync();
      } catch(error) {
        try {
          created.forEach(id=>sheets.getItem(id).delete());
          await context.sync();
        } catch { throw Error('Write interrupted. Check the workbook for partially created sheets before retrying.') }
        throw error;
      }
      return names;
    });
  }
  function google(runner,payload) {
    return new Promise((resolve,reject)=>
      runner.withSuccessHandler(resolve).withFailureHandler(reject).writeReview(payload));
  }
  return {workbook,excel,google,matrix};
});

