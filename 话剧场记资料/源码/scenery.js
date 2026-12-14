const templates={
  地毯:[520,280,0],幕布:[720,18,4],墙:[320,14,3],门:[85,15,2],窗:[120,15,1],
  桌子:[148,72,.75],座椅:[62,54,.45],沙发:[200,65,.45],柜子:[135,55,1.4],
  平台:[230,140,.6],小高地:[190,140,.35],台阶:[110,75,.6],斜坡:[155,80,.6],
  矩形:[150,100,0],椭圆:[130,95,0],三角形:[140,100,0],多边形:[160,140,0],图片:[160,100,0]
};
const heightOf=(e,p)=>p.design?.height??e.height??e.design?.height??0;
function sceneryArt(e,p,active){
  const d=p.design||e.design,t=d.type;
  let shape='<rect x="-50" y="-50" width="100" height="100" rx="2"/>';
  if(t==='椭圆')shape='<circle r="50"/>';
  if(t==='三角形'||t==='多边形')shape='<polygon points="'+(t==='三角形'?'0,-50 50,50 -50,50':esc(d.points))+'"/>';
  if(t==='图片')shape='<image href="'+esc(e.image)+'" x="-50" y="-50" width="100" height="100" preserveAspectRatio="none"/>';
  const lines={台阶:'M-50 -25H50M-50 0H50M-50 25H50',斜坡:'M0 38V-38M-12 -18L0 -38L12 -18',窗:'M-50 0H50M0 -50V50',门:'M-50 50L50 -50',座椅:'M-48 -32H48',沙发:'M-40 50V-30H40V50M0 -30V50',桌子:'M-44 -39H44V39H-44Z',柜子:'M0 -50V50',幕布:'M-50 0'+ 'q5 -70 10 0t10 0'.repeat(5)};
  if(Object.hasOwn(lines,t))shape+='<path d="'+lines[t]+'" fill="none"/>';
  return '<g fill="'+esc(d.fill)+'" opacity="'+d.alpha+'" stroke="'+(active?'#ffd17a':esc(d.edge))+'" stroke-width="1.4">'+shape+'</g>';
}
function designDialog(id){
  const e=member(id),p=places.get(id),d=p?.design||e?.design;
  const type=d?.type||(!e?'地毯':shapeOf(e.name)==='table'?'桌子':shapeOf(e.name)==='seat'?'座椅':'矩形');
  const unit=book.metric?'m':'图面单位',factor=book.metric?book.metric.d/365:1;
  const input=(key,label,v,t='number')=>field(label,'<input type="'+t+'" id="'+key+'" value="'+esc(v)+'" step="any">');
  formBox(id?'编辑布景 · 当前句起':'新建布景 · 放在舞台中央',
    field('类型','<select id="template">'+Object.keys(templates).map(k=>'<option '+(k===type?'selected':'')+'>'+k+'</option>').join('')+'</select>')+
    input('setName','名称（全剧）',e?.name||type,'text')+
    '<div class="dimensions">'+input('sw','宽 '+unit,0)+input('sd','深 '+unit,0)+input('sh','高 m',0)+
    input('sa','旋转 °',(p?.angle??180)-180)+input('so','不透明度 %',Math.round((d?.alpha??.85)*100))+input('sf','填色',d?.fill||'#627d76','color')+input('se','边框',d?.edge||'#c1d4c6','color')+'</div>'+
    input('vertices','顶点 x,y（-50 到 50，空格分隔）',d?.points||'-50,-50 50,-50 50,0 0,50 -50,20','text')+
    field('本机图片（全剧，PNG、JPEG 或 WebP，≤ 1 MB）','<input type="file" id="artFile" accept="image/png,image/jpeg,image/webp">')+
    '<div class="stageMenu">'+['可穿过','可站立','可承载'].map((n,i)=>'<label><input type="checkbox" id="sp'+i+'">'+n+'</label>').join('')+'</div>',
    '应用',async()=>{
      const name=$('setName').value.trim(),type=$('template').value;
      if(!name||name.length>96||book.roster.some(x=>x.id!==id&&!isActor(x)&&[x.name,propBase(x)].includes(name)))throw Error('请填写不重复的名称（最多 96 字）。');
      const [w,h,height,a,o]=['sw','sd','sh','sa','so'].map(k=>$(k).valueAsNumber);
      const size=[w,h].map(n=>n/factor/100);
      if(!size.every(n=>n>=.01&&n<=100)||!(height>=0&&o>=0&&o<=100&&Number.isFinite(a)))throw Error('请检查尺寸、高度、角度和透明度。');
      const points=$('vertices').value.trim().replace(/\s+/g,' ');
      if(points.length>3000||points.split(' ').length<3||!points.split(' ').every(v=>/^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(v)&&v.split(',').every(x=>Math.abs(x)<=50)))throw Error('请填写至少三个有效顶点。');
      const design={type,height,points,alpha:o/100,fill:$('sf').value,edge:$('se').value};
      const attrs={pass:$('sp0').checked,walk:$('sp1').checked,support:$('sp2').checked};
      let image=e?.image;
      const file=$('artFile').files[0];
      if(type==='图片'&&file){
        if(file.size>1048576||!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('请选择 1 MB 内的 PNG、JPEG 或 WebP。');
        image=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});
        const img=new Image();img.src=image;await img.decode();
        if(!$('artFile')||$('artFile').files[0]!==file)return;
      }
      if(type==='图片'&&!image)throw Error('请选择本机图片。');
      closeDialog();editStage(patch=>{
        const item=e||newMember(book,'prop',name);
        if(item.name!==name)delete item.propBase;
        Object.assign(item,attrs,{name,category:'scenery',image});
        if(!e)Object.assign(item,{size,design});
        Object.assign(moveOf(patch,item.id),{size,angle:180+a,design},id?{}:{at:[480,250]});
        mode='build';choose([item.id]);
      },'book');
    },'setName');
  function defaults(initial){
    const t=$('template').value,base=templates[t];
    if(!id)$('setName').value=t;
    const dims=id&&initial?sizeOf(id).map((n,i)=>n*(d?100:base[i])):base;
    $('sw').value=+(dims[0]*factor).toFixed(5);$('sd').value=+(dims[1]*factor).toFixed(5);
    $('sh').value=id&&initial?heightOf(e,p):base[2];
    $('vertices').closest('label').hidden=t!=='多边形';$('artFile').closest('label').hidden=t!=='图片';
    const walk=/地毯|平台|高地|台阶|斜坡/.test(t);
    $('sp0').checked=e?.pass??(walk||t==='门');$('sp1').checked=e?.walk??walk;$('sp2').checked=e?.support??(walk||/桌|椅|沙发|柜/.test(t));
  }
  $('template').onchange=()=>defaults(false);defaults(true);
}
function captureSet(map){
  const moves={};
  for(const [id,p] of map)if(isSet(member(id))&&!p.out){
    moves[id]={at:bounded(p.end),angle:p.angle,parent:null};
    for(const k of ['size','design','z','locked'])if(p[k]!=null)moves[id][k]=structuredClone(p[k]);
  }
  return moves;
}
function planDialog(){
  const plans=book.plans||[];
  modal('布景方案 · 全剧共享','<p class="intro">在目标台词应用，场内后续台词继承。初始布景取本场首句。名称、图片与通行属性由全剧共用。</p>'+
    field('应用到本场第几句','<input id="cue" type="number" value="'+(li+1)+'">')+
    '<div class="stageMenu"><label><input id="asCue" type="checkbox" '+(mode==='draw'?'checked':'')+'> 记为换景动作</label><label><input id="travel" type="checkbox"> 保留移动路线</label></div>'+
    '<p class="intro">不勾选时只更新目标句的预置。</p>'+
    plans.map((p,i)=>'<div class="stageMenu"><b>'+esc(p.name)+'</b><button data-use="'+i+'">应用</button><button data-copy="'+i+'">复制</button><button data-del="'+i+'">删除</button></div>').join(''),
    button('restoreSet','恢复初始布景')+button('saveSet','保存当前方案',null,'green'));
  function save(moves){
    promptName('保存方案','名称','方案 '+(plans.length+1),name=>{
      closeDialog();commit(()=>{(book.plans??=[]).push({name,moves:structuredClone(moves)});},'book');
    });
  }
  $('travel').onchange=()=>{if($('travel').checked)$('asCue').checked=true;};
  $('asCue').onchange=()=>{if(!$('asCue').checked)$('travel').checked=false;};
  function apply(moves){
    const index=$('cue').valueAsNumber-1,travel=$('travel').checked,record=$('asCue').checked;
    if(!scene().lines[index])throw Error('请填写有效句号。');
    closeDialog();goTo(si,index,true);switchMode(record?'draw':'build');
    editStage(patch=>{
      for(const e of book.roster.filter(isSet)){
        const m=structuredClone(moves[e.id]),old=places.get(e.id);
        if(!m){if(onFloor(e.id))moveOf(patch,e.id).out=true;continue;}
        if(travel&&onFloor(e.id)&&distance(old.end,m.at)>1){
          m.path=[m.at];m.at=m.origin=old.end;
        }
        patch[e.id]=m;
      }
      resetSelection();
    });
  }
  $('saveSet').onclick=()=>save(captureSet(places));
  $('restoreSet').onclick=safe(()=>apply(captureSet(formation(scene(),0,!!scene().lines[0].preset))));
  for(const b of $('modal').querySelectorAll('[data-use]'))b.onclick=safe(()=>apply(plans[b.dataset.use].moves));
  for(const b of $('modal').querySelectorAll('[data-copy]'))b.onclick=()=>save(plans[b.dataset.copy].moves);
  for(const b of $('modal').querySelectorAll('[data-del]'))b.onclick=()=>{commit(()=>plans.splice(+b.dataset.del,1),'book');planDialog();};
}
