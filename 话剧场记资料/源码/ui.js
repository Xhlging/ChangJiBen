const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const pad=n=>String(n).padStart(2,'0');
let book=null,si=0,li=0,mode='draw',selected='',expanded=false,filter='',previewTimer=0;
let members=new Map(),undoStack=[],redoStack=[],toastTimer=0,restoreFocus=null;
const scene=()=>book.scenes[si], line=()=>scene().lines[li];
const member=id=>members.get(id);
const namesOf=l=>l.who.map(i=>member(i)?.name).join('、');
const lineText=l=>[namesOf(l),l.text].filter(Boolean).join('　');
const filterName={any:'全部记录',move:'走位',note:'场记',flag:'待复排'};
const filterMatch=(l,k=filter)=>!k || (k==='any'?hasRecord(l):k==='move'?!!routeCount(l):k==='note'?!!l.note:!!l.flag);
const displayIndex=(value,n)=>Number.isInteger(value)?clamp(value,0,n-1):0;

function notify(message,action,timeout=3800){
  clearTimeout(toastTimer);
  const n=$('notice');
  n.hidden=false;
  n.replaceChildren(el('span','',message));
  if(action){
    const b=el('button','',action[0]);b.onclick=()=>{n.hidden=true;action[1]();};n.append(b);
  }
  const x=el('button','mini');x.innerHTML=icons.X;x.title='关闭';x.onclick=()=>n.hidden=true;n.append(x);
  toastTimer=setTimeout(()=>n.hidden=true,timeout);
}
function report(error){
  if(error?.name==='AbortError')return;
  const message=error?.message||'操作未完成，请重试。';
  if($('modal').open && $('formError')){
    $('formError').textContent=message;
    $('formError').hidden=false;
  }else notify(message,null,6500);
}
function safe(fn){
  return (...args)=>{try{return Promise.resolve(fn(...args)).catch(report);}catch(err){report(err);}};
}
function activate(b,s=0,l=0,isNew=false) {
  stopReplay();cancelDrag();
  $('notice').hidden=true;
  resetSelection();clip=null;
  book=b;si=displayIndex(s,b.scenes.length);li=displayIndex(l,scene().lines.length);
  storageIssue=false;blocked=false;
  filter='';selected='';toolsOpen=false;undoStack=[];redoStack=[];
  recordingSets=false;
  const savedMode=lastPosition(book.id)?.mode;
  mode=['draw','build','setup'].includes(savedMode)?savedMode:stepsOf(line()).length?'draw':'setup';
  if(b.demo)selected=Object.keys(line().moves).find(id=>line().moves[id].path?.length)||'';
  if(expanded)toggleExpand(false);
  renderAll(true);
  if(isNew)saveBook();else {storePosition();saveStatus();}
}
function snapshot(scope) {
  return {scope,si,li,selected,mode,data:structuredClone(scope==='book'?book:line())};
}
function commit(change,scope='line',scroll=false){
  stopReplay();
  const before=snapshot(scope);
  change();
  undoStack.push(before);
  if(undoStack.length>75)undoStack.shift();
  if(scope==='book' && undoStack.filter(a=>a.scope==='book').length>10) {
    undoStack.splice(0,undoStack.findIndex(a=>a.scope==='book')+1);
  }
  redoStack=[];
  if(scope==='book'){filter='';renderAll(scroll);}
  else renderCurrent(true);
  saveBook();
}
function historyStep(forward=false){
  stopReplay();cancelDrag();
  const from=forward?redoStack:undoStack,to=forward?undoStack:redoStack,record=from.pop();
  if(!record)return;
  const {scope,data}=record;
  if(scope==='line'){si=record.si;li=record.li;}
  to.push(snapshot(scope));
  resetSelection();
  si=record.si;li=record.li;selected=record.selected;mode=record.mode;
  if(scope==='book'){
    const rev=book.revision;
    book=data;book.revision=rev;
  }else scene().lines[li]=data;
  filter='';
  renderAll(true);
  saveBook();
}
function goTo(s,l,clear=false){
  stopReplay();cancelDrag();
  toolsOpen=false;
  resetSelection();
  const changedScene=si!==s;
  const old=li;
  si=displayIndex(s,book.scenes.length);li=displayIndex(l,scene().lines.length);
  if(selected && !formation(scene(),li).has(selected))selected='';
  recordingSets=false;
  if(changedScene || clear){
    filter='';
    if(changedScene){mode=stepsOf(line()).length?'draw':'setup';selected='';}
    renderAll(true);
  }else{
    $('row'+old)?.removeAttribute('data-active');
    $('row'+old)?.removeAttribute('aria-current');
    const now=$('row'+li);
    now?.setAttribute('data-active','');now?.setAttribute('aria-current','true');
    renderCurrent();revealLine(false);
  }
  storePosition();
  if(followCue&&!changedScene&&li===old+1&&stepsOf(line()).length)playLine();
}
function adjacent(direction) {
  let s=si,i=li+direction;
  for(;s>=0&&s<book.scenes.length;s+=direction){
    const lines=book.scenes[s].lines;
    if(s!==si)i=direction<0?lines.length-1:0;
    for(;i>=0&&i<lines.length;i+=direction)if(filterMatch(lines[i]))return [s,i];
    if(filter)break;
  }
  return null;
}
function go(direction){
  const next=adjacent(direction);if(next)goTo(...next);
}
function revealLine(center){
  if(expanded)return;
  const node=$('row'+li),panel=$('lines');
  if(!node)return;
  const a=node.getBoundingClientRect(),b=panel.getBoundingClientRect();
  if(center || a.top<b.top+4 || a.bottom>b.bottom-12)panel.scrollTop+=a.top-b.top-Math.max(6,(b.height-a.height)*.39);
}
function scriptRow(l,i){
  const who=namesOf(l),text=esc(l.text||'（空白段落）');
  const hue=l.who.length?palette[member(l.who[0]).color][1]:'var(--green)';
  const marks=(routeCount(l)?icons.Route:stepsOf(l).length?'◆':'')+(l.note?icons.NotebookPen:'')+(l.flag?'<i class="urgent">'+icons.Flag+'</i>':'');
  return '<button class="entry" id="row'+i+'" data-row="'+i+'"'+(li===i?' data-active aria-current="true"':'')+' title="双击编辑本句">'+
    '<span class="lno">'+pad(i+1)+'</span>'+
    (who?'<span class="who" style="color:'+hue+'">'+esc(who)+'</span>':'')+
    '<span class="'+(l.kind==='line'?'dialogue':'dir')+'">'+text+'</span>'+
    '<span class="mark">'+marks+'</span></button>';
}
function renderLines(){
  $('lines').innerHTML=scene().lines.map((l,i)=>filterMatch(l)||li===i?scriptRow(l,i):'').join('');
  $('filterstrip').hidden=!filter;
  $('filterstrip').innerHTML=filter?'仅显示本场的'+filterName[filter]+'<button id="clearFilter">显示全部 '+icons.X+'</button>':'';
  $('filter').classList.toggle('on',!!filter);
  if(filter)$('clearFilter').onclick=()=>{filter='';renderLines();renderCurrent();revealLine(true);};
}
function renderAll(scroll=false) {
  members=new Map(book.roster.map(e=>[e.id,e]));
  if(!members.has(selected))selected='';
  document.title=book.title+' · 场记本';
  $('bookTitle').textContent=book.title;
  $('sample').hidden=!book.demo;
  $('heading').textContent=scene().title;
  $('scenes').title=scene().title+' · 切换幕场';
  const scrollTop=$('lines').scrollTop;
  renderLines();
  renderCurrent();
  if(scroll)revealLine(true);else $('lines').scrollTop=scrollTop;
}
function renderCurrent(changed=false) {
  const l=line();
  renderSteps();
  if(changed){
    if(filter)renderLines();
    else if($('row'+li))$('row'+li).outerHTML=scriptRow(l,li);
  }
  $('count').textContent='第 '+(li+1)+' / '+scene().lines.length+' 句';
  $('prev').disabled=$('focusPrev').disabled=!adjacent(-1);
  $('next').disabled=$('focusNext').disabled=!adjacent(1);
  $('focusText').textContent=scene().title+'　'+pad(li+1)+'　'+lineText(l);
  $('undo').disabled=!undoStack.length;
  $('redo').disabled=!redoStack.length;
  $('flag').classList.toggle('urgent',l.flag);
  $('flag').setAttribute('aria-pressed',String(l.flag));
  $('flag').title=l.flag?'已标记待复排，点击取消（M）':'标为待复排（M）';
  $('comment').textContent=l.note||'点击记下动作细节，按 M 标记待复排';
  $('comment').title=l.note||'添加本句场记（N）';
  $('comment').classList.toggle('dim',!l.note);
  refreshStage();
}
function toggleExpand(on=!expanded) {
  expanded=on;
  document.body.classList.toggle('expanded',on);
  $('focusLine').hidden=!on;
  $('expand').innerHTML=on?icons.Minimize:icons.Maximize;
  $('expand').title=on?'还原舞台（Esc）':'放大舞台（F）';
  if(!on)revealLine(true);
}
function markLine(){
  commit(()=>line().flag=!line().flag);
  notify(line().flag?'本句已标记待复排':'已取消待复排',null,1600);
}
