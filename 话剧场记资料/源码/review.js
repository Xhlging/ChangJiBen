// Sample the same SVG curves as playback. Actors in a parallel step share time.
function reviewStage(){
  const lists={初始预置:[],换景:[],撤场:[],排练提示:[]};
  let state=new Map();
  function add(key,i,j,message){
    lists[key].push('<button class="cardrow" data-review="'+i+'">'+(i+1)+' 句 · '+(j+1)+' 步　'+esc(message)+'</button>');
  }
  scene().lines.forEach((l,i)=>{
    const frames=framesFor(l,state,i);
    state=frames.at(-1)?.after||beginLine(state,l,i);
    for(const {step,before,after,j} of frames){
      const warnings=new Set(),actors=[],obstacles=[];
      let samples=1;
      for(const [id,m] of Object.entries(step.moves)){
        const e=member(id),p=after.get(id),old=before.get(id);
        if(!isActor(e)){
          if(!p||m.parent&&(!after.has(m.parent)||after.get(m.parent).out&&!p.out)||m.out&&(!old||old.out)&&!m.at)
            warnings.add('道具可用性 · '+e.name+' 或承载对象未在台上');
          if(m.at&&!m.parent&&old&&!old.out&&!m.path&&!isSet(e)&&!old.parent)
            warnings.add('道具可用性 · '+e.name+' 已在台上，请核对重复摆位');
          if(m.out)add('撤场',i,j,e.name);
          else if(isSet(e)&&(i>0||l.preset))add('换景',i,j,e.name+(m.path?' · 移动':' · 调整')+(p?' → '+p.end.map(Math.round).join(', '):''));
        }
      }
      for(const [id,p] of after){
        const e=member(id);
        if(!isActor(e)&&p.out&&p.parent)add('撤场',i,j,member(p.parent).name+' 带下 '+e.name);
        if(!isActor(e)&&!p.out&&!p.parent&&(isSet(e)||p.locked||furniture(e.name)))obstacles.push({e,p});
        if(!isActor(e)||p.out&&!p.path.length)continue;
        let path,length=0;
        if(p.path.length){
          path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',smoothPath(p.path));
          length=path.getTotalLength();samples=Math.max(samples,Math.min(3000,Math.ceil(length/4)));
        }
        actors.push({name:e.name,changed:!!step.moves[id],at:t=>{
          if(!path)return p.end;
          const v=path.getPointAtLength(t*length);return [v.x,v.y];
        }});
      }
      for(let k=0;k<=samples;k++){
        const points=actors.map(a=>a.at(k/samples));
        actors.forEach((a,n)=>{
          if(!a.changed)return;
          for(const {e,p} of obstacles){
            if(!containsObject(e,p,points[n]))continue;
            if(!e.pass&&!e.walk)warnings.add(a.name+' 可能穿越固定物「'+e.name+'」');
            const h=heightOf(e,p);
            if(h>0&&(e.walk||/台阶|斜坡/.test(e.name)))warnings.add(a.name+' 经过「'+e.name+'」，留意高差 '+h+' m');
          }
          actors.forEach((b,m)=>{
            if(m===n||m<n&&b.changed)return;
            if(displayDistance(points[n],points[m])<51)warnings.add(a.name+' 与 '+b.name+' 可能碰撞');
          });
        });
      }
      for(const w of warnings)add('排练提示',i,j,w);
    }
    if(!i)for(const [id,p] of (l.preset&&frames.length?frames[0].before:state))if(!p.out&&!isActor(member(id)))add('初始预置',0,0,member(id).name+' · '+(p.parent?member(p.parent).name+' 携带':p.end.map(Math.round).join(', ')));
  });
  for(const [id,p] of state)if(!p.out&&!isActor(member(id)))add('撤场',scene().lines.length-1,0,'场末待撤 · '+member(id).name);
  modal(scene().title+' · 场检','<p class="intro">坐标采用舞台图面单位。优先按首句动作前的预置列出。按动线抽样和角色图标范围提示，固定物按步末位置检查，仅供排练核对。</p>'+
    Object.entries(lists).map(([title,rows])=>'<h3>'+title+' · '+rows.length+'</h3>'+ (rows.join('')||'无记录')).join(''),'','wide');
  for(const b of document.querySelectorAll('[data-review]'))b.onclick=()=>{closeDialog();goTo(si,+b.dataset.review,true);$('sequence').open=true;};
}
