function connectSplitter(){
  const bar=$('splitter'),main=bar.parentElement,key='changjiben.panelRatio';
  let ratio=0,offset=0;
  try{ratio=Number(localStorage.getItem(key))||0;}catch{}
  function layout(){
    const width=main.clientWidth;
    const min=width<=850?235:width<=1030?288:340;
    const max=Math.max(min,Math.min(width*.65,width-(width<=850?427:width<=1180?480:560)));
    const value=Math.round(clamp(ratio?ratio*width:Math.min(620,width*.356),min,max));
    main.style.setProperty('--panel',value+'px');
    for(const [k,v] of Object.entries({min,max:Math.round(max),now:value,text:value+' 像素'}))bar.setAttribute('aria-value'+k,v);
  }
  function finish(){
    try{localStorage.setItem(key,String(ratio));}catch{}
    if(book&&!expanded)revealLine(false);
  }
  function set(px){
    ratio=px/main.clientWidth;layout();
    ratio=Number(bar.getAttribute('aria-valuenow'))/main.clientWidth;
  }
  bar.onpointerdown=e=>{
    if(e.button!==0)return;
    offset=e.clientX-bar.getBoundingClientRect().left;
    bar.setPointerCapture(e.pointerId);e.preventDefault();
  };
  bar.onpointermove=e=>{if(bar.hasPointerCapture(e.pointerId))set(Math.max(1,e.clientX-offset-main.getBoundingClientRect().left));};
  bar.onlostpointercapture=finish;
  bar.ondblclick=()=>{ratio=0;layout();finish();};
  bar.onkeydown=e=>{
    if(e.key==='Enter')bar.ondblclick();
    else if(['ArrowLeft','ArrowRight'].includes(e.key)){
      set($('scriptPanel').offsetWidth+(e.key==='ArrowLeft'?-20:20));finish();
    }else return;
    e.preventDefault();
  };
  window.addEventListener('resize',layout);layout();
}
function connectUI() {
  const actions={
    project:library,save:library,open:()=>$('bookFile').click(),export:exportBook,
    import:()=>$('scriptFile').click(),moreImport,ai:openAI,
    scenes:showScenes,search:()=>showSearch(false),filter:()=>showSearch(true),lineEdit:()=>editLine(),
    prev:()=>go(-1),next:()=>go(1),focusPrev:()=>go(-1),focusNext:()=>go(1),
    undo:()=>historyStep(),redo:()=>historyStep(true),play:playLine,expand:()=>toggleExpand(),snapshot:exportStage,
    preview:previewDialog,stageOptions:stageSettings,draw:()=>switchMode('draw'),setup:()=>switchMode('setup'),spread:spreadCast,
    buildSet:()=>switchMode('build'),reviewStage:reviewStage,plans:planDialog,setAdd:()=>designDialog(),actorAdd:()=>memberForm('actor'),propAdd:()=>memberForm('prop'),manage:showRoster,help:showHelp,
    comment:noteDialog,edit:noteDialog,flag:markLine
  };
  for(const [id,fn] of Object.entries(actions))$(id).onclick=safe(fn);
  $('lines').onclick=ev=>{
    const row=ev.target.closest('[data-row]');
    if(row)goTo(si,+row.dataset.row);
  };
  $('lines').ondblclick=ev=>{if(ev.target.closest('[data-row]'))editLine();};
  $('modal').oncancel=ev=>{ev.preventDefault();closeDialog();};
  $('modal').onclick=ev=>{
    if(ev.target!==$('modal'))return;
    const rect=$('modal').getBoundingClientRect();
    if(ev.clientX<rect.left||ev.clientX>rect.right||ev.clientY<rect.top||ev.clientY>rect.bottom)closeDialog();
  };
  for(const [id,read] of [['scriptFile',importScript],['bookFile',openFile]]){
    $(id).onchange=safe(async ev=>{
      const f=ev.target.files[0];ev.target.value='';await read(f);
    });
  }
  window.addEventListener('dragover',e=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();if(!$('modal').open)$('drop').hidden=false;
  });
  window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true;});
  window.addEventListener('drop',safe(async ev=>{
    ev.preventDefault();$('drop').hidden=true;
    if($('modal').open)return;
    const files=[...ev.dataTransfer.files];
    if(files.length!==1)throw Error('请一次拖入一份剧本或场记存档。');
    await (/\.json$/i.test(files[0].name)?openFile:importScript)(files[0]);
  }));
  connectStageOps();
  $('objectTools').onclick=ev=>{
    const btn=ev.target.closest('[data-tool]');if(btn)moveTool(btn.dataset.tool);
  };
  $('floor').addEventListener('pointerdown',ev=>{if(inspecting){refreshStage();return;}beginPointer(ev);});
  for(const id of ['actors','items','sets']){
    $(id).addEventListener('pointerdown',beginPointer);
    $(id).addEventListener('click',ev=>{
      const btn=ev.target.closest('[data-pick]');
      if(ev.detail===0&&btn)pickMember(btn.dataset.pick);
    });
    $(id).addEventListener('wheel',e=>{
      if(!e.deltaX && e.currentTarget.scrollWidth>e.currentTarget.clientWidth){
        e.preventDefault();e.currentTarget.scrollLeft+=e.deltaY;
      }
    },{passive:false});
  }
  window.addEventListener('pointermove',updatePointer);
  window.addEventListener('pointerup',endPointer);
  window.addEventListener('pointercancel',cancelDrag);
  window.addEventListener('blur',cancelDrag);
  window.addEventListener('keydown',ev=>{
    if(ev.isComposing||ev.keyCode===229||ev.altKey||!book||$('modal').open || ev.defaultPrevented)return;
    if(playback?.continuous&&['Escape',' ','ArrowDown','ArrowUp'].includes(ev.key)){ev.preventDefault();if(ev.key==='Escape')stopReplay();else if(ev.key===' ')pausePreview();else jumpPreview(ev.key==='ArrowDown'?1:-1);return;}
    if(playback?.continuous)return;
    if(ev.target.closest?.('input,textarea,select,[contenteditable="true"]'))return;
    const key=ev.key.toLowerCase(),mod=ev.ctrlKey||ev.metaKey;
    if(drag){if(key==='escape')cancelDrag();return;}
    if(stageKey(ev,key,mod)){ev.preventDefault();return;}
    const shortcuts=mod?{
      s:exportBook, z:()=>historyStep(ev.shiftKey),y:()=>historyStep(true),f:()=>showSearch(),
      o:()=>$('bookFile').click()
    }:{
      arrowdown:()=>go(1),arrowup:()=>go(-1),' ':playLine,f:()=>toggleExpand(),m:markLine,n:noteDialog,
      escape:()=>{
        if(replay)stopReplay();
        else if(expanded)toggleExpand(false);
        else if(filter){filter='';renderAll(true);}
        else {toolsOpen=false;selected='';refreshStage();}
      }
    };
    if(!Object.hasOwn(shortcuts,key))return;
    ev.preventDefault();
    if(ev.repeat&& !['arrowdown','arrowup'].includes(key))return;
    shortcuts[key]();
  });
  window.addEventListener('beforeunload',ev=>{
    if(storageIssue||saving){ev.preventDefault();ev.returnValue='';}
  });
}
async function boot() {
  connectUI();connectSplitter();
  try{
    await connectLibrary();
    let last=lastPosition();
    if(!last)last=(await readStore('heads')).sort((a,b)=>b.modified-a.modified)[0];
    if(last){
      const b=await readStore('books',last.id);
      if(b){activate(validateBook(b),last.si,last.li);return;}
    }
  }catch(error){console.warn('无法恢复上次项目',error?.message);}
  activate(demoBook(),1,4,true);
}
boot().catch(report);
