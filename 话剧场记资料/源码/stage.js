let places=new Map(), drag=null, replay=0, originalMode='draw', toolsOpen=false;
const stagePoint=(x,y)=>{
  const p=new DOMPoint(x,y).matrixTransform($('floor').getScreenCTM().inverse());
  return [Math.round(clamp(p.x,34,926)),Math.round(clamp(p.y,45,474))];
};
function insideStage(x,y) {
  const r=$('floor').getBoundingClientRect();
  return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
}
function shapeOf(name){
  if (/椅|长凳|沙发|板凳/.test(name))return 'seat';
  if (/茶几|桌|柜|床/.test(name))return 'table';
  if (/箱|提包/.test(name))return 'case';
  if (/车票|门票|票/.test(name))return 'ticket';
  if (/伞/.test(name))return 'umbrella';
  if (/电话|手机/.test(name))return 'phone';
  if (/茶|杯|水壶/.test(name))return 'cup';
  if (/钥匙/.test(name))return 'key';
  if (/信封|信件|信纸/.test(name))return 'mail';
  if (/花/.test(name))return 'flower';
  if (/书|本|报纸/.test(name))return 'book';
  if (/灯/.test(name))return 'lamp';
  return 'box';
}
function propIcon(item){
  if(/瓶|香槟|啤酒/.test(item.name))return '<svg class="ico" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" fill="none"><path d="M9 2h6m-5 0v6q0 2-3 5v8q0 1 1 1h8q1 0 1-1v-8q-3-3-3-5V2M7 14h10M7 19h10"/></svg>';
  return icons[({seat:'Armchair',case:'BriefcaseBusiness',ticket:'Ticket',table:'Table2',lamp:'LampDesk',umbrella:'Umbrella',phone:'Smartphone',cup:'Coffee',book:'Book',mail:'Mail',flower:'Flower2',key:'KeyRound',box:'Box'})[shapeOf(item.name)]];
}
function trayToken(e) {
  const actor=isActor(e),active=e.id===selected,onstage=places.has(e.id)&&!places.get(e.id).out;
  const icon=actor?'<span class="dot" style="background:'+palette[e.color][0]+'">'+esc(symbolFor(e,book.roster))+'</span>':propIcon(e);
  return '<button data-pick="'+e.id+'" title="'+esc(e.name)+(onstage?' · 已在台上，点击选中':' · 拖入舞台或选中后点舞台放置')+'" class="token'+(active?' active':'')+(onstage?' placed':'')+'" aria-pressed="'+active+'">'+icon+'<span>'+esc(e.name)+'</span></button>';
}
function paintTray() {
  for(const [id,kind] of [['actors','actor'],['items','prop'],['sets','scenery']]){
    const box=$(id),list=book.roster.filter(e=>categoryOf(e)===kind);
    const x=box.scrollLeft;
    box.innerHTML=list.length?(kind!=='actor'?trayProps(kind):list.map(trayToken).join('')):'<span class="quiet">暂无'+(id==='actors'?'角色':id==='sets'?'布景':'道具')+'</span>';
    box.scrollLeft=x;
    const active=box.querySelector('.active');
    if(active){
      const a=active.getBoundingClientRect(),b=box.getBoundingClientRect();
      if(a.left<b.left || a.right>b.right)box.scrollLeft+=a.left-b.left-10;
    }
  }
}
// The name and the facing arrow share the actor's origin in every view, including PNG.
function personArt(item,p,active){
  const color=palette[item.color][0],chars=Array.from(item.name);
  const label=viewFlags.shortNames||chars.length>4?symbolFor(item,book.roster):item.name;
  const letters=Array.from(label),n=letters.length;
  const size=n===1?23:n===2?18:n===3?14:15;
  const lines=n===4?[letters.slice(0,2).join(''),letters.slice(2).join('')]:[label];
  const text=lines.map((part,i)=>'<tspan x="0" y="'+(lines.length===2?i*16-3:Math.round(size*.35))+'">'+esc(part)+'</tspan>').join('');
  return (active?'<circle r="32" fill="none" stroke="'+color+'" stroke-width="1.8"/>':'')+
    '<circle r="25.5" fill="'+color+'" stroke="#152625" stroke-width="2.2"/>'+
    '<path class="facing" d="M-7 -28L0 -38L7 -28Z" transform="rotate('+p.angle+')" fill="'+color+'"/>'+
    '<text class="actorName" font-size="'+size+'" fill="#142d2a" font-weight="bold">'+text+'</text>';
}
function propArt(e,active,p) {
  if(p.design||e.design)return sceneryArt(e,p,active);
  const kind=shapeOf(e.name),stroke=active?'#ffe29e':'#becfc4';
  let shape='';
  switch(kind){
    case 'case':
      shape='<rect x="-10" y="-25" width="20" height="12" rx="4"/><rect x="-32" y="-17" width="64" height="37" rx="5"/><path d="M-20 -17v37 M20 -17v37"/>';break;
    case 'seat':{
      const w=/长|沙发/.test(e.name)?100:34;
      shape='<rect x="-'+w+'" y="-26" width="'+w*2+'" height="52" rx="7"/><rect x="'+(6-w)+'" y="-19" width="'+(w*2-12)+'" height="8" rx="2" fill="#73847c"/>'+
        '<path d="M'+(6-w)+' -4H'+(w-6)+'M'+(6-w)+' 7H'+(w-6)+'M'+(6-w)+' 18H'+(w-6)+' M'+(19-w)+' -4V18 M'+(w-19)+' -4V18" stroke="#8fa69a" stroke-width="1"/>';break;
    }
    case 'table':
      shape=/圆/.test(e.name)?'<circle r="51"/><circle r="44"/>':'<rect x="-74" y="-36" width="148" height="72" rx="7"/><rect x="-67" y="-29" width="134" height="58" rx="3"/>';
      break;
    default: shape='<rect x="-24" y="-21" width="48" height="42" rx="7"/>'+propIcon(e).replace('<svg ','<svg x="-14" y="-14" width="28" height="28" ').replace('class="ico"','color="'+stroke+'"');
  }
  return '<g transform="rotate('+(p.angle-180)+')" stroke="'+stroke+'" stroke-width="'+(active?2.8:1.7)+'" fill="'+(active?'#5e5943':'#3e544e')+'">'+shape+'</g>';
}
function objectCaption(item,p){
  if(isActor(item)||!viewFlags[isSet(item)?'sets':'props'])return '';
  const name=Array.from(!viewFlags.numbers&&item.propBase?item.propBase:item.name);
  const short=item.propBase&&name.length>8?name.slice(0,4).join('')+'…'+item.name.split(' ').at(-1):name.slice(0,8).join('')+(name.length>8?'…':'');
  const height=heightOf(item,p);
  return (p.locked?'◆ ':'')+short+(height?' ↑'+height+'m':'')+(p.out?' · 撤下':'');
}
function labelLayout() {
  const taken=[],labels=new Map(),shapes=[];
  if(!viewFlags.props&&!viewFlags.sets)return labels;
  for(const [id,p] of places){
    const e=member(id);
    if(!e||p.out&&!p.path.length)continue;
    const [x,y]=mode==='setup'?p.start:p.end;
    const shape=shapeOf(e.name);
    let w=33,h=32;
    if(!isActor(e)){
      if(p.design||e.design){w=50;h=50;}else if(shape==='table'){w=74;h=50;}
      else if(shape==='seat'){w=/长|沙发/.test(e.name)?101:35;h=28;}
      else{w=33;h=24;}
      const angle=p.angle*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
      if(p.design||e.design){
        const [sx,sy]=sizeOf(id);
        [w,h]=[w*sx*c+h*sy*s,h*sy*c+w*sx*s];
      }else [w,h]=[w*c+h*s,h*c+w*s];
    }
    if(!isActor(e)){const [sx,sy]=sizeOf(id);if(!p.design&&!e.design){w*=sx;h*=sy;}if(toolsOpen&&selected===id){w+=12;h+=26;}}
    w*=aspect();
    const box={x,y,w,h,id};
    // An object can sit on a platform or carpet. Keep the surface available to its label.
    if(!e.walk&&!e.pass)taken.push(box);
    const label=objectCaption(e,p);
    if(label)shapes.push({...box,label});
  }
  for(const {x,y,w,h,id,label} of shapes){
    const half=(Array.from(label).reduce((n,c)=>n+(c.charCodeAt(0)<128?5:9),4))*aspect();
    const dx=w+half+6,dy=h+16;
    const choices=[[0,dy],[0,-dy],[dx,0],[-dx,0],[dx,-dy],[-dx,-dy],[dx,dy],[-dx,dy]];
    let best=null;
    for(const [a,b] of choices){
      const cx=clamp(x+a,half+4,956-half),cy=clamp(y+b,15,525);
      let cost=0;
      for(const rect of taken){
        const overlapX=half+rect.w-Math.abs(cx-rect.x);
        const overlapY=14+rect.h-Math.abs(cy-rect.y);
        if(overlapX>0 && overlapY>0)cost+=overlapX*overlapY;
      }
      if(!best||cost<best.cost)best={cost,x:cx,y:cy,w:half,h:13};
      if(!cost)break;
    }
    labels.set(id,{label,x:Math.round(best.x-x),y:Math.round(best.y-y+6)});taken.push(best);
  }
  return labels;
}
function actorMarkup(item,p,offset) {
  const id=item.id,active=isChosen(id),actor=isActor(item);
  const pos=mode==='setup'?p.start:p.end;
  const extra=p.out && mode!=='setup';
  const caption=offset?'<text class="objectName" transform="scale('+aspect()+' 1)" x="'+offset.x/aspect()+'" y="'+offset.y+'" fill="#f7f8f2" stroke="#263d3b" stroke-width="5" paint-order="stroke" font-size="17" font-weight="550">'+esc(offset.label)+'</text>':'';
  return '<g id="obj-'+id+'" data-item="'+id+'" class="movable'+(protectedSet(id)?' fixedSet':'')+'" opacity="'+(extra?.55:1)+'" transform="translate('+pos.join(' ')+')">'+
    '<title>'+esc(item.name)+(p.locked?' · 已锁定':'')+' · '+(mode==='draw'?'记走位':'预置')+'</title>'+
    '<g transform="scale('+aspect()+' 1)">'+(actor?personArt(item,p,active):'<circle r="16" fill="transparent"/><g transform="'+(p.design||item.design?'rotate('+(p.angle-180)+') ':'')+'scale('+sizeOf(id).join(' ')+')">'+propArt(item,active,p)+'</g>')+'</g>'+
    caption+'</g>';
}
function smoothPath(points) {
  if(points.length<3)return 'M'+points.map(t=>t.join(' ')).join('L');
  let d='M'+points[0].join(' ');
  for(let i=1;i<points.length;i++){
    const last=points[i-1],now=points[i],before=points[i-2]||last,after=points[i+1]||now;
    const scale=distance(last,now)*.30;
    const ctrl=(a,b,t,sign)=>{
      const dot=(t[0]-a[0])*(b[0]-t[0])+(t[1]-a[1])*(b[1]-t[1]);
      const k=dot<=0?0:sign*Math.min(scale,distance(a,t)*.42,distance(b,t)*.42)/(distance(a,b)||1);
      return [0,1].map(j=>+(t[j]+(b[j]-a[j])*k).toFixed(1)).join(' ');
    };
    d+='C'+ctrl(before,now,last,1)+' '+ctrl(last,after,now,-1)+' '+now.join(' ');
  }
  return d;
}
function routeMarkup(id,points,draft=false){
  const e=member(id),color=isActor(e)?palette[e.color][0]:'#dbe7d1',start=points[0];
  const track='<path id="path-'+id+'" d="'+smoothPath(points)+'" stroke-width="4.2"'+(draft?'':' stroke-dasharray="0 24 1000000 0"')+'/>';
  return '<g id="track-'+id+'" fill="none" stroke="'+color+'" stroke-linecap="round" stroke-linejoin="round" pointer-events="none">'+
    '<circle cx="'+start[0]+'" cy="'+start[1]+'" r="23" fill="'+color+'13" stroke-width="2.2" stroke-dasharray="5 5"/>'+track+'</g>';
}
function addDirectionArrows(id) {
  const path=$('path-'+id);
  if(!path)return;
  const length=path.getTotalLength();
  if(length<72)return;
  const count=clamp(Math.round(length/165),1,8);
  let arrows='';
  for(let i=1;i<=count;i++) {
    const at=24+(length-64)*i/count;
    const p=path.getPointAtLength(at),b=path.getPointAtLength(Math.max(at-5,0));
    const angle=Math.atan2(p.y-b.y,p.x-b.x)*180/Math.PI;
    arrows+='<path transform="translate('+p.x+' '+p.y+') rotate('+angle+')" d="M-14 -9L0 0L-14 9" stroke-width="3.7"/>';
  }
  $('track-'+id).insertAdjacentHTML('beforeend',arrows);
}
function paintFloor(){
  $('floor').style.setProperty('--ratio',stageRatio());
  const grid=$('grid'),m=book.metric;
  const w=m?768*m.g/m.w:40,h=m?365*m.g/m.d:40;
  for(const [key,val] of Object.entries({width:w,height:h,x:m?96:0,y:m?70:10}))grid.setAttribute(key,val);
  grid.firstElementChild.setAttribute('d','M0 '+h+'V0H'+w);
  $('calibration').innerHTML=m?'<rect x="96" y="70" width="768" height="365" fill="none" stroke="#91cdb8"/><text x="480" y="63" fill="#c6ded2">'+m.w+' × '+m.d+' m · 每格 '+m.g+' m</text>':'';
  let actors='',props='',paths='',upper='',links='';
  const labels=labelLayout();
  // Keep earlier routes visible in the static diagram, even after a later action by the same person.
  if(mode==='draw'&&!playback&&!inspecting&&stepsOf(line()).length>1&&routeCount(line())){
    for(const f of framesFor(line(),formation(scene(),li-1),li)){
      for(const [id,m] of Object.entries(f.step.moves)){
        const path=f.after.get(id)?.path;
        if(!m.path||!path?.length||places.get(id)?.path.at(-1)===path.at(-1))continue;
        const key='prior-'+f.j+'-'+id;
        paths+=routeMarkup(id,path).replaceAll('-'+id+'"','-'+key+'"');
      }
    }
  }
  for (const [id,p] of [...places].sort(([a],[b])=>depth(a)-depth(b))){
    const e=member(id);if(!e||p.out&&!p.path.length)continue;
    const markup=actorMarkup(e,p,labels.get(id));
    if(depth(id)>0)upper+=markup;else if(depth(id)===0)actors+=markup;else props+=markup;
    if(p.parent&&viewFlags.links)links+='<path d="M'+atPoint(p.parent).join(' ')+'L'+atPoint(id).join(' ')+'" stroke="#ffd47e" stroke-dasharray="4 4"/>';
    if((mode==='draw'||mode==='build'&&editing) && p.path.length)paths+=routeMarkup(id,p.path);
  }
  $('props').innerHTML=props;
  $('upper').innerHTML=upper;
  $('overlays').innerHTML=frameMarkup();
  $('trails').innerHTML=links+paths;
  $('trails').style.visibility=viewFlags.routes?'visible':'hidden';
  $('people').innerHTML=actors;
  if(viewFlags.arrows)for(const el of $('trails').querySelectorAll('[id^="path-prior-"]'))addDirectionArrows(el.id.slice(5));
  if(mode==='draw'&&viewFlags.arrows)for(const [id,p] of places)if(p.path.length)addDirectionArrows(id);
}

