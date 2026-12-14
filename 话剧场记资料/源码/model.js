const FORMAT='changjiben';
const palette=[
  ['#ffcb72','#955500'],['#87d6be','#166650'],['#aebafb','#505ea7'],['#f5a9a2','#a23e32'],
  ['#c3df85','#536f17'],['#b0d9fd','#235f90'],['#f7b9d9','#983366'],['#dcc0f6','#704593'],
  ['#ffac79','#a14113'],['#85dce1','#16646f']
];
const uid = prefix=>prefix+'_'+crypto.randomUUID().replaceAll('-','').slice(0,16);
const newBook = title=>({format:FORMAT,version:1,id:uid('b'),title,source:'',original:'',roster:[],scenes:[]});
const newScene = title=>({id:uid('s'),title,lines:[]});
const newLine = (text='',kind='text')=>({id:uid('l'),kind,text,who:[],note:'',flag:false,moves:{}});
const isActor=e=>e.kind==='actor';
const needsCheck=e=>e.proof?.via.endsWith('推断')===true;
const isSet=e=>e?.category==='scenery';
const furniture=name=>/(桌|椅子?|凳子?|沙发|柜子?|茶几|床|书架)(?: *[0-9]+)?$/.test(name);
const categoryOf=e=>isActor(e)?'actor':isSet(e)?'scenery':'prop';
function newMember(book,kind,name) {
  const index=book.roster.filter(e=>e.kind===kind).length;
  const item={id:uid(kind==='actor'?'a':'p'),kind,name,color:index%palette.length,proof:null};
  if(kind==='prop'&&furniture(name))Object.assign(item,{category:'scenery',support:true});
  book.roster.push(item);
  return item;
}
const propBase=e=>e.propBase||e.name;
function propGroup(b,name){
  return b.roster.filter(e=>!isActor(e)&&keyOf(propBase(e))===keyOf(name));
}
// Keep existing IDs and movement data. Only unused copies can be removed in bulk.
function setPropCount(b,group,name,count){
  if(!Number.isInteger(count)||count<1||count>999)throw Error('道具数量请填写 1 到 999 的整数。');
  const groupIds=new Set(group.map(e=>e.id));
  const outside=b.roster.filter(e=>!isActor(e)&&!groupIds.has(e.id));
  const used=new Set(b.scenes.flatMap(s=>s.lines.flatMap(stageIds)));
  for(const p of b.plans||[])for(const id of Object.keys(p.moves))used.add(id);
  const remove=group.slice().reverse().filter(e=>!used.has(e.id)).slice(0,Math.max(0,group.length-count));
  if(group.length-remove.length>count)throw Error('已有 '+group.filter(e=>used.has(e.id)).length+' 件记录了摆位或动线。请保留这些道具，或在名单中单独移除。');
  const keep=group.filter(e=>!remove.includes(e));
  const names=new Set(outside.flatMap(e=>[keyOf(e.name),keyOf(propBase(e))]));
  if(names.has(keyOf(name)))throw Error('已有同名道具，请修改该道具的数量。');
  const labels=Array.from({length:count},(_,i)=>count===1?name:name+' '+(i+1));
  if(labels.some(n=>names.has(keyOf(n))))throw Error('编号与已有道具重名，请先修改名称。');
  b.roster=b.roster.filter(e=>!remove.includes(e));
  const added=[];
  for(let i=0;i<count;i++){
    const e=keep[i]||newMember(b,'prop',name);
    if(!keep[i]){
      if(keep[0]){
        Object.assign(e,structuredClone(keep[0]),{id:e.id});
        if(!isSet(keep[0]))e.category='prop';
        if(keep[0].aliases)e.aliases=[...keep[0].aliases];
      }
      added.push(e);
    }
    e.name=labels[i];
    if(count>1)e.propBase=name;else delete e.propBase;
  }
  if(added.length&&keep.length){
    b.roster.splice(-added.length);
    b.roster.splice(b.roster.indexOf(keep.at(-1))+1,0,...added);
  }
  return added;
}
function ensureSceneIfEmpty(book) {
  if(!book.scenes.length) book.scenes.push(newScene('第一场'));
  for (const sc of book.scenes) if(!sc.lines.length) sc.lines.push(newLine('开场','direction'));
}
function symbolFor(item,roster) {
  if(!isActor(item)) return item.name.slice(0,5);
  const chars=Array.from(item.name);
  const short=name=>name.length===2 && /[长师员警官生姐哥妈爸爷奶]$/.test(name) && !/^(爷爷|奶奶|妈妈|爸爸)/.test(name)?name[0]:Array.from(name).at(-1);
  const symbol=short(item.name);
  const peers=roster.filter(e=>isActor(e)&&short(e.name)===symbol);
  if(peers.length<=1)return symbol;
  // Prefer a unique two-character badge even when names end with the same two letters.
  for(const pair of [chars.slice(-2),[chars[0],chars.at(-1)]]){
    const label=pair.join('');
    if(!peers.some(e=>e.id!==item.id&&[Array.from(e.name).slice(-2).join(''),Array.from(e.name)[0]+Array.from(e.name).at(-1)].includes(label)))return label;
  }
  return String(peers.findIndex(e=>e.id===item.id)+1);
}
function membersInScene(book,sc) {
  const names=new Set(sc.lines.flatMap(l=>l.who));
  const body=sc.lines.filter(l=>l.kind!=='line').map(l=>l.text).join('\n');
  return book.roster.filter(e=>isActor(e) && (names.has(e.id)||[e.name,...e.aliases||[]].some(n=>body.includes(n))));
}
function removeMember(book,id,replaceWith=null) {
  if (replaceWith && book.scenes.some(sc=>sc.lines.some(l=>(l.moves[id]||l.preset?.[id])&&(l.moves[replaceWith]||l.preset?.[replaceWith])))) {
    throw Error('这两项在同一句里都有走位或摆位，请先处理重复的记录。');
  }
  const item=book.roster.find(e=>e.id===id);
  for (const sc of book.scenes) for (const l of sc.lines) {
    if(l.who.includes(id)) {
      if(!replaceWith && l.who.length===1) {l.text=item.name+'：'+l.text;l.kind='text';}
      l.who=[...new Set(l.who.map(i=>i===id?replaceWith:i).filter(Boolean))];
    }
    if(l.preset){
      remap(l.preset);
      if(!Object.keys(l.preset).length)delete l.preset;
    }
    for(const step of stepsOf(l))remap(step.moves);
    if(l.steps)indexMoves(l);
  }
  function remap(moves){
    for(const m of Object.values(moves))if(m.parent===id)m.parent=replaceWith;
    if(moves[id]){
      if(replaceWith)moves[replaceWith]=moves[id];
      delete moves[id];
    }
    for(const [key,m] of Object.entries(moves)){
      const seen=new Set([key]);
      for(let x=m.parent;x;x=moves[x]?.parent){
        if(seen.has(x)){m.parent=null;break;}
        seen.add(x);
      }
    }
  }
  for(const p of book.plans||[])remap(p.moves);
  book.roster=book.roster.filter(e=>e.id!==id);
}

