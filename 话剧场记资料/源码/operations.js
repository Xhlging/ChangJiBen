let multi=new Set(),clip=null,nodeIndex=-1,editing=false;
const viewFlags={shortNames:false,props:true,sets:true,numbers:true,routes:true,arrows:true,links:false,guides:true};
const nameOptions={shortNames:'圈内用简称',props:'道具名',sets:'布景名与高度',numbers:'物件编号'};
const namePrefsKey='changjiben.stage.names';
function syncNameButtons(){
  const short=viewFlags.shortNames;
  $('actorStyle').lastElementChild.textContent=short?'简':'全';
  $('actorStyle').title=short?'角色圈内改用全名':'角色圈内改用简称';
  for(const [id,key] of [['propNames','props'],['setNames','sets']]){
    const button=$(id);
    button.lastElementChild.innerHTML=viewFlags[key]?icons.Eye:icons.EyeOff;
    button.title=(viewFlags[key]?'隐藏':'显示')+nameOptions[key];
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(viewFlags[key]));
  }
}
function saveNames(){
  const prefs=Object.fromEntries(Object.keys(nameOptions).map(k=>[k,viewFlags[k]]));
  try{localStorage.setItem(namePrefsKey,JSON.stringify(prefs));}catch{}
  syncNameButtons();
}
function connectNames(){
  try{
    const prefs=JSON.parse(localStorage.getItem(namePrefsKey));
    for(const k in nameOptions)if(typeof prefs?.[k]==='boolean')viewFlags[k]=prefs[k];
  }catch{}
  syncNameButtons();
  for(const [id,k] of [['actorStyle','shortNames'],['propNames','props'],['setNames','sets']]){
    $(id).onclick=()=>{
      stopReplay();cancelDrag();
      viewFlags[k]=!viewFlags[k];saveNames();paintFloor();
      if(editing)showHandles();
      positionTools();
    };
  }
}
const stageRatio=()=>book.metric?book.metric.w/book.metric.d*365/768*16/9:book.ratio||16/9;
const aspect=()=>16/9/stageRatio();
const atPoint=id=>places.get(id)?.[mode==='setup'?'start':'end'];
const bounded=([x,y])=>[clamp(x,34,926),clamp(y,45,474)];
const onFloor=id=>places.has(id)&&!places.get(id).out;
const chosenIds=()=>[...(multi.size?multi:[selected])].filter(onFloor);
let recordingSets=false;
const protectedSet=id=>isSet(member(id))&&mode!=='build'&&!(mode==='draw'&&recordingSets);
const freeIds=()=>chosenIds().filter(id=>!protectedSet(id)&&!places.get(id).locked);
const moveOf=(moves,id)=>moves[id]||={};
const isChosen=id=>multi.size?multi.has(id):selected===id;
function resetSelection(){multi.clear();nodeIndex=-1;editing=false;selected='';toolsOpen=false;}
function choose(ids){
  resetSelection();selected=ids.at(-1)||'';toolsOpen=!!selected;
  if(ids.length>1)multi=new Set(ids);
}
function sizeOf(id){
  return places.get(id)?.size||member(id)?.size||(/瓶|钥匙|杯|笔$|票$/.test(member(id)?.name)?[.68,.68]:[1,1]);
}
function depth(id,seen=new Set()){
  const p=places.get(id);
  if(!p||seen.has(id)||seen.size>60)return 0;
  seen.add(id);
  return p.z??(isSet(member(id))&&!p.parent?(member(id).design?.type==='地毯'?-12:-5):p.parent?Math.max(1,depth(p.parent,seen)+1):isActor(member(id))?0:shapeOf(member(id).name)==='table'?-3:-1);
}
function trayProps(kind){
  const groups=new Map();
  for(const e of book.roster.filter(e=>categoryOf(e)===kind)){
    const k=keyOf(propBase(e));
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(e);
  }
  return [...groups.values()].map(group=>{
    const free=group.filter(e=>!onFloor(e.id)),e=free[0]||group[0],name=propBase(e);
    return '<button data-pick="'+e.id+'" class="token'+(!free.length?' empty':'')+(group.some(x=>isChosen(x.id))?' active':'')+'" title="'+esc(name)+' · 共 '+group.length+' 件，台上 '+(group.length-free.length)+' 件，剩余 '+free.length+' 件。右键管理">'+propIcon(e)+'<b class="stock">'+free.length+'</b><span>'+esc(name)+'</span></button>';
  }).join('');
}
function stageSettings(){
  const flags={...nameOptions,routes:'动线',arrows:'方向箭头',links:'绑定关系',guides:'辅助线与吸附'};
  const ratioText=book.ratio?+book.ratio.toFixed(6)+':1':'16:9';
  formBox('舞台比例与显示','<div class="stageMenu">'+['16:9','4:3','3:2','2:1','1:1'].map(s=>'<button data-ratio="'+s+'">'+s+'</button>').join('')+'</div>'+
    field('宽 · 深（如 12:8）','<input id="ratioInput" value="'+ratioText+'">')+
    '<label><input type="checkbox" id="metric" '+(book.metric?'checked':'')+'> 按米校准（取消勾选使用纯比例）</label><div class="dimensions">'+
    ['宽','深','网格间距'].map((n,i)=>field(n+' m','<input type="number" step="any" id="met'+i+'" value="'+([book.metric?.w??12,book.metric?.d??8,book.metric?.g??1][i])+'">')).join('')+'</div>'+
    '<p class="intro">米制以侧幕内沿、后沿和台口直线为界，不含弧形前沿。全剧共用比例，保留相对位置。名称选项记在本机，不随场记导出。</p><div class="stageMenu">'+Object.entries(flags).map(([k,v])=>'<label><input type="checkbox" id="vf-'+k+'" '+(viewFlags[k]?'checked':'')+'> '+v+'</label>').join('')+'</div>','应用',()=>{
      const [w,h,...rest]=$('ratioInput').value.split(/[:：x×/]/i).map(Number),r=w/h;
      if(rest.length||!(w>0&&h>0&&r>=.5&&r<=4))throw Error('请填写宽:深，范围 1:2 至 4:1。');
      const [mw,d,g]=[0,1,2].map(i=>$('met'+i).valueAsNumber);
      const metric=$('metric').checked?{w:mw,d,g}:null;
      if(metric&&(![mw,d,g].every(n=>n>0&&n<=10000)||mw/d<.5||mw/d>4||Math.max(mw,d)/g>200))throw Error('请填写正数，宽深比 1:2 至 4:1，每边最多 200 格，上限 10000 米。');
      for(const k in flags)viewFlags[k]=$('vf-'+k).checked;
      const ratioChanged=$('ratioInput').value!==ratioText;
      const dimensionsChanged=JSON.stringify(metric)!==JSON.stringify(book.metric??null);
      closeDialog();saveNames();
      if(!ratioChanged&&!dimensionsChanged){refreshStage();return;}
      commit(()=>{
        if(ratioChanged)book.ratio=r;
        if(metric)book.metric=metric;else delete book.metric;
      },'book');
    },'ratioInput');
  for(const b of $('modal').querySelectorAll('[data-ratio]'))b.onclick=()=>{$('metric').checked=false;$('ratioInput').value=b.dataset.ratio;};
}
function propMenu(e){
  const group=propGroup(book,propBase(e));
  modal(propBase(e)+' · '+group.length+' 件','<p class="intro">选择编号定位或放置。</p><div class="stageMenu">'+group.map(x=>'<button data-find="'+x.id+'">'+esc(x.name)+(onFloor(x.id)?' · 台上':' · 可用')+'</button>').join('')+'</div>',button('historyProp','实例履历')+button('editGroup','名称与数量')+button('delGroup','删除整组',null,'danger'));
  $('historyProp').onclick=()=>propHistory(e.id);
  $('editGroup').onclick=()=>memberForm(categoryOf(e),e.id);
  $('delGroup').onclick=()=>{if(confirm('删除整组及所有场次的相关摆位？')){closeDialog();resetSelection();commit(()=>group.forEach(x=>removeMember(book,x.id)),'book');}};
  for(const b of $('modal').querySelectorAll('[data-find]'))b.onclick=()=>{closeDialog();choose([b.dataset.find]);refreshStage();};
}
function relocate(moves,id,point){
  const m=moveOf(moves,id),p=places.get(id);
  if(p?.parent){m.parent=null;delete m.offset;}
  if(mode==='draw'&&m.path?.length&&!p?.parent)m.path[m.path.length-1]=bounded(point);
  else m.at=bounded(point);
}
function copyProps(){
  const ids=chosenIds().filter(id=>!isActor(member(id)));
  if(!ids.length)return false;
  clip={book:book.id,step:0,items:ids.map(id=>({name:propBase(member(id)),point:atPoint(id),angle:places.get(id).angle,z:depth(id),size:sizeOf(id),design:places.get(id).design}))};
  return true;
}
function pasteProps(){
  if(!clip||clip.book!==book.id)return;
  const used=new Set([...places.keys()].filter(onFloor)),ids=[];
  let extra=0;
  for(const name of new Set(clip.items.map(e=>e.name))){
    const group=propGroup(book,name);
    if(!group.length)return notify('原道具已移除，请重新复制。');
    if(group.filter(e=>used.has(e.id)).length+clip.items.filter(e=>e.name===name).length>999)return notify('同名道具最多 999 件。');
  }
  clip.step++;
  editStage(moves=>{
    for(const item of clip.items){
      const group=propGroup(book,item.name);
      let e=group.find(x=>!used.has(x.id));
      if(!e){e=setPropCount(book,group,item.name,group.length+1)[0];extra++;}
      ids.push(e.id);
      const [x,y]=item.point;
      let at;
      for(let n=0;n<144;n++){
        const t=(clip.step-1+n)%144;
        at=bounded([34+((x-34+56*(t%15+1))%892),45+((y-45+28+48*Math.floor(t/15))%429)]);
        if(![...used].some(id=>distance(at,onFloor(id)?atPoint(id):moves[id].at)<36))break;
      }
      used.add(e.id);
      moves[e.id]={at,angle:item.angle,z:item.z,size:[...item.size],design:item.design,parent:null,locked:false};
    }
    choose(ids);
  },'book');
  if(extra)notify('已新增 '+extra+' 件道具',null,1800);
}
function eligible(child,parent){
  if(!onFloor(parent)||protectedSet(child)||!child||isActor(member(child)))return false;
  const seen=new Set([child]);
  for(let x=parent;x;x=places.get(x)?.parent){if(seen.has(x))return false;seen.add(x);}
  return true;
}
function bindTo(child,parent,point){
  if(!eligible(child,parent))return;
  const p=places.get(parent),[x,y]=atPoint(parent);
  const dx=Math.min(180,52*aspect());
  const siblings=[...places.entries()].filter(([id,p])=>id!==child&&p.parent===parent&&!p.out).length;
  const actor=isActor(member(parent));
  const sign=(x+dx>920?-1:1)*(siblings%2?-1:1);
  const dest=bounded(point||[x+(actor?sign*dx:siblings?sign*32*aspect():0),y-12+Math.floor(siblings/2)*38]);
  const fixed=!!places.get(child)?.fixed&&actor;
  const vec=[(dest[0]-x)/aspect(),dest[1]-y];
  const offset=fixed?vec:carriedPoint([0,0],{angle:360-p.angle},vec);
  const basis={ratio:aspect(),scale:sizeOf(parent),outer:!(p.design||member(parent).design)};
  editStage(moves=>{
    const m=moveOf(moves,child);
    delete m.path;delete m.origin;delete m.out;m.z=depth(parent)+1;
    Object.assign(m,{parent,offset,basis,fixed,at:dest});
    choose([child]);
  });
}
function bindDialog(){
  const id=selected,targets=[...places.keys()].filter(x=>eligible(id,x));
  if(!targets.length)return notify('请先把角色或承放道具摆上舞台。');
  modal('交给角色或放到道具上','<div class="stageMenu">'+targets.map(x=>'<button data-host="'+x+'">'+esc(member(x).name)+'</button>').join('')+'</div>','');
  for(const b of $('modal').querySelectorAll('[data-host]'))b.onclick=()=>{closeDialog();bindTo(id,b.dataset.host);};
}
function resizeDialog(){
  const id=selected,[w,h]=sizeOf(id);
  formBox('道具尺寸',field('宽度 %','<input type="number" id="widthPct" value="'+Math.round(w*100)+'">')+field('高度 %','<input type="number" id="heightPct" value="'+Math.round(h*100)+'">')+
    '<label><input id="everyCopy" type="checkbox"> 同类道具统一尺寸</label>','应用',()=>{
    const size=[$('widthPct').valueAsNumber/100,$('heightPct').valueAsNumber/100];
    if(!size.every(n=>n>=.2&&n<=5))throw Error('尺寸范围为 20% 到 500%。');
    const all=$('everyCopy').checked;
    closeDialog();editStage(moves=>{
      for(const e of all?propGroup(book,propBase(member(id))):[member(id)]){
        if(all)e.size=size;
        if(onFloor(e.id))moveOf(moves,e.id).size=size;
      }
    },'book');
  },'widthPct',button('resetSize','恢复原始尺寸'));
  $('resetSize').onclick=()=>{$('widthPct').value=$('heightPct').value=100;};
}
function actionButton(k,v){return '<button data-tool="'+k+'">'+v+'</button>';}
function extraTools(id){
  const p=places.get(id),prop=!isActor(member(id)),a=actionButton;
  if(p.locked)return a('lock','解锁');
  return (isSet(member(id))?a('design','编辑布景'):'')+(prop?a('history','履历')+a('duplicate','复制')+a('bind',p.parent?'转交':'绑定')+(p.parent?a('drop','放下')+(isActor(member(p.parent))?a('fixed',p.fixed?'改随朝向':'固定方向'):''):'')+a('size','尺寸'):a('carry','携带'))+
    a('layers','图层')+a('lock','锁定')+(p.path.length>2?a('smooth','平滑'):'');
}
function applyTool(action){
  if(action==='history')return propHistory(selected);
  if(action==='build'){mode='build';refreshStage();return;}
  if(action==='design')return designDialog(selected);
  const ids=freeIds(),all=chosenIds().filter(id=>!protectedSet(id));
  if(action==='duplicate'){if(copyProps())pasteProps();return;}
  if(action==='lock'&&!all.length)return;
  if(action==='lock'){const locked=all.some(id=>!places.get(id).locked);editStage(moves=>all.forEach(id=>moveOf(moves,id).locked=locked));return;}
  if(!ids.length)return;
  if(action==='fixed'){
    const p=places.get(selected),dest=atPoint(selected);
    p.fixed=!p.fixed;bindTo(selected,p.parent,dest);return;
  }
  if(action==='bind')return bindDialog();
  if(action==='carry'){
    const host=selected;
    const props=[...places.keys()].filter(x=>!protectedSet(x)&&!places.get(x).locked&&eligible(x,host));
    if(!props.length)return notify('先将要携带的道具拖到舞台上。');
    modal('由'+esc(member(host).name)+'携带','<div class="stageMenu">'+props.map(x=>'<button data-carry="'+x+'">'+esc(member(x).name)+'</button>').join('')+'</div>','');
    for(const b of $('modal').querySelectorAll('[data-carry]'))b.onclick=()=>{closeDialog();bindTo(b.dataset.carry,host);};
    return;
  }
  if(action==='smooth')return editRoute(selected,m=>{const p=places.get(selected);m.path=stageRoute(p.path,selected,9).slice(1);});
  if(action==='size')return resizeDialog();
  if(action==='layers'){
    $('objectTools').innerHTML=[['front','置顶'],['up','上移一层'],['down','下移一层'],['back','置底'],['cancel','完成']].map(a=>actionButton(...a)).join('');return;
  }
  if(['front','back','up','down'].includes(action)){
    const order=[...places.keys()].sort((a,b)=>depth(a)-depth(b));
    const forward=['front','up'].includes(action);
    if(forward)order.reverse();
    for(const id of order.filter(x=>ids.includes(x))){
      const i=order.indexOf(id);order.splice(i,1);order.splice(['front','back'].includes(action)?0:Math.max(0,i-1),0,id);
    }
    if(forward)order.reverse();
    editStage(moves=>order.forEach((id,i)=>moveOf(moves,id).z=i+1));return;
  }
  const axis=['alignX','spaceX'].includes(action)?0:1;
  const sorted=ids.map(id=>atPoint(id)[axis]).sort((a,b)=>a-b);
  editStage(moves=>{
    for(const id of ids){
      const p=places.get(id),m=moveOf(moves,id);
      if(action==='remove'){m.out=true;m.parent=null;delete m.path;delete m.origin;continue;}
      if(action==='turn')m.angle=(p.angle+45)%360;
      if(action==='drop')relocate(moves,id,atPoint(id));
      if(action==='smooth'&&m.path?.length)m.path=stageRoute([p.start,...m.path],id,9).slice(1);
      if(['grow','shrink'].includes(action)&&!isActor(member(id)))m.size=sizeOf(id).map(n=>clamp(n*(action==='grow'?1.1:1/1.1),.01,100));
      if(action.startsWith('align')||action.startsWith('space')){
        const pt=[...atPoint(id)];
        pt[axis]=action.startsWith('align')?sorted[0]:sorted[0]+(sorted.at(-1)-sorted[0])*ids.slice().sort((a,b)=>atPoint(a)[axis]-atPoint(b)[axis]).indexOf(id)/Math.max(ids.length-1,1);
        relocate(moves,id,pt);
      }
    }
    if(action==='remove')resetSelection();
  });
}

