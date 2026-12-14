'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8').trim();
const icons=JSON.parse(read('lib/icons.json'));
const layout=read('layout.html').replace('%floor%',read('floor.svg')).replace('%logo%',read('brand.svg'))
 .replace(/\{\{(\w+)\}\}/g,(_,name)=>{
   if(!icons[name])throw Error('未找到图标 '+name);
   return icons[name];
 });
const files=['model','word','parser','example','storage','ui','stage','operations','scenery','actions','preview','review','diagram','dialogs','ai','passes','app'];
const code="(function(){\n'use strict';\nconst icons="+JSON.stringify(icons)+";\n"+files.map(file=>'// '+file+'.js\n'+read(file+'.js')).join('\n\n')+'\n})();';
new vm.Script(code);
const html=[
'<!doctype html>','<html lang="zh-CN"><head><meta charset="utf-8">',
'<meta name="viewport" content="width=device-width,initial-scale=1">',
`<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'; connect-src 'none'">`,
'<title>场记本 · 话剧排练</title>',
'<style>',read('app.css'),'</style></head><body>',layout,
'<!--',read('lib/NOTICE.txt'),'-->',
'<script>',read('lib/jszip.min.js'),'</script>',
'<script>',code.replace(/<\/script/gi,'<\\/script'),'</script></body></html>'
].join('\n');
const output=path.resolve(__dirname,'../场记本.html');
if(process.argv.includes('--check')){
 if(fs.readFileSync(output,'utf8')!==html)throw Error('离线入口与源码不一致');
}else fs.writeFileSync(output,html);
console.log(output, Buffer.byteLength(html));
