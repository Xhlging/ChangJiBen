function modal(title,body,foot='',style='') {
  stopReplay();cancelDrag();
  $('notice').hidden=true;
  const d=$('modal');
  if(!d.open)restoreFocus=document.activeElement;
  d.className=style;
  d.innerHTML='<div class="dialoghead"><h2>'+esc(title)+'</h2><button type="button" class="mini" id="close" aria-label="关闭">'+icons.X+'</button></div>'+
    '<div class="dialogbody">'+body+'</div><div id="formError" role="alert" hidden></div>'+(foot?'<div class="dialogfoot">'+foot+'</div>':'');
  $('close').onclick=closeDialog;
  if(!d.open)d.showModal();
  d.querySelector('[autofocus]')?.focus();
}
function closeDialog(){
  if(!$('modal').open)return;
  if(typeof cancelAI==='function')cancelAI();
  $('modal').close();$('modal').replaceChildren();
  if(restoreFocus?.isConnected)restoreFocus.focus({preventScroll:true});
}
function button(id,text,icon,style='outline'){
  return '<button type="button" class="'+style+'" id="'+id+'">'+(icons[icon]||'')+esc(text)+'</button>';
}
function field(label,input){return '<label class="field"><span>'+esc(label)+'</span>'+input+'</label>';}
function enableSubmit(fn,fieldId){
  const item=$(fieldId);if(!item)return;
  item.onkeydown=ev=>{
    if(ev.isComposing||ev.keyCode===229)return;
    if(ev.key==='Enter' && (item.localName==='input'||ev.ctrlKey)){ev.preventDefault();fn();}
  };
}
function formBox(title,body,submit,action,focus,foot=''){
  modal(title,body,foot+'<span class="space"></span>'+button('ok',submit,'Check','green'));
  const handler=safe(action);
  $('ok').onclick=handler;
  if(focus){$(focus).focus();enableSubmit(handler,focus);}
}
function promptName(title,label,value,done){
  formBox(title,field(label,'<input id="newName" maxlength="100" value="'+esc(value)+'">'),'确定',()=>{
    const name=$('newName').value.trim();
    if(!name)throw Error('请填写名称。');
    done(name);
  },'newName');
  $('newName').select();
}
function moreImport(){
  formBox('导入台本','<p class="intro">可直接选择 Word（.docx）和纯文本（.txt），也能粘贴正文。每次导入都会新建本机项目。</p>'+
    field('剧名（可选）','<input id="newTitle" maxlength="120" placeholder="从正文识别">')+
    field('粘贴台本','<textarea id="paste" rows="9" placeholder="第一幕　第一场　车站&#10;小满：爸，车快开了。&#10;［老周提起皮箱。］"></textarea>'),
    '导入文字',()=>importText($('paste').value,$('newTitle').value.trim()||'粘贴的剧本'),'paste',
    button('pickFile','选择文件','FileUp')+button('newProject','新建空白','Plus'));
  $('pickFile').onclick=()=>{closeDialog();$('scriptFile').click();};
  $('newProject').onclick=()=>promptName('新建空白话剧','剧名',$('newTitle')?.value||'',safe(async n=>{
    const b=newBook(n);ensureSceneIfEmpty(b);if(!await maySwitch())return;closeDialog();activate(b,0,0,true);
  }));
}
async function library(){
  await saveQueue;
  const heads=db?await readStore('heads'):[];
  const cards=heads.sort((a,b)=>b.modified-a.modified).map(h=>
    '<div class="librow"><button data-book="'+esc(h.id)+'" class="cardrow'+(h.id===book.id?' current':'')+'"><b>'+esc(h.title)+(h.id===book.id?'　· 当前':'')+'</b><small>'+(h.origin?esc(h.origin)+'　':'')+h.scenes+' 场　'+new Date(h.modified).toLocaleString('zh-CN')+'　'+esc(h.source)+'</small></button>'+
    (h.id===book.id?'':'<button data-remove="'+esc(h.id)+'" class="mini dim" title="移除本机副本">'+icons.Trash2+'</button>')+'</div>').join('');
  modal('本机项目','<p class="intro">点击项目继续排练。自动保存只在当前应用内有效，换电脑或交接前请导出场记文件。</p>'+
    '<div class="row wrap actions">'+button('renameBook','改剧名','Pencil')+button('original','查看导入原文','BookText')+button('more','粘贴或新建','FilePlus2')+'</div>'+
    '<div id="recent">'+(cards||'<p>暂无本机存档</p>')+'</div>',
    button('sampleOpen','打开新示例','BookOpen','quiet')+'<span class="space"></span>'+button('instructions','操作说明','CircleHelp')+button('readJson','打开场记文件','FolderOpen','green'),'wide');
  $('original').disabled=!book.original;
  $('original').onclick=()=>modal('导入原文','<p class="intro">保留导入时读取的文字，便于核对角色、道具和未分类段落。来源为 '+esc(book.source)+'</p><pre class="original">'+esc(book.original)+'</pre>','','wide');
  $('more').onclick=moreImport;
  $('sampleOpen').onclick=safe(async()=>{if(await maySwitch()){closeDialog();activate(demoBook(),1,4,true);}});
  $('readJson').onclick=()=>{closeDialog();$('bookFile').click();};
  $('instructions').onclick=showHelp;
  $('renameBook').onclick=()=>promptName('修改剧名','名称',book.title,name=>{commit(()=>{book.title=name;delete book.demo;},'book');closeDialog();});
  $('recent').onclick=safe(async ev=>{
    const btn=ev.target.closest('button');if(!btn)return;
    if(btn.dataset.remove){
      if(confirm('移除这个项目的本机副本？已导出的文件不会受影响。')){
        await forgetBook(btn.dataset.remove);await library();
      }
      return;
    }
    if(btn.dataset.book===book.id){closeDialog();return;}
    if(!await maySwitch())return;
    const b=validateBook(await readStore('books',btn.dataset.book));
    const head=lastPosition(b.id)||heads.find(h=>h.id===b.id);
    closeDialog();activate(b,head.si,head.li);
  });
}
function showScenes(){
  const content=book.scenes.map((s,i)=>{
    const notes=s.lines.filter(l=>l.flag).length,moves=s.lines.reduce((a,l)=>a+routeCount(l),0);
    return '<button class="cardrow'+(si===i?' current':'')+'" data-scene="'+i+'"><b>'+esc(s.title)+'</b><small>'+s.lines.length+' 句　'+moves+' 条走位'+(notes?'　'+notes+' 条待复排':'')+'</small></button>';
  }).join('');
  modal('幕与场','<div id="sceneList">'+content+'</div>',button('rename','改场名','Pencil')+button('splitScene','从本句分场','Scissors')+'<span class="space"></span>'+button('addScene','新建场次','Plus','green'));
  $('sceneList').onclick=ev=>{
    const btn=ev.target.closest('button');if(!btn)return;
    const s=+btn.dataset.scene;closeDialog();goTo(s,0,true);
  };
  $('rename').onclick=()=>promptName('修改场名','场名',scene().title,name=>{commit(()=>scene().title=name,'book');closeDialog();});
  $('splitScene').disabled=li===0;
  $('splitScene').onclick=()=>promptName('从本句分场','新场名','',title=>{
    commit(()=>{
      splitSceneAt(book,si,li,title);
      si++;li=0;mode=stepsOf(line()).length?'draw':'setup';selected='';
    },'book',true);closeDialog();
  });
  $('addScene').onclick=()=>promptName('新建场次','场名','',title=>{
    commit(()=>{
      const sc=newScene(title);sc.lines.push(newLine('开场','direction'));
      book.scenes.splice(si+1,0,sc);si++;li=0;mode='setup';selected='';
    },'book',true);closeDialog();
  });
}
function showSearch(records=false){
  modal(records?'走位与场记':'搜索台本',
    '<div class="row searchrow"><input id="query" autofocus placeholder="查找角色、台词、舞台指示或场记"><select id="findType"><option value="">全部内容</option>'+
    Object.entries(filterName).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></div>'+
    '<div class="row resulttitle"><span id="found"></span><span class="space"></span><button id="only" class="quiet">在台本中筛选本场</button></div><div id="results"></div>','','wide');
  const type=$('findType'),input=$('query');
  type.value=records?filter||'any':'';
  function find(){
    const q=input.value.trim().toLowerCase(),f=type.value;
    let count=0,html='';
    book.scenes.forEach((s,i)=>s.lines.forEach((l,j)=>{
      if(!filterMatch(l,f))return;
      const people=stageIds(l).map(id=>member(id)?.name).join('、');
      if(q && ![lineText(l),l.note,s.title,people,...l.who.flatMap(id=>member(id).aliases||[])].join(' ').toLowerCase().includes(q))return;
      count++;
      if(count<=120)html+='<button class="cardrow" data-loc="'+i+','+j+'"><small>'+esc(s.title)+'　'+pad(j+1)+(l.flag?'　待复排':'')+(people?'　'+esc(people):'')+'</small><b>'+esc(lineText(l).slice(0,220))+'</b>'+(l.note?'<span>'+esc(l.note.slice(0,180))+'</span>':'')+'</button>';
    }));
    $('results').innerHTML=html||'<p class="emptyResult">没有匹配的记录</p>';
    $('found').textContent='全剧共 '+count+' 条'+(count>120?'，显示前 120 条':'');
    $('only').hidden=!!q || !f;
  }
  type.onchange=input.oninput=find;
  $('results').onclick=ev=>{
    const loc=ev.target.closest('button')?.dataset.loc;
    if(loc){closeDialog();goTo(...loc.split(',').map(Number),true);}
  };
  $('only').onclick=safe(()=>{
    const i=scene().lines.findIndex(l=>filterMatch(l,type.value));
    if(i<0)throw Error('本场没有这类记录，可在下方查看其他场次。');
    filter=type.value;closeDialog();li=i;renderAll(true);storePosition();
  });
  input.onkeydown=e=>{
    if(e.key!=='Enter'||e.isComposing||e.keyCode===229)return;
    e.preventDefault();e.stopPropagation();
    $('results').querySelector('button')?.click();
  };
  find();
}

