let playback=null,followCue=false;
const speeds=[.5,1,1.5,2,4];
const speedOptions=()=>speeds.map(s=>'<option value="'+s+'" '+(s===1?'selected':'')+'>'+s+'×</option>').join('');
function previewDialog(){
  const total=scene().lines.length;
  formBox('预览 · '+scene().title,
    '<label><input id="followCue" type="checkbox" '+(followCue?'checked':'')+'> 跟词预览 · 前进一句时自动回放</label>'+
    field('本句时长（秒，留空按台词和路程估算）','<input type="number" id="seconds" step="0.1" value="'+(line().duration||'')+'">')+
    '<div class="dimensions">'+field('起始句','<input type="number" id="rangeStart" value="'+(li+1)+'">')+
    field('结束句','<input type="number" id="rangeEnd" value="'+total+'">')+field('速度','<select id="rate">'+speedOptions()+'</select>')+'</div>'+
    '<div class="stageMenu"><label><input type="checkbox" id="repeatCue"> 片段循环</label><label><input type="checkbox" id="skipCue"> 跳过无动作</label><label><input type="checkbox" id="scrollCue" checked> 跟随台本</label></div>',
    '播放片段',()=>start('range'),null,button('saveCue','仅保存设置')+button('allCue','整场播放'));
  function start(kind){
    const duration=$('seconds').value===''?undefined:$('seconds').valueAsNumber;
    if(duration!==undefined&&!(duration>=.1&&duration<=3600))throw Error('时长范围为 0.1 至 3600 秒。');
    const a=kind==='all'?0:$('rangeStart').valueAsNumber-1,b=kind==='all'?total-1:$('rangeEnd').valueAsNumber-1;
    const list=scene().lines.flatMap((l,i)=>i>=a&&i<=b&&(!$('skipCue').checked||stepsOf(l).length)?[i]:[]);
    if(kind!=='save'&&(!scene().lines[a]||!scene().lines[b]||!list.length))throw Error('请选择包含可播放台词的有效区间。');
    const opts={continuous:true,loop:$('repeatCue').checked,scroll:$('scrollCue').checked,rate:+$('rate').value};
    followCue=$('followCue').checked;
    $('preview').textContent=followCue?'跟词中':'预览';
    closeDialog();
    if(duration!==line().duration)commit(()=>{if(duration)line().duration=duration;else delete line().duration;});
    if(kind!=='save')beginPreview(list,opts);
  }
  $('allCue').onclick=safe(()=>start('all'));$('saveCue').onclick=safe(()=>start('save'));
}
function stopReplay(){
  if(!playback)return;
  const run=playback;
  cancelAnimationFrame(replay);replay=0;playback=null;
  mode=originalMode;
  $('transport').hidden=true;
  document.body.classList.remove('projecting','cinema');
  if(run.full&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  if(run.continuous){
    li=run.home;filter=run.filter;toggleExpand(run.expanded);renderAll(true);
  }else refreshStage();
}
function playLine(){
  if(playback){stopReplay();return;}
  if(stepsOf(line()).length)beginPreview([li],{rate:1});
  else notify('本句没有动作。');
}
function pausePreview(){
  if(!playback)return;
  playback.paused=!playback.paused;
  $('pauseCue').textContent=playback.paused?'继续':'暂停';
}
function jumpPreview(delta){
  const r=playback;if(!r)return;
  r.elapsed=0;r.index=clamp(r.index+delta,0,r.list.length-1);r.loaded=-1;
}
function beginPreview(list,opts){
  cancelDrag();resetSelection();originalMode=mode;mode='draw';
  const r=playback={...opts,list,home:li,expanded,filter,index:0,elapsed:0,last:performance.now()};
  if(r.continuous){
    filter='';renderLines();
    document.body.classList.add('projecting');
    $('transport').hidden=false;$('speed').innerHTML=speedOptions();$('speed').value=String(r.rate);
    $('speed').onchange=()=>r.rate=+$('speed').value;
    $('pauseCue').textContent='暂停';$('pauseCue').onclick=pausePreview;
    $('backCue').onclick=()=>jumpPreview(-1);$('forwardCue').onclick=()=>jumpPreview(1);
    $('exitCue').onclick=stopReplay;
    $('progress').oninput=()=>{
      const v=Math.min(list.length-.00001,+$('progress').value*list.length/1000);
      r.index=Math.floor(v);r.loaded=-1;r.seek=v-r.index;
    };
    $('cinema').textContent='全屏';
    $('cinema').onclick=()=>{
      r.full=!r.full;
      document.body.classList.toggle('cinema',r.full);toggleExpand(r.full||r.expanded);
      $('cinema').textContent=r.full?'还原':'全屏';
      if(r.full)document.documentElement.requestFullscreen?.().catch(()=>{});
      else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    };
  }
  function loadCue(){
    r.loaded=r.index;
    const old=li;li=list[r.index];
    $('row'+old)?.removeAttribute('data-active');$('row'+li)?.setAttribute('data-active','');
    if(r.scroll)revealLine(false);
    $('focusText').textContent=pad(li+1)+'　'+lineText(line());
    $('cueIndex').textContent=(li+1)+' / '+scene().lines.length;
    r.frames=framesFor(line(),formation(scene(),li-1),li);
    r.idle=!r.frames.length;
    if(r.idle)r.frames=[{after:formation(scene(),li),before:new Map(),step:{moves:{}}}];
    let duration=0;
    for(const f of r.frames){
      f.start=duration;
      duration+=Math.max(420,...Object.values(f.step.moves).map(m=>m.path?clamp(routeLength([m.origin,...m.path])*5,900,5000):420));
      f.end=duration;
    }
    r.units=duration;r.duration=line().duration?line().duration*1000:Math.max(duration,r.continuous?clamp(line().text.length*190,850,15000):1000);
    r.elapsed=(r.seek||0)*r.duration;r.seek=0;r.current=null;
    $('play').innerHTML=icons.Square+' 停止回放';
    $('objectTools').hidden=$('emptyFloor').hidden=true;
    $('modeLabel').hidden=false;
  }
  function tick(now){
    if(playback!==r)return;
    if(r.loaded!==r.index)loadCue();
    if(!r.paused)r.elapsed+=Math.max(0,now-r.last)*r.rate;
    r.last=now;
    const t=Math.min(1,r.elapsed/r.duration),unit=t*r.units;
    const f=r.frames.find(f=>unit<f.end)||r.frames.at(-1);
    if(r.current!==f){
      r.current=f;places=f.after;paintFloor();
      $('modeLabel').textContent='第 '+(li+1)+' 句'+(r.idle?'':' · '+(r.frames.indexOf(f)+1)+' / '+r.frames.length+' 步');
      f.runs=[];
      for(const [id,m] of Object.entries(f.step.moves)){
        const p=places.get(id),path=$('path-'+id),old=f.before.get(id);
        if(!p||!$('obj-'+id))continue;
        if(path)f.runs.push({id,path,length:path.getTotalLength()});
        else if(old&&!old.out&&m.at)f.runs.push({id,a:old.end,b:p.end});
      }
    }
    const u=clamp((unit-f.start)/(f.end-f.start),0,1);
    for(const run of f.runs){
      const p=run.path?.getPointAtLength(run.length*u);
      followVisual(run.id,p?[p.x,p.y]:run.a.map((a,i)=>a+(run.b[i]-a)*u));
    }
    $('progress').value=1000*(r.index+t)/list.length;
    if(t>=1&&!r.paused){
      if(++r.index===list.length){if(!r.loop){stopReplay();return;}r.index=0;}
      r.loaded=-1;
    }
    replay=requestAnimationFrame(tick);
  }
  tick(r.last);
}