function stageKey(ev,k,mod){
  if(mod&&k==='v'&&clip){safe(pasteProps)();return true;}
  if(mod&&k==='a'){choose([...places.keys()].filter(onFloor));refreshStage();return true;}
  if(k==='escape'&&(toolsOpen||multi.size||editing)){resetSelection();refreshStage();return true;}
  if(!chosenIds().length)return false;
  if(editing&&k==='delete'&&nodeIndex===0){notify('起点可拖动，删除整条路线请用“清走位”。');return true;}
  if(mod&&k==='c')return copyProps();
  if(k==='delete'&&editing){
    if(nodeIndex>0){
      editRoute(selected,m=>{m.path.splice(nodeIndex-1,1);if(!m.path.length){delete m.path;delete m.origin;}});
      nodeIndex=-1;showHandles();
    }else notify('请选择一个转折点或落点。');
    return true;
  }
  const tool=mod?{d:'duplicate',l:'lock','[':ev.shiftKey?'back':'down',']':ev.shiftKey?'front':'up','{':'back','}':'front'}[k]:{delete:'remove',r:'turn','[':'shrink',']':'grow'}[k];
  if(tool){if(!ev.repeat||['grow','shrink'].includes(tool))safe(()=>applyTool(tool))();return true;}
  const delta={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
  if(delta&&toolsOpen&&!mod){
    const ids=freeIds();editStage(moves=>ids.forEach(id=>relocate(moves,id,atPoint(id).map((n,i)=>n+delta[i]*(ev.shiftKey?15:2)))));return true;
  }
  return false;
}
function candidatesAt(ev){
  return [...new Set(document.elementsFromPoint(ev.clientX,ev.clientY).map(x=>x.closest('[data-item]')?.dataset.item).filter(onFloor))];
}
function connectStageOps(){
  connectNames();
  $('recordSets').onclick=()=>{
    stopReplay();cancelDrag();resetSelection();recordingSets=!recordingSets;refreshStage();
  };
  new ResizeObserver(positionTools).observe($('floor'));
  $('findProp').onclick=()=>{
    modal('查找道具',field('名称或别名','<input id="propQuery" autofocus>')+field('类别','<select id="category"><option value="">全部</option><option value="seat">座椅</option><option value="table">桌柜</option><option value="case">箱包</option><option value="cup">杯具</option><option value="other">其他</option></select>')+'<div class="stageMenu" id="matches"></div>','');
    function update(){
      const q=$('propQuery').value.trim().toLowerCase(),kind=$('category').value;
      const seen=new Set();
      $('matches').innerHTML=book.roster.filter(e=>{
        if(isActor(e)||seen.has(propBase(e)))return false;
        seen.add(propBase(e));
        const k=shapeOf(e.name);
        return (!kind||kind===(['seat','table','case','cup'].includes(k)?k:'other'))&&[propBase(e),...e.aliases||[]].some(n=>n.toLowerCase().includes(q));
      }).map(e=>'<button data-result="'+e.id+'">'+esc(propBase(e))+'</button>').join('')||'没有匹配项';
    }
    $('propQuery').oninput=update;$('category').onchange=update;update();
    $('matches').onclick=ev=>{if(ev.target.dataset.result)propMenu(member(ev.target.dataset.result));};
  };
  $('sets').oncontextmenu=$('items').oncontextmenu=ev=>{
    ev.preventDefault();const id=ev.target.closest('[data-pick]')?.dataset.pick;
    if(id)propMenu(member(id));
    else showRoster();
  };
  $('floor').oncontextmenu=ev=>{
    ev.preventDefault();
    const ids=candidatesAt(ev);
    if(!ids.length)return stageSettings();
    if(ids.length===1){choose(ids);refreshStage();return;}
    modal('选择重叠对象','<div class="stageMenu">'+ids.map(id=>'<button data-stack="'+id+'">'+esc(member(id).name)+'</button>').join('')+'</div>','');
    for(const b of $('modal').querySelectorAll('[data-stack]'))b.onclick=()=>{closeDialog();choose([b.dataset.stack]);refreshStage();};
  };
  $('floor').ondblclick=ev=>{
    if(!editing||!places.get(selected)?.path.length)return;
    const pt=stagePoint(ev.clientX,ev.clientY),path=places.get(selected).path;
    let best=Infinity,idx=0;
    for(let i=1;i<path.length;i++){
      const d=distance(pt,path[i])+distance(pt,path[i-1])-distance(path[i],path[i-1]);
      if(d<best){best=d;idx=i;}
    }
    if(best<20){editRoute(selected,m=>m.path.splice(idx-1,0,pt));showHandles();}
  };
}
function frameMarkup(){
  if(!toolsOpen||multi.size||!onFloor(selected)||isActor(member(selected))||protectedSet(selected)||places.get(selected).locked)return '';
  const [x,y]=atPoint(selected),[sx,sy]=sizeOf(selected),kind=shapeOf(member(selected).name);
  const name=member(selected).name;
  const [aw,ah]=places.get(selected).design||member(selected).design?[50,50]:kind==='table'?(/圆/.test(name)?[51,51]:[74,36]):kind==='seat'?[/长|沙发/.test(name)?100:34,26]:kind==='case'?[32,25]:[24,21];
  const angle=places.get(selected).angle*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const custom=places.get(selected).design||member(selected).design;
  const w=((custom?aw*sx*c+ah*sy*s:(aw*c+ah*s)*sx)+5)*aspect();
  const h=(custom?aw*sx*s+ah*sy*c:(aw*s+ah*c)*sy)+5;
  return '<g transform="translate('+x+' '+y+')"><path d="M0 '+(-h)+'v-24" stroke="#ffd08a" pointer-events="none"/><rect x="'+(-w)+'" y="'+(-h)+'" width="'+2*w+'" height="'+2*h+'" fill="none" stroke="#ffd08a" stroke-dasharray="4 4" pointer-events="none"/>'+
    [[w,h],[-w,h],[w,-h],[-w,-h],[w,0],[-w,0],[0,h],[0,-h],[0,-h-24]].map(([a,b],i)=>'<circle data-grip="'+(i===8?'rotate':!a?'height':!b?'width':'both')+'" cx="'+a+'" cy="'+b+'" r="6" fill="'+(i===8?'#ffbd62':'white')+'"/>').join('')+'</g>';
}
function pointerOverlay(d,p){
  const [x,y]=d.down;
  if(d.box){
    $('overlays').innerHTML='<rect x="'+Math.min(x,p[0])+'" y="'+Math.min(y,p[1])+'" width="'+Math.abs(x-p[0])+'" height="'+Math.abs(y-p[1])+'" stroke="#a0e1c5" fill="#70d7b533"/>';return true;
  }
  if(d.grip){
    const [a,b]=d.from;
    const fx=Math.abs((p[0]-a)/(x-a||1)),fy=Math.abs((p[1]-b)/(y-b||1)),scale=distance(d.from,p)/Math.max(1,distance(d.from,d.down));
    d.initialSize??=sizeOf(d.id);d.initialAngle??=places.get(d.id).angle;
    d.change=d.grip==='rotate'?{angle:(Math.atan2((p[0]-a)/aspect(),b-p[1])*180/Math.PI+360+d.initialAngle)%360}:{size:d.initialSize.map((n,i)=>clamp(n*(d.grip==='both'?scale:d.grip==='width'?(i?1:fx):(i?fy:1)),.01,100))};
    Object.assign(places.get(d.id),d.change);paintFloor();return true;
  }
  return false;
}
function snapPoint(p,id){
  const targets=[[480,250],...[...places.keys()].filter(x=>x!==id&&onFloor(x)).map(atPoint)];
  let lines='';
  for(let i=0;i<2;i++){
    const v=targets.find(t=>Math.abs(t[i]-p[i])<=4);
    if(v){p[i]=v[i];lines+='<path stroke="#dcbe79" stroke-dasharray="5 4" d="'+(i?'M0 '+p[i]+'H960':'M'+p[i]+' 0V540')+'"/>';}
  }
  $('overlays').innerHTML=lines;
}
function followVisual(id,pt){
  $('obj-'+id)?.setAttribute('transform','translate('+pt.join(' ')+')');
  for(const [child,p] of places)if(p.parent===id)followVisual(child,bindingPoint(pt,places.get(id),p));
}

// Keep fine samples near furniture edges. Away from furniture, discard hand jitter.
function stageRoute(points,id,tolerance=5){
  const obstacles=[];
  for(const [key,p] of places){
    if(key===id||p.out||p.parent||isActor(member(key)))continue;
    const kind=shapeOf(member(key).name);
    if(!['table','seat'].includes(kind))continue;
    const [sx,sy]=sizeOf(key),[x,y]=p.end;
    const rad=(180-p.angle)*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
    const w=sx*(kind==='table'?74:/长|沙发/.test(member(key).name)?100:34);
    const h=sy*(kind==='table'?36:26);
    obstacles.push(pt=>{
      const a=(pt[0]-x)/aspect(),b=pt[1]-y;
      return Math.max(Math.abs(a*cos-b*sin)-w,Math.abs(a*sin+b*cos)-h);
    });
  }
  if(!obstacles.length)return simplify(points,tolerance);
  const result=[points[0]];
  let start=0,near=false;
  for(let i=1;i<points.length;i++){
    const next=obstacles.some(dist=>Math.abs(dist(points[i]))<14);
    if(next!==near||i===points.length-1){
      result.push(...simplify(points.slice(start,i+1),near?1.5:tolerance).slice(1));
      start=i;near=next;
    }
  }
  return result;
}
function positionTools(){
  const bar=$('objectTools'),stage=$('floor').parentElement;
  bar.style.left=bar.style.top='';
  if(bar.hidden||!toolsOpen||!onFloor(selected))return;
  const target=$('obj-'+selected)?.getBoundingClientRect();
  if(!target)return;
  const frame=stage.getBoundingClientRect(),w=bar.offsetWidth,h=bar.offsetHeight;
  const top=target.top-frame.top-h-14;
  bar.style.left=clamp((target.left+target.right)/2-frame.left-w/2,6,frame.width-w-6)+'px';
  bar.style.top=clamp(top>4?top:target.bottom-frame.top+14,6,frame.height-h-6)+'px';
}

const displayDistance=(a,b)=>Math.hypot((a[0]-b[0])/aspect(),a[1]-b[1]);
function containsObject(e,p,point,center=p.end){
  const d=p.design||e.design,kind=shapeOf(e.name),size=p.size||e.size||[1,1];
  let vec=[(point[0]-center[0])/aspect(),point[1]-center[1]];
  if(!d)vec=vec.map((v,i)=>v/size[i]);
  let [x,y]=carriedPoint([0,0],{angle:360-p.angle},vec);
  if(d){
    x/=size[0];y/=size[1];
    if(d.type==='椭圆')return Math.hypot(x,y)<=50;
    if(['三角形','多边形'].includes(d.type)){
      const poly=(d.type==='三角形'?'0,-50 50,50 -50,50':d.points).split(' ').map(v=>v.split(',').map(Number));
      let hit=false;
      for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const [a,b]=poly[i],[c,f]=poly[j];
        if((b>y)!==(f>y)&&x<(c-a)*(y-b)/(f-b)+a)hit=!hit;
      }
      return hit;
    }
    return Math.abs(x)<=50&&Math.abs(y)<=50;
  }
  if(kind==='table'&&/圆/.test(e.name))return Math.hypot(x,y)<=51;
  const [w,h]=kind==='table'?[74,36]:kind==='seat'?[/长|沙发/.test(e.name)?100:34,26]:kind==='case'?[32,20]:[24,21];
  return Math.abs(x)<=w&&Math.abs(y)<=h;
}
function snapHost(id,pt){
  const candidates=[...places.keys()].filter(x=>eligible(id,x));
  const actors=candidates.filter(x=>isActor(member(x))).sort((a,b)=>displayDistance(pt,atPoint(a))-displayDistance(pt,atPoint(b)));
  const actor=actors[0],dist=actor?displayDistance(pt,atPoint(actor)):Infinity;
  const surface=candidates.filter(x=>{
    const e=member(x);
    return !isActor(e)&&(e.support??['seat','table'].includes(shapeOf(e.name)))&&containsObject(e,places.get(x),pt,atPoint(x));
  }).sort((a,b)=>depth(b)-depth(a))[0];
  const host=dist<=(places.get(id)?.parent===actor?100:76)&&(!surface||dist<36||member(surface).walk)?actor:surface;
  let marks='';
  if(dist<120){
    const [x,y]=atPoint(actor);
    marks='<g transform="translate('+x+' '+y+') scale('+aspect()+' 1)" stroke="#ffcf83" fill="none"><circle r="76" stroke-dasharray="5 4"/><path d="M0 0L'+(pt[0]-x)/aspect()+' '+(pt[1]-y)+'"/></g>';
  }
  if(host)marks+='<circle cx="'+pt[0]+'" cy="'+pt[1]+'" r="10" stroke="#ffcf83" stroke-width="3" fill="none"/>';
  $('overlays').innerHTML=marks;
  return host;
}