function showRoster(){
  const list=(kind,title)=>{
    const items=book.roster.filter(e=>categoryOf(e)===kind).sort((a,b)=>Number(needsCheck(b))-Number(needsCheck(a)));
    return '<div class="sectiontitle"><h3>'+title+'　'+items.length+'</h3><button data-add="'+kind+'">'+icons.Plus+' 添加</button></div>'+
    (items.map(e=>'<div class="personrow"><button class="personedit" data-id="'+e.id+'">'+
        (isActor(e)?'<span class="dot" style="background:'+palette[e.color][0]+'">'+esc(symbolFor(e,book.roster))+'</span>':propIcon(e))+
        '<div><b>'+esc(e.name)+'</b><small>'+esc(e.proof?.via||'手动添加')+esc(e.aliases?.length?' · 别名 '+e.aliases.join('、'):'')+'</small><span>'+esc(e.proof?.text||'')+'</span></div>'+icons.Pencil+'</button>'+
        (e.proof?.line?'<button class="mini" title="回到原句" data-jump="'+esc(e.proof.line)+'">'+icons.ArrowUpRight+'</button>':'')+
        '<button class="mini danger" data-delete="'+e.id+'" title="删除'+esc(e.name)+'">'+icons.Trash2+'</button>' +
        (needsCheck(e)?'<button class="verify" data-verify="'+e.id+'">确认</button>':'')+'</div>').join('')||'<p class="dim">暂无'+title+'。可手动添加，或用 AI 辅助整理。</p>');
  };
  modal('名单管理','<p class="intro">点名称修改或合并，点垃圾桶删除误识别项。点道具可修改同名道具总数，每件单独摆位。</p><div id="peopleList">'+
    list('actor','角色')+list('prop','道具')+list('scenery','布景')+'</div>',button('aiRoster','AI 整理','Sparkles','quiet')+'<span class="space"></span>'+button('done','完成','Check','green'),'wide');
  $('done').onclick=closeDialog;
  $('aiRoster').onclick=safe(openAI);
  $('peopleList').onclick=safe(ev=>{
    const btn=ev.target.closest('button');if(!btn)return;
    const {id,add,verify,jump}=btn.dataset;
    if(btn.dataset.delete){
      const target=member(btn.dataset.delete);
      if(!confirm('删除「'+target.name+'」及其摆位和动线？台词正文保留，可撤销。'))return;
      const top=$('modal').querySelector('.dialogbody').scrollTop;
      commit(()=>removeMember(book,target.id),'book');showRoster();
      $('modal').querySelector('.dialogbody').scrollTop=top;return;
    }
    if(id || add)memberForm(id?categoryOf(member(id)):add,id,true);
    if(verify){
      const top=$('modal').querySelector('.dialogbody').scrollTop;
      commit(()=>member(verify).proof.via='已核对','book');showRoster();
      $('modal').querySelector('.dialogbody').scrollTop=top;
    }
    if(jump){
      for(const [i,s] of book.scenes.entries()){
        const j=s.lines.findIndex(l=>l.id===jump);
        if(j>=0){closeDialog();goTo(i,j,true);return;}
      }
      throw Error('引用的原句已删除，可在项目的导入原文中查看。');
    }
  });
}
function memberForm(kind,id,fromList=false) {
  const item=member(id), actor=kind==='actor',label=actor?'角色':kind==='scenery'?'布景':'道具';
  const same=book.roster.filter(e=>categoryOf(e)===kind && e.id!==id);
  const group=item&&!actor?propGroup(book,propBase(item)):[];
  const proof=item?.proof;
  const color=item?.color??same.length%palette.length;
  const colorPicker=actor?field('舞台颜色','<div class="colors">'+palette.map(([c],i)=>'<label style="--swatch:'+c+'"><input type="radio" name="color" value="'+i+'" '+(i===color?'checked':'')+'><i></i></label>').join('')+'</div>'):'';
  const merge=item&&same.length?field('合并同一'+label+'的不同叫法','<select id="merge"><option value="">保留独立名称</option>'+same.map(e=>'<option value="'+e.id+'">合并到「'+esc(e.name)+'」</option>').join('')+'</select>'):'';
  function finish(){if(fromList)showRoster();else closeDialog();}
  formBox((item?'编辑':'添加')+label,
    field(label+'名','<input id="memberName" maxlength="48" value="'+esc(item?propBase(item):'')+'" placeholder="'+(actor?'例如 小满':'例如 木椅')+'">')+
    (actor?'':field(item?'同名道具总数':'添加数量','<input type="number" id="propCount" min="1" max="999" step="1" value="'+(group.length||1)+'">')+
      '<p class="intro">'+(group.length>1?'修改名称和数量会应用到整组。移除只删除「'+esc(item.name)+'」。':'同名道具自动编号，每件可单独摆位。')+'</p>')+
    (actor?'':field('分类（整组）','<select id="family">'+(!item&&kind==='prop'?'<option value="auto">自动 · 家具归入布景</option>':'')+'<option value="prop">道具</option><option value="scenery" '+(kind==='scenery'||isSet(item)?'selected':'')+'>布景 · 含家具</option></select>')+
    field('高度 m','<input id="elevation" type="number" step="any" value="'+(item?.height??0)+'">')+
    '<div class="stageMenu">'+Object.entries({pass:'可穿过',walk:'可站立',support:'可承载'}).map(([k,t])=>'<label><input type="checkbox" id="attr'+k+'" '+((item?.[k]??(k==='support'&&furniture(item?.name||'')))?'checked':'')+'>'+t+'</label>').join('')+'</div>')+
    colorPicker+(proof?'<p class="intro">'+esc(proof.via)+'　'+esc(proof.text)+'</p>':'')+merge,'保存',()=>{
      const name=$('memberName').value.trim();
      const other=$('merge')?.value;
      if(other){
        if(!confirm('将「'+item.name+'」的台词和走位合并到「'+member(other).name+'」？'))return;
        commit(()=>removeMember(book,id,other),'book');finish();return;
      }
      if(!name)throw Error('请填写'+label+'名称。');
      if(!actor){
        const count=$('propCount').valueAsNumber;
        if(!Number.isInteger(count)||count<1)throw Error('请填写正整数。');
        const copies=item?group:propGroup(book,name);
        const height=$('elevation').valueAsNumber,category=$('family').value;
        if(!(height>=0))throw Error('高度必须大于等于零。');
        const rename=item&&name!==propBase(item);
        commit(()=>{
          const added=setPropCount(book,copies,name,count+(item?0:copies.length));
          if(item||!copies.length)for(const e of propGroup(book,name)){
            e.category=category==='auto'?(furniture(name)?'scenery':'prop'):category;
            e.height=height;
            for(const k of ['pass','walk','support'])e[k]=$('attr'+k).checked||(!item&&k==='support'&&furniture(name));
          }
          if(rename)for(const e of propGroup(book,name))if(e.proof)e.proof.via='人工校正';
          if(!item&&!fromList){selected=added[0].id;toolsOpen=false;}
          else if(selected&&!book.roster.some(e=>e.id===selected))selected=null;
        },'book');finish();return;
      }
      if(same.some(e=>keyOf(e.name)===keyOf(name)))throw Error('已有同名'+label+'。可合并别名，或给同类道具编号。');
      commit(()=>{
        const e=item||newMember(book,kind,name);
        if(item&&e.name!==name&&e.proof)e.proof.via='人工校正';
        e.name=name;
        if(actor)e.color=+document.querySelector('[name=color]:checked').value;
        if(!item&&!fromList){selected=e.id;toolsOpen=false;}
      },'book');finish();
    },'memberName',item?button('removeItem','移除','Trash2','danger'):'');
  if(!actor)enableSubmit($('ok').onclick,'propCount');
  if(item)$('removeItem').onclick=()=>{
    if(!confirm('移除「'+item.name+'」及其摆位和动线？剧本正文会保留，可以撤销。'))return;
    commit(()=>removeMember(book,id),'book');finish();
  };
}
function noteDialog(){
  formBox('本句场记','<p class="quote">'+esc(lineText(line()))+'</p>'+
    field('动作、节奏或道具交接','<textarea id="noteText" rows="5" placeholder="例如　听见“等”字再转身">'+esc(line().note)+'</textarea>')+
    '<label class="inline"><input type="checkbox" id="noteFlag" '+(line().flag?'checked':'')+'> 标为待复排</label>',
    '保存场记',()=>{
      const note=$('noteText').value.trim(),flag=$('noteFlag').checked;
      commit(()=>{line().note=note;line().flag=flag;});closeDialog();
    },'noteText','<span class="dim">Ctrl + Enter 保存</span>');
  $('noteText').setSelectionRange($('noteText').value.length,$('noteText').value.length);
}
function editLine(add=false) {
  const l=add?newLine('','line'):line();
  const options=book.roster.filter(isActor).map(e=>'<option value="'+e.id+'" '+(l.who.includes(e.id)?'selected':'')+'>'+esc(e.name)+'</option>').join('');
  formBox(add?'在本句后添加':'编辑台本',
    '<div class="row pair">'+field('段落类型','<select id="type"><option value="line">台词</option><option value="direction">舞台指示</option><option value="text">正文</option></select>')+
    field('说话人','<select id="speaker"><option value="">未指定</option>'+options+(l.who.length>1?'<option value="all" selected>'+esc(namesOf(l))+'</option>':'')+'</select>')+'</div>'+
    field('正文','<textarea rows="5" id="lineText">'+esc(l.text)+'</textarea>')+
    (add?'':'<p class="dim">把光标放在动作发生处，点“拆成两句”。原走位和场记会保留在前半句。</p>'),'保存',()=>{
      const text=$('lineText').value.trim();if(!text)throw Error('请填写正文。');
      const speaker=$('speaker').value,kind=$('type').value;
      commit(()=>{
        l.text=text;l.kind=kind;l.who=kind==='line'&&speaker?(speaker==='all'?l.who:[speaker]):[];
        if(add){scene().lines.splice(li+1,0,l);li++;}
      },add?'book':'line',add);closeDialog();
    },'lineText',add?'':button('eraseLine','删除','Trash2','danger')+button('splitLine','拆成两句','Scissors')+button('insert','加一句','Plus'));
  $('type').value=l.kind;
  $('type').onchange=()=>$('speaker').disabled=$('type').value!=='line';$('type').onchange();
  if(add)return;
  $('insert').onclick=()=>editLine(true);
  $('splitLine').onclick=safe(()=>{
    const v=$('lineText').value,at=$('lineText').selectionStart;
    const a=v.slice(0,at).trim(),b=v.slice(at).trim();
    if(!a||!b)throw Error('请先在文字中间点一下，选定拆分位置。');
    commit(()=>{
      l.text=a;
      const next=newLine(b,l.kind);
      next.who=l.who.slice();scene().lines.splice(li+1,0,next);li++;
    },'book',true);closeDialog();
  });
  $('eraseLine').disabled=scene().lines.length===1;
  $('eraseLine').onclick=()=>{
    if(!confirm('删除这句及其走位和场记？可以撤销。'))return;
    commit(()=>{scene().lines.splice(li,1);li=Math.min(li,scene().lines.length-1);},'book',true);closeDialog();
  };
}
function showHelp(){
  modal('排练时怎么用',[
    ['导入台本','点“导入剧本”或将 Word 文档拖进窗口。点击剧名能查看导入原文。名单管理里可以改名、合并、移除和核对自动推断的道具。'],
    ['显示名称','点下方“角色”切换圈内全名或简称，超过四个字用简称。点“道具”和“布景”旁的眼睛分别开关标签。显示偏好保存在本机。'],
    ['本句预置','搭景和摆位只更新本句动作开始前的状态，不增加回放步骤。旧档中多记的准备操作，可在“本句动作”里选“将前几步转为预置”，核对范围再确认。'],
    ['换景','在“记走位”下点布景栏的“记换景”，拖动布景记录换景，切句自动重新锁定。也可在“方案”里勾选“记为换景动作”。'],
    ['搭景','点布景栏的加号选择模板或本机图片。在搭景模式拖动、旋转、编辑尺寸和外观。方案可在其他场复用。名单管理里点名称可以整组切换道具与布景。'],
    ['动作和履历','左侧展开本句动作，点一行查看该步的舞台。并行会合并到上一步。右键道具后选实例履历，查看跨场交接。场检列出本场预置、换景、撤场和路线提示。'],
    ['预览','点预览可打开跟词、播放整场或指定片段。空格暂停或继续，Esc 结束。时长留空会按文字和路程估算。'],
    ['摆好起点','在“摆位”中拖入角色和道具，也可以先排开本场角色。摆位从当前句开始生效，后面各句沿用到下次调整。观众席在图下方。'],
    ['记下路线','选中台词或舞台指示，切换到“记走位”，拖着台上的角色绕行。可接着拖或再拖另一人。左侧展开本句动作，可以排序、编辑或与上一步并行。'],
    ['修正和下场','单击台上的角色或道具，调整朝向、路线、清走位或下场。调路线可拖白点。落点用虚化标记表示下场，下一句自动移除。按记录顺序逐步回放。'],
    ['道具与携带','角标是剩余数量，右键管理。拖到角色或家具中心进行绑定，或选中后点绑定。再次拖出可放下。用 Alt 拖入可跳过吸附，Alt 单击或右键选择重叠对象。'],
    ['舞台操作','框选或 Shift 单击多选，方向键微调，Shift 加速。Ctrl+C / V 复制粘贴道具，Ctrl+D 连续复制。Delete 撤下，R 旋转，Ctrl+L 锁定。方括号缩放，加 Ctrl 切换层级，再加 Shift 置顶或置底。回放旁的设置可以调整比例与显示。'],
    ['编辑动线','按住 Shift 拖动记录直线。调路线时双击线段加点，选中白点按 Delete 删除。按 Esc 结束编辑。'],
    ['跟词与复排','↑ ↓ 逐句切换，空格回放，拖动中间分隔条调整台本宽度，双击复原。F 放大，Esc 返回。M 标记待复排，N 写场记。Ctrl+F 搜全剧。双击一句可拆分、修改或加句。Ctrl+Z 撤销，Ctrl+Y 重做。'],
    ['保留成果','本机自动保存。点击剧名切换项目，Ctrl+S 导出完整场记。回放旁的图片按钮导出本句走位图，包含场记文字。桌面程序和独立 HTML 各有自己的本机项目库。'],
    ['AI 整理','Windows 版支持自填 OpenAI 兼容接口。查看发送范围，明确发送后才会联网。AI 提议需要核对，采纳后另存为副本。']
  ].map(([a,b])=>'<div class="helpstep"><b>'+a+'</b><p>'+b+'</p></div>').join(''),'','wide');
}
