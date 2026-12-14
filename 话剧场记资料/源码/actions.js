// Collect a single edit outside the archive. Only performance actions enter the timeline.
function editStage(change,scope='line'){
  commit(()=>{
    const l=line(),moves={};
    change(moves);
    for(const id of Object.keys(moves))if(!Object.keys(moves[id]).length)delete moves[id];
    if(!Object.keys(moves).length)return;
    if(mode==='draw'){
      const steps=stepsOf(l);
      // Editor-only changes should not give every actor a new action when a layer is moved.
      if(Object.values(moves).every(m=>Object.keys(m).every(k=>['z','locked','size'].includes(k)))){
        for(const [id,m] of Object.entries(moves)){
          const step=steps.findLast(s=>s.moves[id]);
          if(step)Object.assign(step.moves[id],m);
          else Object.assign((l.preset??={})[id]??={},m);
        }
      }else steps.push({moves});
      l.steps=steps;
      indexMoves(l);
    }else updatePreset(l,formation(scene(),li-1),moves,li);
  },scope);
}
function editRoute(id,change){
  commit(()=>{
    const l=line();l.steps=stepsOf(l);
    const step=l.steps.findLast(s=>s.moves[id]?.path?.length);
    if(!step)return;
    change(step.moves[id]);
    if(!Object.keys(step.moves[id]).length)delete step.moves[id];
    indexMoves(l);
  });
}
function framesFor(l,initial,index){
  let before=beginLine(clonePositions(initial),l,index);
  return stepsOf(l).map((step,j)=>{
    const after=advance(clonePositions(before),step.moves,index);
    const events=[];
    for(const [id,e] of members){
      const old=before.get(id),p=after.get(id),m=step.moves[id];
      const from=old?.out?null:old?.parent,to=p?.parent;
      const carried=to&&!m&&(step.moves[to]||p.out||old&&distance(old.end,p.end)>0);
      if(!m&&!carried)continue;
      const person=x=>x&&isActor(member(x));
      const verb=p?.out?(to?'带下场':'撤场'):carried?'携带':isSet(e)?'换景':
        to&&to!==from?(person(to)?person(from)?'交接':'拿起':'放置'):from&&!to?'放下':to?'调整绑定':m?.path?'走位':m?.at?'摆位':'调整';
      const name=x=>member(x)?.name||'舞台';
      events.push({id,from,to,verb,text:e.name+' · '+verb+((from||to)?'（'+name(from)+' → '+(p?.out?'场外':name(to))+'）':'')});
    }
    const frame={before,after,step,j,events};before=after;return frame;
  });
}
let inspecting=false;
function renderSteps(){
  const frames=framesFor(line(),formation(scene(),li-1),li);
  $('actionCount').textContent='本句动作 · '+frames.length+' 步';
  const firstPath=frames.findIndex(f=>Object.values(f.step.moves).some(m=>m.path?.length));
  const limit=firstPath<0?frames.length:firstPath;
  const organize=limit?'<button class="prepareLink" data-seq="prepare">将前几步转为预置…</button>':'';
  $('actionList').innerHTML=organize+frames.map(({events,step,j})=>'<div class="stepRow"><button data-locate="'+j+'">'+(j+1)+'　'+esc([step.label,...events.map(e=>e.text)].filter(Boolean).join(' · '))+'</button>'+
    [['up','↑'],['down','↓'],['join','并行'],['split','拆开'],['edit','编辑'],['del','删除']].map(([k,v])=>'<button data-seq="'+k+'" data-i="'+j+'">'+v+'</button>').join('')+'</div>').join('')||'搭景和摆位只保存起点。切到“记走位”再记录动作。';
  $('actionList').onclick=safe(ev=>{
    const {locate,seq,i}=ev.target.dataset;
    if(locate!=null){
      stopReplay();mode='draw';choose(Object.keys(frames[locate].step.moves));refreshStage();
      inspecting=true;places=frames[locate].after;toolsOpen=false;$('objectTools').hidden=true;paintFloor();
      notify('查看第 '+(+locate+1)+' 步 · 点击舞台返回句末',['返回句末',refreshStage]);
      return;
    }
    if(!seq)return;
    if(seq==='prepare')return prepareDialog(frames,limit);
    const j=+i,steps=structuredClone(stepsOf(line())),step=steps[j],prev=steps[j-1];
    const save=()=>commit(()=>{line().steps=steps;indexMoves(line());});
    if(seq==='edit'){
      formBox('编辑第 '+(j+1)+' 步',field('动作说明','<input id="stepLabel" maxlength="200" value="'+esc(step.label)+'">')+
        Object.keys(step.moves).map(id=>'<label><input type="checkbox" checked data-keep="'+id+'"> '+esc(member(id).name)+'</label>').join(' ')+
        '<p>取消勾选可移除该对象的动作。</p>','保存',()=>{
          step.label=$('stepLabel').value;
          for(const c of document.querySelectorAll('[data-keep]:not(:checked)'))delete step.moves[c.dataset.keep];
          closeDialog();save();
        },'stepLabel');return;
    }
    if(seq==='join'){
      if(!prev)return notify('选择第二步或之后的步骤，与上一步并行。');
      if(Object.keys(step.moves).some(id=>prev.moves[id]))return notify('同一对象有两个动作，不能并行。');
      Object.assign(prev.moves,step.moves);prev.label=[prev.label,step.label].filter(Boolean).join(' · ').slice(0,200);
      steps.splice(j,1);
    }else if(seq==='split'){
      steps.splice(j,1,...Object.entries(step.moves).map(([id,m],i)=>({moves:{[id]:m},label:i?'':step.label})));
    }else if(seq==='del')steps.splice(j,1);
    else{
      const k=j+(seq==='up'?-1:1);if(!steps[k])return;
      [steps[j],steps[k]]=[steps[k],steps[j]];
    }
    save();
  });
}
function prepareDialog(frames,limit){
  const choices=frames.slice(0,limit).map(({j})=>'<option value="'+(j+1)+'">第 1 至 '+(j+1)+' 步</option>');
  formBox('整理本句预置',
    '<p class="intro">只选择演出开始前的准备操作。所选步骤的最终位置、朝向和绑定会成为本句起点，后续动作保留。可用 Ctrl + Z 撤销。</p>'+
    field('合并到预置的范围','<select id="prepareUntil">'+choices.join('')+'</select>')+
    '<div id="prepareSummary"></div><div id="prepareList"></div>',
    '转为预置',()=>{
      const count=+$('prepareUntil').value;
      commit(()=>{
        foldPreparation(scene(),li,count);
        resetSelection();mode=stepsOf(line()).length?'draw':'setup';
      });
      closeDialog();notify('已将前 '+count+' 步合为预置，可按 Ctrl + Z 撤销。');
    });
  const select=$('prepareUntil');
  select.value=String(limit);
  select.onchange=()=>{
    const n=+select.value;
    $('prepareSummary').textContent='合并 '+n+' 步，保留 '+(frames.length-n)+' 步'+(limit<frames.length?' · 动线及其之后的步骤受保护':'');
    $('prepareList').innerHTML=frames.slice(0,n).map(({step,events,j})=>'<p>'+pad(j+1)+'　'+esc([step.label,...events.map(e=>e.text)].filter(Boolean).join(' · '))+'</p>').join('');
  };
  select.onchange();
}
function propHistory(id){
  const e=member(id),rows=[];
  book.scenes.forEach((sc,s)=>{
    let state=new Map();
    sc.lines.forEach((l,i)=>{
      const frames=framesFor(l,state,i);
      state=frames.at(-1)?.after||beginLine(state,l,i);
      for(const f of frames)for(const a of f.events)if(a.id===id)rows.push('<button class="cardrow" data-s="'+s+'" data-l="'+i+'">'+esc(sc.title)+' · 第 '+(i+1)+' 句 / '+(f.j+1)+'　'+esc(a.text)+'</button>');
    });
  });
  modal(e.name+' · 跨场履历','<div class="stageMenu">'+propGroup(book,propBase(e)).map(x=>'<button data-instance="'+x.id+'">'+esc(x.name)+'</button>').join('')+'</div>'+(rows.join('')||'还没有动作。'));
  for(const b of $('modal').querySelectorAll('[data-instance]'))b.onclick=()=>propHistory(b.dataset.instance);
  for(const b of $('modal').querySelectorAll('[data-s]'))b.onclick=()=>{closeDialog();goTo(+b.dataset.s,+b.dataset.l,true);$('sequence').open=true;};
}