function refreshStage() {
  inspecting=false;
  places=formation(scene(),li,mode!=='draw');
  editing=false;nodeIndex=-1;
  if(!multi.has(selected))multi.clear();
  paintFloor();paintTray();
  const setup=mode==='setup';
  $('draw').classList.toggle('chosen',mode==='draw');$('buildSet').classList.toggle('chosen',mode==='build');$('setup').classList.toggle('chosen',setup);
  $('play').disabled=!stepsOf(line()).length;
  $('play').innerHTML=icons.Play+' 回放本句';
  $('legend').hidden=mode!=='draw'||!routeCount(line())||!viewFlags.routes;
  $('emptyFloor').hidden=[...places.keys()].some(onFloor)||!!selected;
  $('spread').disabled=!book.roster.some(isActor);
  if(mode!=='draw')recordingSets=false;
  $('recordSets').hidden=mode!=='draw'||!book.roster.some(isSet);
  $('recordSets').setAttribute('aria-pressed',String(recordingSets));
  $('recordSets').textContent=recordingSets?'结束换景':'记换景';
  $('modeLabel').hidden=mode==='draw'&&!recordingSets;
  $('modeLabel').textContent=mode==='draw'?'本句换景 · 拖动布景记录路线':(setup?'摆位':'搭景')+' · 本句预置，不计动作';
  const p=places.get(selected);
  const chosen=member(selected);
  const waiting=chosen&&(!p || p.out);
  $('hint').textContent=waiting?'点击舞台放置「'+chosen.name+'」':mode==='draw'?'拖动角色，沿途留下走位线':stepsOf(line()).length?'正在查看本句动作前的舞台':'准备好后点“记走位”';
  $('floor').classList.toggle('placing',!!waiting);
  $('objectTools').hidden=true;
  requestAnimationFrame(positionTools);
  if(multi.size>1){
    $('objectTools').hidden=false;
    $('objectTools').innerHTML='<b>已选 '+multi.size+'</b>'+[['duplicate','复制'],['alignX','左对齐'],['alignY','顶对齐'],['spaceX','横向均分'],['spaceY','纵向均分'],['turn','旋转'],['lock','锁定 / 解锁'],['remove','撤下'],['cancel','取消']].map(t=>actionButton(...t)).join('');
  }else if(waiting){
    $('objectTools').hidden=false;
    $('objectTools').innerHTML='<span>点舞台放置 '+esc(chosen.name)+'</span><button data-tool="cancel">'+icons.X+' 取消</button>';
  }else if(chosen&&p&&toolsOpen) {
    $('objectTools').hidden=false;
    if(protectedSet(selected)){$('objectTools').innerHTML=actionButton('build','进入搭景')+actionButton('cancel','取消');return;}
    if(p.locked){$('objectTools').innerHTML=actionButton('lock','解锁 '+esc(chosen.name))+actionButton('cancel','取消');return;}
    $('objectTools').innerHTML='<b>'+esc(chosen.name)+'</b>'+extraTools(selected)+
      '<button data-tool="turn" title="每次顺时针旋转 45 度">'+icons.RotateCw+(isActor(chosen)?'朝向':'旋转')+'</button>'+
      (p.path.length?'<button data-tool="clear">'+icons.Eraser+' 清走位</button>':'')+
      (p.path.length>1?'<button data-tool="adjust">'+icons.Spline+' 调路线</button>':'')+
      '<button data-tool="out">'+icons.DoorOpen+(isActor(chosen)&&mode==='draw'?'下场':'撤下')+'</button>'+
      '<button data-tool="cancel" title="收起">'+icons.X+'</button>';
  }
}
function switchMode(next){
  stopReplay();cancelDrag();
  resetSelection();recordingSets=false;mode=next;storePosition();refreshStage();
}
function spreadCast(){
  let list=membersInScene(book,scene());
  if(!list.length)list=book.roster.filter(isActor);
  if(!list.length)return;
  const cols=Math.min(list.length,9),rows=Math.ceil(list.length/cols);
  editStage(moves=>{
    list.forEach((e,i)=>{
      const row=Math.floor(i/cols),used=Math.min(cols,list.length-row*cols);
      const x=480+(i%cols-(used-1)/2)*Math.min(210,685/Math.max(used-1,1));
      const y=255+(row-(rows-1)/2)*Math.min(105,285/Math.max(rows-1,1));
      moves[e.id]={at:[Math.round(x),Math.round(y)]};
    });
    mode='setup';
  });
  notify('已排开 '+list.length+' 个角色。拖动调整起点后，切换到“记走位”。',['记走位',()=>switchMode('draw')],6500);
}
function setDown(id,point) {
  toolsOpen=false;
  editStage(moves=>{
    resetSelection();selected=id;
    moves[id]={at:point,parent:null};
  });
}
function moveTool(action) {
  stopReplay();
  if(action==='cancel'){resetSelection();refreshStage();return;}
  if(!['adjust','clear','out'].includes(action))return safe(()=>applyTool(action))();
  const p=places.get(selected);
  if(!p)return;
  if(action==='adjust'){
    mode='draw';refreshStage();showHandles();return;
  }
  if(action==='out'&&!isActor(member(selected)))return applyTool('remove');
  if(action==='out')toolsOpen=false;
  if(action==='clear')return editRoute(selected,m=>{delete m.path;delete m.origin;});
  editStage(moves=>{
    moves[selected]={out:true};
    resetSelection();
  });
}
function showHandles(){
  const pos=places.get(selected);
  if(!pos?.path.length)return;
  editing=true;if(mode==='build')paintFloor();
  const points=pos.path;
  const marks=points.map((p,i)=>'<circle data-handle="'+i+'" cx="'+p[0]+'" cy="'+p[1]+'" r="7.5" fill="#f6f3dd" stroke="#12342f" stroke-width="2"/>').join('');
  $('overlays').innerHTML='<g id="handles">'+marks+'</g>';
  $('objectTools').innerHTML='<span>拖动调整 · 双击路线加点 · 选点后 Delete 删除</span><button data-tool="cancel">'+icons.Check+' 完成</button>';
}
function beginPointer(ev){
  if(ev.button!==0 || drag || !ev.isPrimary)return;
  let target=ev.target.closest('[data-item],[data-pick],[data-handle],[data-grip]');
  const inStage=$('floor').contains(ev.target);
  if(!target&&!inStage)return;
  $('notice').hidden=true;
  if(replay)stopReplay();
  const token=target?.dataset.pick,handle=target?.dataset.handle;
  const grip=target?.dataset.grip;
  let id=token||target?.dataset.item||selected;
  if(token&&!isActor(member(token))&&onFloor(token)){ev.preventDefault();propMenu(member(token));return;}
  if(editing&&!target)return;
  if(!target&&(!id||onFloor(id))){
    ev.preventDefault();$('floor').setPointerCapture(ev.pointerId);
    drag={box:true,down:stagePoint(ev.clientX,ev.clientY),capture:$('floor'),pointer:ev.pointerId,initial:[ev.clientX,ev.clientY]};return;
  }
  if(!id)return;
  const pos=places.get(id);
  if(token&&isSet(member(id))&&!recordingSets)mode='build';
  if(!token&&(pos?.locked||protectedSet(id))){choose([id]);refreshStage();return;}
  const from=handle!==undefined?pos.path[+handle]:mode==='setup'?pos?.start:pos?.end;
  const down=stagePoint(ev.clientX,ev.clientY);
  ev.preventDefault();
  const capture=inStage?$('floor'):target;
  capture.setPointerCapture(ev.pointerId);
  drag={id,pointer:ev.pointerId,capture,token:!!token,handle:handle===undefined?null:+handle,from,down,
    place:!target || !pos || pos.out,points:from?[from]:[],initial:[ev.clientX,ev.clientY],moved:false};
  drag.grip=grip;drag.shift=ev.shiftKey;
  if(!token&&multi.has(id)&&!ev.shiftKey)drag.group=freeIds();
  if(handle!==undefined)drag.edit=pos.path.map(p=>p.slice());
}
function updatePointer(ev) {
  if(!drag || drag.pointer!==ev.pointerId)return;
  const d=drag;
  if(!d.moved && distance(d.initial,[ev.clientX,ev.clientY])<3)return;
  d.moved=true;
  const p=stagePoint(ev.clientX,ev.clientY);
  if(pointerOverlay(d,p)){d.last=p;return;}
  if(d.from&&!d.token&&!d.place)for(let i=0;i<2;i++)p[i]=clamp(p[i]-d.down[i]+d.from[i],i?45:34,i?474:926);
  if(!d.edit&&viewFlags.guides&&!ev.altKey&&(mode==='setup'||d.token))snapPoint(p,d.id);
  d.last=p;d.host=null;
  if(!d.edit&&!ev.altKey&&!d.group&&!isSet(member(d.id))&&!isActor(member(d.id))&&insideStage(ev.clientX,ev.clientY)){
    d.host=snapHost(d.id,p);
  }else if(!d.edit&&!d.group)$('overlays').replaceChildren();
  if(d.group){
    for(const id of d.group)followVisual(id,bounded(atPoint(id).map((n,i)=>n+p[i]-d.from[i])));
    return;
  }
  if(d.token || d.place){
    if(!$('shadow')){
      const node=el('div','shadow',member(d.id).name);
      node.id='shadow';document.body.appendChild(node);
    }
    $('shadow').style.transform='translate('+(ev.clientX+9)+'px,'+(ev.clientY-28)+'px)';
    return;
  }
  if(d.edit) {
    d.edit[d.handle]=p;
    $('path-'+d.id).setAttribute('d',smoothPath(d.edit));
    const c=$('handles').children[d.handle];
    c.setAttribute('cx',p[0]);c.setAttribute('cy',p[1]);
    if(d.handle!==d.edit.length-1)return;
  } else if(mode==='draw') {
    if(d.shift)d.points=[d.from,p];else if(distance(p,d.points.at(-1))>=2)d.points.push(p);
    let preview=$('draftPath');
    if(!preview){
      preview=document.createElementNS('http://www.w3.org/2000/svg','polyline');
      preview.id='draftPath';preview.setAttribute('fill','none');
      const e=member(d.id);preview.setAttribute('stroke',isActor(e)?palette[e.color][0]:'#dbe7d1');
      preview.setAttribute('stroke-width',4.2);preview.setAttribute('stroke-linejoin','round');
      preview.setAttribute('pointer-events','none');$('trails').append(preview);
    }
    preview.setAttribute('points',d.points.join(' '));
  }
  followVisual(d.id,p);
}
function releaseDrag(){
  const d=drag;drag=null;
  $('shadow')?.remove();$('draftPath')?.remove();
  if(d?.capture.hasPointerCapture(d.pointer))d.capture.releasePointerCapture(d.pointer);
  return d;
}
function cancelDrag(){
  if(!drag)return;
  releaseDrag();
  refreshStage();
}
function endPointer(ev){
  if(!drag || drag.pointer!==ev.pointerId)return;
  updatePointer(ev);
  const d=releaseDrag();
  if(d.box){
    choose(d.moved?[...places.keys()].filter(id=>onFloor(id)&&!protectedSet(id)&&!places.get(id).locked&&atPoint(id).every((v,i)=>(v-d.down[i])*(v-d.last[i])<=0)):[]);
    refreshStage();return;
  }
  if(d.grip){if(d.change)editStage(moves=>Object.assign(moveOf(moves,d.id),d.change));return;}
  if(!d.moved&&d.shift&&!d.token&&!d.edit&&!d.place){
    const ids=chosenIds();choose(ids.includes(d.id)?ids.filter(x=>x!==d.id):[...ids,d.id]);refreshStage();return;
  }
  if(d.token&&!d.moved){pickMember(d.id);return;}
  if(!insideStage(ev.clientX,ev.clientY)){
    if(!d.token&&!d.edit&&d.moved&&ev.clientY>=$('items').parentElement.getBoundingClientRect().top&&!isActor(member(d.id))){
      choose([d.id]);applyTool('remove');return;
    }
    refreshStage();return;
  }
  if(d.host&&d.moved){
    const dest=isActor(member(d.host))&&displayDistance(d.last,atPoint(d.host))<6?null:d.last;
    bindTo(d.id,d.host,dest);return;
  }
  if(d.group&&d.moved){
    editStage(moves=>{for(const id of d.group)if(!d.group.includes(places.get(id).parent))relocate(moves,id,atPoint(id).map((n,i)=>n+d.last[i]-d.from[i]));});
    return;
  }
  if(d.place || d.token){
    if(d.token && mode==='draw' && places.has(d.id) && !places.get(d.id).out){
      notify('这个角色或道具已在舞台上。拖动台上的标记即可画走位。');
      selected=d.id;toolsOpen=true;refreshStage();return;
    }
    setDown(d.id,d.last||d.down);return;
  }
  if(!d.moved){
    if(ev.altKey){const ids=candidatesAt(ev);if(ids.length)choose([ids[(ids.indexOf(selected)+1)%ids.length]]);refreshStage();return;}
    if(d.edit){nodeIndex=d.handle;for(const c of $('handles').children)c.setAttribute('fill',+c.dataset.handle===nodeIndex?'#ffb047':'white');return;}
    multi.clear();
    toolsOpen=selected!==d.id||!toolsOpen;
    selected=d.id;refreshStage();return;
  }
  if(d.edit) {
    editRoute(d.id,m=>{
      if(d.handle===0){m.at=d.last;m.origin=d.last;}else m.path[d.handle-1]=d.last;
    });
    showHandles();return;
  }
  if(places.get(d.id)?.parent){editStage(moves=>relocate(moves,d.id,d.last));return;}
  if(mode!=='draw'){setDown(d.id,d.last);return;}
  if(distance(d.last,d.points.at(-1))>0)d.points.push(d.last);
  if(routeLength(d.points)<3){refreshStage();return;}
  toolsOpen=false;
  editStage(moves=>{
    selected=d.id;
    moves[d.id]={origin:d.from,path:stageRoute(d.points,d.id).slice(1)};
  });
}
function pickMember(id){
  stopReplay();
  if(!members.has(id))return;
  toolsOpen=selected!==id||!toolsOpen;
  selected=toolsOpen?id:'';
  refreshStage();
}

