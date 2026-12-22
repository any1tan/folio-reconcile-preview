const fs=require('node:fs');
const path=require('node:path');
const get=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const scripts=['edi835.js','sample835.js','reconcile-core.js','samples.js','host-adapters.js'];
const inline=file=>'<script>\n'+get(file).replace(/<\/script/gi,'<\\/script')+'\n</script>';
const html=get('src/taskpane.template.html')
  .replace('<!-- CORE_SCRIPTS -->',()=>scripts.map(inline).join('\n'))
  .replace('/* PANE_APP */',()=>get('src/pane.js'));
fs.writeFileSync(path.join(__dirname,'taskpane.html'),html);

