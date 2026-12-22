(() => {
  const $=id=>document.getElementById(id);
  const keys=['entries','controls','exceptions'];
  const sample=window.ReconcileSamples;
  const googleHost=!!window.google?.script?.run;
  const officeHost=!!$('office-runtime');
  let officeReady=false, busy=false, exported=false, report=null, tab='entries', limit=7, reviewId='';
  const number=new Intl.NumberFormat('en-US');
  function decimal(cents) {
    const digits=String(Math.abs(cents)).padStart(3,'0');
    return (cents<0?'−':'')+digits.slice(0,-2).replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+digits.slice(-2);
  }
  const cell=(parent,tag,cls,text)=>{
    const el=document.createElement(tag); if(cls)el.className=cls; el.textContent=text??''; parent.append(el); return el;
  };
  function setOrigin(value) { $('origin').textContent=value }
  function inputSize() { $('bytes').textContent=number.format(new TextEncoder().encode($('input').value).length)+' bytes' }
  function reset() {
    report=null; exported=false; $('message').textContent=''; inputSize(); render();
  }
  function run() {
    report=window.ReconcileCore.reconcile($('input').value,$('format').value);
    reviewId=Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('');
    tab=report.balanced?'entries':'exceptions'; limit=7; exported=false;
    $('message').textContent=''; render();
  }
  function loadSample() {
    $('input').value=sample[$('format').value==='auto'?'BAI2':$('format').value];
    setOrigin('Sample file'); inputSize(); run();
  }
  function enableExport() {
    const any=report && (report.rows.length>1 || report.summary.length>1);
    $('export').disabled=!any || busy || exported || (officeHost && !officeReady);
  }
  function render() {
    const b=$('state');
    b.className='state '+(!report?'pending':report.balanced?'':'review');
    b.textContent=!report?'Awaiting review':report.balanced?'Controls passed':'Review required';
    $('detected').textContent=report?.format==='UNKNOWN'?'':report?.format||'';
    $('catalog').hidden=!(report?.format==='835' || $('format').value==='835');
    const counts=report?[report.rows.length-1,report.summary.length-1,report.issues.length]:[0,0,0];
    keys.forEach((k,i)=>{ $(k).querySelector('span').textContent=counts[i];$(k).setAttribute('aria-pressed',String(k===tab)) });
    $('export').textContent=exported?(officeHost||googleHost?'Written to workbook':'Downloaded'):officeHost||googleHost?'Write two sheets':'Download audit';
    $('export-help').textContent=officeHost||googleHost?'Creates two new worksheet tabs.':'JSON · Summary and entries';
    enableExport();
    const panel=$('results'); panel.replaceChildren();
    if (!report) { cell(panel,'p','empty','Review the current input to see its entries and controls.');return }
    if (tab==='exceptions') {
      if (!report.issues.length) cell(panel,'p','empty','No exceptions in this review.');
      for (const it of report.issues.slice(0,limit)) {
        const row=cell(panel,'div','issue');cell(row,'strong','',it.message);
        cell(row,'span','sub',it.scope+(it.deltaCents===undefined?'':' · Difference '+decimal(it.deltaCents)));
      }
    } else {
      const entries=tab==='entries';
      const labels=cell(panel,'div','entry tlabels');
      cell(labels,'span','',entries?'Entry / Reference':'Control / Scope');cell(labels,'span','num',entries?'Amount':'Observed');cell(labels,'span','num','Audit');
      const data=entries?report.rows:report.summary;
      if(data.length<2)cell(panel,'p','empty','No entries were parsed.');
      for (const row of data.slice(1,limit+1)) {
        const el=cell(panel,'div','entry'), ident=cell(el,'div','cell');
        cell(ident,'strong','',entries?row[3]||row[1]:row[1]);
        cell(ident,'span','sub',entries?row[2]||row[0]:row[0]);
        const value=entries?row[4]:row[3];
        const amount=cell(el,'div','num',typeof value==='number'?(entries||row[5]==='cents'?decimal(value):number.format(value)):'—');
        const status=entries?row[5]:row[6];
        if(!entries && status==='Review' && row[2]!=='')
          cell(amount,'span','sub','Expected '+(row[5]==='cents'?decimal(row[2]):number.format(row[2])));
        cell(el,'span','flag'+(status==='Pass'?'':' problem'),status);
      }
    }
    if(counts[keys.indexOf(tab)]>limit) {
      const btn=cell(panel,'button','more','Show more');btn.onclick=()=>{limit+=25;render()};
    }
  }
  function download(payload) {
    const file=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(file),anchor=document.createElement('a');
    anchor.download='folio-'+payload.id+'.json';anchor.href=url;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('export').onclick=async()=>{
    if(!report||busy||exported) return;
    const payload=FolioHost.workbook(report,reviewId), id=reviewId;
    busy=true;enableExport();
    try {
      const names=googleHost?await FolioHost.google(google.script.run,payload):officeHost?await FolioHost.excel(Excel,payload):download(payload);
      if(id===reviewId && report){exported=true;$('message').textContent=names?'Created '+names.join(' and ')+'.':'Audit saved as JSON.'}
    } catch(e){$('message').textContent='Export failed. '+(e.message||String(e))}
    finally {busy=false;render()}
  };
  $('input').oninput=()=>{setOrigin('Pasted text');reset()};
  $('format').onchange=reset;
  $('sample').onclick=loadSample;
  $('run').onclick=run;
  $('clear').onclick=()=>{$('input').value='';setOrigin('');reset();$('input').focus()};
  keys.forEach(k=>$(k).onclick=()=>{tab=k;limit=7;render()});
  $('catalog-file').onchange=async event=>{
    const file=event.target.files[0];if(!file)return;
    try{
      if(file.size>2000000)throw Error('Choose a catalog smaller than 2 MB.');
      Reconcile835.setCodeCatalog(JSON.parse(await file.text()));
      $('catalog-status').textContent='Session catalog loaded.';run();
    }catch(e){$('catalog-status').textContent='Catalog rejected. '+e.message}
    event.target.value='';
  };
  $('catalog-reset').onclick=()=>{Reconcile835.setCodeCatalog(null);$('catalog-status').textContent='Built-in codes in use.';run()};
  if(googleHost) $('edition').textContent='Google Sheets';
  if(officeHost) {
    $('edition').textContent='Excel · Connecting';
    const initialize=()=>{window.Office?.onReady(info=>{
      if(info.host===Office.HostType.Excel){officeReady=true;$('edition').textContent='Excel workbook';enableExport()}
    })};
    if(window.Office)initialize();else $('office-runtime').addEventListener('load',initialize);
    $('office-runtime').addEventListener('error',()=>{$('edition').textContent='Excel runtime unavailable'});
  }
  loadSample();
})();

