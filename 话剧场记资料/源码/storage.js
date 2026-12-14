// One origin-local library per browser or installed desktop app. No Word file handles are retained.
let db=null, storageIssue=false, saving=0, blocked=false, saveQueue=Promise.resolve();
const storageKey='changjiben.last.v1';
function storePosition(){
  try{
    const state=JSON.stringify({id:book.id,si,li,mode});
    localStorage.setItem(storageKey,state);
    localStorage.setItem(storageKey+'.'+book.id,state);
  }catch{}
}
function lastPosition(id){
  try{return JSON.parse(localStorage.getItem(id?storageKey+'.'+id:storageKey));}catch{return null;}
}
function connectLibrary(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('changjiben-v1',1);
    request.onupgradeneeded=()=>{
      const d=request.result;
      d.createObjectStore('books');
      d.createObjectStore('heads');
    };
    request.onsuccess=()=>{
      db=request.result;
      db.onversionchange=()=>{db.close();db=null;};
      resolve();
    };
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('本机项目库已被占用。'));
  });
}
function readStore(name,key){
  return new Promise((resolve,reject)=>{
    if(!db)return reject(Error('无法访问本机项目库。请从场记文件打开。'));
    const obj=db.transaction(name,'readonly').objectStore(name);
    const req=key?obj.get(key):obj.getAll();
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
function writeStore(doc,pos,previous) {
  return new Promise((resolve,reject)=>{
    if(!db)return reject(Error('无法访问本机项目库'));
    const tx=db.transaction(['heads','books'],'readwrite');
    const heads=tx.objectStore('heads'), head=heads.get(doc.id);
    let conflict=false;
    head.onsuccess=()=>{
      if(head.result && head.result.revision!==previous || !head.result&&previous) {
        conflict=true;tx.abort();return;
      }
      heads.put({id:doc.id,title:doc.title,revision:doc.revision,modified:Date.now(),source:doc.source,
        origin:doc.demo?'内置示例':doc.copy?'场记副本':'',scenes:doc.scenes.length,si:pos.si,li:pos.li},doc.id);
      tx.objectStore('books').put(doc,doc.id);
    };
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(Error(conflict?'conflict':'failed'));
  });
}
function saveStatus(){
  const btn=$('save');
  btn.classList.toggle('warning',storageIssue);
  btn.innerHTML=storageIssue?icons.TriangleAlert+' 未保存，请导出':saving?icons.RefreshCw+' 正在保存':icons.CircleCheck+' 已存本机';
}
function saveBook(){
  storePosition();
  if(blocked) return;
  const previous=book.revision;
  book.revision=uid('v');
  const pos={si,li}, doc=structuredClone(book);
  saving++;
  saveStatus();
  saveQueue=saveQueue.then(()=>writeStore(doc,pos,previous)).then(()=>{
    if(book.id===doc.id)storageIssue=false;
  }).catch(err=>{
    if(book.id===doc.id){
      storageIssue=true;
      if(err.message==='conflict')blocked=true;
      notify(blocked?'另一窗口已更改这个项目。请导出当前副本，避免覆盖。':'本机保存失败。请立即导出场记文件备份。',null,10000);
    }
  }).finally(()=>{saving--;saveStatus();});
}
async function maySwitch(){
  await saveQueue;
  return !storageIssue || !book || confirm('当前项目未能自动保存。如果还没有导出，建议取消并先导出场记。仍要切换吗？');
}
async function forgetBook(id){
  if(id===book.id || !db)return;
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(['heads','books'],'readwrite');
    for(const name of ['heads','books'])tx.objectStore(name).delete(id);
    tx.onabort=()=>reject(Error('删除未完成。'));
    tx.oncomplete=()=>resolve();
  });
  try{localStorage.removeItem(storageKey+'.'+id);}catch{}
}
function saveFile(text,filename,type='application/json'){
  const href=URL.createObjectURL(text instanceof Blob?text:new Blob([text],{type}));
  const link=document.createElement('a');
  link.href=href;link.download=filename.replace(/[\\/:*?"<>|\x00-\x1F]/g,'_');
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(href),60000);
}
function exportBook(){
  const data=structuredClone(book);
  delete data.revision;
  data.location={si,li};
  const stamp=new Date().toLocaleDateString('sv-SE');
  saveFile(JSON.stringify(data,null,2),book.title.slice(0,72)+'-'+stamp+'.场记.json');
}
async function openFile(file) {
  if(!file)return;
  if(!/\.json$/i.test(file.name))throw Error('请选择导出的 .场记.json 文件。导入剧本请使用右上角的“导入剧本”。');
  if(file.size>scriptFileLimit)throw Error('场记存档过大，无法打开。');
  let b;
  try{b=JSON.parse((await file.text()).replace(/^\uFEFF/,''));}catch{throw Error('文件内容不完整，无法读取场记。');}
  validateBook(b);
  const loc=b.location||{};
  delete b.revision;delete b.location;
  b.id=uid('b');
  b.copy=true;delete b.demo;
  if(!await maySwitch())return;
  activate(b,loc.si,loc.li,true);
  notify('已打开场记副本，原项目仍然保留。');
}
async function importScript(file) {
  if(!file)return;
  const raw=await readScriptFile(file);
  await importText(raw,file.name);
}
async function importText(raw,name){
  const b=validateBook(parseScript(raw,name));
  if(!await maySwitch())return;
  closeDialog();
  activate(b,0,0,true);
  const actors=b.roster.filter(isActor).length;
  const count=b.roster.filter(needsCheck).length;
  notify('已导入 '+b.scenes.length+' 场、'+actors+' 个角色、'+b.roster.filter(e=>categoryOf(e)==='prop').length+' 件道具、'+b.roster.filter(isSet).length+' 件布景'+(count?'，其中 '+count+' 项待核对':''),bridge?['AI 整理台本',safe(openAI)]:['核对名单',showRoster],12000);
}