function splitSceneAt(book,si,li,title) {
  const sc=book.scenes[si];
  if(!li){sc.title=title;return;}
  // Carry the starting picture across a cut without inventing a performance step.
  const initial=formation(sc,li,true),newPart=newScene(title);
  newPart.lines=sc.lines.splice(li);
  const first=newPart.lines[0];
  delete first.preset;
  savePositions(first,new Map(),initial,initial.keys());
  book.scenes.splice(si+1,0,newPart);
}

// Stage coordinates are drawing units. Each line stores only its own changes.
// origin is a fallback for a route whose earlier placement has since been removed.
function carriedPoint(pos,parent,offset){
  const a=(parent.angle-180)*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [pos[0]+offset[0]*c-offset[1]*s,pos[1]+offset[0]*s+offset[1]*c];
}
// New offsets use undistorted display units. Legacy offsets remain in drawing coordinates.
function bindingPoint(pos,parent,child){
  if(!child.basis)return carriedPoint(pos,parent,child.offset);
  const {ratio,scale,outer}=child.basis;
  const factors=(parent.size||scale).map((v,i)=>v/scale[i]);
  const vec=child.offset.map((n,i)=>outer?n:n*factors[i]);
  const rotated=child.fixed?vec:carriedPoint([0,0],parent,vec);
  return rotated.map((n,i)=>pos[i]+n*(i?1:ratio)*(outer?factors[i]:1));
}
// v1 lines are single simultaneous steps. moves remains an index for search and older tools.
function stepsOf(l){return l.steps??(Object.keys(l.moves).length?[{moves:l.moves}]:[]);}
function indexMoves(l){
  l.steps=l.steps.filter(step=>Object.keys(step.moves).length);
  l.moves={};
  for(const step of l.steps)for(const [id,m] of Object.entries(step.moves)){
    const old=l.moves[id]||{};
    l.moves[id]={...(old.out?{}:old),...m};
    if(m.at&&!m.path){delete l.moves[id].path;delete l.moves[id].origin;}
  }
}
function advance(positions,moves,i,retain=false){
    for(const [id,p] of positions){
      if(p.out)positions.delete(id);
      else if(!retain){p.start=p.end;p.path=[];}
    }
    for(const [id,m] of Object.entries(moves)){
      const old=positions.get(id),start=m.at||old?.end||m.origin;
      if(!start)continue;
      const path=m.path?.length?[start,...m.path]:[];
      const keep=retain&&!m.at&&!m.path&&old?.path.length;
      const next={...old,...m,start:keep?old.start:start,end:path.at(-1)||start,path:keep?old.path:path,angle:m.angle??old?.angle??180,out:!!m.out,last:i,
        parent:m.parent!==undefined?m.parent:m.at||m.path?null:old?.parent};
      if(m.parent&&!m.basis){delete next.basis;delete next.fixed;}
      positions.set(id,next);
    }
    const done=new Set(),busy=new Set();
    function follow(id,p){
      if(done.has(id)||!p.parent)return;
      const parent=positions.get(p.parent);
      if(!parent||busy.has(p.parent)||busy.size>60){p.parent=null;return;}
      busy.add(id);follow(p.parent,parent);busy.delete(id);
      p.start=bindingPoint(parent.start,parent,p);
      p.end=bindingPoint(parent.end,parent,p);
      p.path=[];p.out=p.out||parent.out;done.add(id);
    }
    for(const [id,p] of positions)follow(id,p);
    return positions;
}
// A preset is a single map of edits made before this cue. It never has paths or a duration.
// Do not freeze unrelated actors when one object is adjusted later in the scene.
function beginLine(positions,l,index){
  advance(positions,l.preset||{},index);
  for(const [id,p] of positions)if(p.out)positions.delete(id);
  return positions;
}
function formation(sc,index,atStart=false){
  const positions=new Map();
  for(let i=0;i<=index;i++){
    const l=sc.lines[i],steps=stepsOf(l);
    if(l.preset||!steps.length||atStart&&i===index)beginLine(positions,l,i);
    if(atStart&&i===index)break;
    steps.forEach((step,j)=>advance(positions,step.moves,i,j>0));
  }
  return positions;
}
function savePositions(l,previous,state,ids){
  const preset=l.preset??={};
  for(const id of ids){
    const p=state.get(id),old=previous.get(id);
    if(!p||p.out){
      if(old&&!old.out)preset[id]={out:true};
      else delete preset[id];
      continue;
    }
    const m={at:[clamp(p.end[0],0,960),clamp(p.end[1],0,540)],angle:p.angle,parent:p.parent||null};
    if(p.parent){
      m.offset=p.offset;
      if(p.basis){m.basis=p.basis;m.fixed=!!p.fixed;}
    }
    for(const k of ['size','z','locked','design'])if(p[k]!==undefined)m[k]=p[k];
    preset[id]=m;
  }
  if(!Object.keys(preset).length)delete l.preset;
}
function updatePreset(l,previous,patch,index){
  const preset=l.preset??={};
  // Resolve removals while bindings are intact. A carried object leaves with its parent.
  if(Object.values(patch).some(m=>m.out)){
    const state=beginLine(clonePositions(previous),l,index);
    advance(state,patch,index);
    const removed=[...state].filter(([,p])=>p.out).map(([id])=>id);
    savePositions(l,previous,state,removed);
  }
  for(const [id,m] of Object.entries(patch)){
    if(m.out)continue;
    const prior=preset[id];
    const next={...(prior?.out?{}:prior),...m};
    if(m.at&&!m.parent||m.parent===null){
      next.parent=null;
      for(const k of ['offset','basis','fixed'])delete next[k];
    }
    preset[id]=next;
  }
  if(Object.keys(preset).length)l.preset=preset;else delete l.preset;
}
function foldPreparation(sc,index,count){
  const l=sc.lines[index],steps=stepsOf(l),previous=formation(sc,index-1);
  if(!Number.isInteger(count)||count<1||count>steps.length)throw Error('请选择要整理的步骤。');
  const state=beginLine(clonePositions(previous),l,index),touched=new Set();
  for(const {moves} of steps.slice(0,count)){
    if(Object.values(moves).some(m=>m.path?.length))throw Error('所选步骤包含动线，请保留走位。');
    advance(state,moves,index);
    for(const id of Object.keys(moves))touched.add(id);
    for(const [id,p] of state)if(p.out)touched.add(id);
  }
  savePositions(l,previous,state,touched);
  l.steps=steps.slice(count);
  indexMoves(l);
}
const clonePositions=map=>new Map([...map].map(([id,p])=>[id,{...p}]));
const stageIds=l=>[...new Set([...Object.keys(l.preset||{}),...Object.keys(l.moves)])];
function hasRecord(line){
  return !!(line.flag || line.note || Object.keys(line.moves).length);
}
function routeCount(line){
  return stepsOf(line).flatMap(step=>Object.values(step.moves)).filter(m=>m.path?.length).length;
}
function routeLength(points) {
  let len=0;
  for(let i=1;i<points.length;i++)len+=distance(points[i-1],points[i]);
  return len;
}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function simplify(points,tolerance=5){
  if(points.length<3) return points;
  const marked=new Set([0,points.length-1]), stack=[[0,points.length-1]];
  while(stack.length){
    const [from,to]=stack.pop(), a=points[from],b=points[to],dx=b[0]-a[0],dy=b[1]-a[1];
    let far=0,max=tolerance;
    for(let i=from+1;i<to;i++){
      const x=points[i][0]-a[0],y=points[i][1]-a[1];
      const t=clamp((x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
      const d=Math.hypot(x-dx*t,y-dy*t);
      if (d>max){far=i;max=d;}
    }
    if(far){marked.add(far);stack.push([from,far],[far,to]);}
  }
  return points.filter((p,i)=>marked.has(i));
}

function validateBook(b) {
  const check = v=>{if(!v)throw Error('场记存档的格式或关联数据有误，已保留原项目。');};
  const obj=o=>o && typeof o==='object' && !Array.isArray(o);
  const str=(s,n=2500000)=>typeof s==='string' && s.length<=n;
  const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&p[0]>=0&&p[0]<=960&&p[1]>=0&&p[1]<=540;
  const ids=new Set();
  const id=(s,prefix)=>{
    check(str(s,45)&&s.startsWith(prefix+'_')&&/^[a-z]_[a-zA-Z0-9_-]+$/.test(s)&&!ids.has(s));
    ids.add(s);
  };
  check(obj(b)&&b.format===FORMAT&&b.version===1&&str(b.title,400)&&b.title.trim()&&str(b.source,500)&&str(b.original));
  if(b.ratio!==undefined)check(Number.isFinite(b.ratio)&&b.ratio>=.5&&b.ratio<=4);
  if(b.metric){
    const {w,d,g}=b.metric;
    check([w,d,g].every(n=>Number.isFinite(n)&&n>0&&n<=10000)&&w/d>=.5&&w/d<=4&&Math.max(w,d)/g<=200);
  }
  id(b.id,'b');
  check(Array.isArray(b.roster)&&Array.isArray(b.scenes)&&b.scenes.length);
  const roster=new Map();
  for(const e of b.roster){
    check(obj(e)&&['actor','prop'].includes(e.kind)&&str(e.name,100)&&e.name.trim());
    id(e.id,isActor(e)?'a':'p');
    check(Number.isInteger(e.color)&&palette[e.color]);
    if(e.size!==undefined)check(Array.isArray(e.size)&&e.size.length===2&&e.size.every(n=>Number.isFinite(n)&&n>=.01&&n<=100));
    if(e.propBase!==undefined)check(!isActor(e)&&str(e.propBase,96)&&e.propBase.trim());
    if(e.proof)check(obj(e.proof)&&str(e.proof.via,100)&&str(e.proof.text,2000)&&str(e.proof.line,50));
    if(e.aliases!==undefined)check(Array.isArray(e.aliases)&&e.aliases.every(a=>str(a,100)&&a.trim()));
    if(e.category!==undefined)check(!isActor(e)&&['prop','scenery'].includes(e.category));
    if(e.height!==undefined)check(Number.isFinite(e.height)&&e.height>=0);
    for(const k of ['support','walk','pass'])if(e[k]!==undefined)check(typeof e[k]==='boolean');
    roster.set(e.id,e);
  }
  if(b.plans!==undefined)check(Array.isArray(b.plans)&&b.plans.every(p=>obj(p)&&str(p.name,100)&&obj(p.moves)));
  for(const s of b.scenes){
    check(obj(s)&&str(s.title,500)&&Array.isArray(s.lines)&&s.lines.length);
    id(s.id,'s');
    for (const l of s.lines) {
      check(obj(l)&&str(l.text)&&str(l.note)&&typeof l.flag==='boolean'&&['line','direction','text'].includes(l.kind));
      id(l.id,'l');
      check(Array.isArray(l.who)&&l.who.every(i=>roster.get(i)?.kind==='actor')&&obj(l.moves));
      if(l.duration!==undefined)check(Number.isFinite(l.duration)&&l.duration>=.1&&l.duration<=3600);
      checkMoves(l.moves);
      if(l.preset!==undefined){
        check(obj(l.preset));checkMoves(l.preset);
        for(const m of Object.values(l.preset))check(m.path===undefined&&m.origin===undefined);
      }
      if(l.steps!==undefined){
        check(Array.isArray(l.steps));
        for(const step of l.steps){
          check(obj(step)&&obj(step.moves)&&str(step.label??'',200));
          checkMoves(step.moves);
        }
        indexMoves(l);
      }
    }
  }
  for(const plan of b.plans||[]){
    checkMoves(plan.moves);
    for(const [key,m] of Object.entries(plan.moves))check(!isActor(roster.get(key))&&point(m.at));
  }
  function checkMoves(moves){
      for(const [i,m] of Object.entries(moves)) {
        check(roster.has(i)&&obj(m));
        if(m.design)checkDesign(m.design);
        if(m.at!==undefined)check(point(m.at));
        if(m.origin!==undefined)check(point(m.origin));
        if(m.path!==undefined)check(Array.isArray(m.path)&&m.path.every(point)&&point(m.origin));
        if(m.angle!==undefined)check(Number.isFinite(m.angle));
        if(m.parent!=null)check(roster.has(m.parent)&&m.parent!==i&&roster.get(i).kind==='prop'&&Array.isArray(m.offset)&&m.offset.length===2&&m.offset.every(n=>Number.isFinite(n)&&Math.abs(n)<=10000));
        if(m.size!==undefined)check(Array.isArray(m.size)&&m.size.length===2&&m.size.every(n=>Number.isFinite(n)&&n>=.01&&n<=100));
        if(m.basis)check(Number.isFinite(m.basis.ratio)&&m.basis.ratio>0&&Array.isArray(m.basis.scale)&&m.basis.scale.length===2&&m.basis.scale.every(n=>Number.isFinite(n)&&n>0));
        if(m.fixed!==undefined)check(typeof m.fixed==='boolean');
        if(m.z!==undefined)check(Number.isFinite(m.z));
        if(m.locked!==undefined)check(typeof m.locked==='boolean');
        if(m.out!==undefined)check(typeof m.out==='boolean');
      }
  }
  for(const e of b.roster){
    if(e.image!==undefined)check(str(e.image,1500000)&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(e.image));
    if(e.design)checkDesign(e.design);
  }
  function checkDesign(d){
    check(obj(d)&&str(d.type,30)&&[d.fill,d.edge].every(c=>/^#[0-9a-f]{6}$/i.test(c))&&Number.isFinite(d.alpha)&&d.alpha>=0&&d.alpha<=1&&Number.isFinite(d.height)&&d.height>=0&&str(d.points,3000)&&/^[0-9., -]*$/.test(d.points));
  }
  return b;
}
