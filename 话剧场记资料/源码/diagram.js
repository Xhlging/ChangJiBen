// Render the exact stage vector geometry with the selected line and note, independent of window size.
function stageForPrint() {
  paintFloor();
  const copy=$('floor').cloneNode(true);

  copy.setAttribute('width','1920');copy.setAttribute('height',String(Math.round(1920/stageRatio())));copy.querySelector('#overlays').replaceChildren();
  copy.setAttribute('font-family','Microsoft YaHei UI, Microsoft YaHei, sans-serif');
  copy.querySelectorAll('text').forEach(t=>t.setAttribute('text-anchor','middle'));
  copy.querySelectorAll('title').forEach(t=>t.remove());
  copy.querySelectorAll('svg.ico').forEach(t=>{
    t.setAttribute('x',-14);t.setAttribute('y',-14);t.setAttribute('width',28);t.setAttribute('height',28);
  });
  return new XMLSerializer().serializeToString(copy);
}
async function exportStage(){
  stopReplay();cancelDrag();
  const sc=scene(),l=line(),index=li;
  const title=book.title+'    /    '+sc.title+'    /    第 '+(li+1)+' 句';
  const filename=book.title.slice(0,45)+'-'+pad(si+1)+'场-'+pad(index+1)+'句-走位图.png';
  const speech=lineText(l),note=l.note;
  const count=mode==='draw'?routeCount(l):0;
  const src=URL.createObjectURL(new Blob([stageForPrint()],{type:'image/svg+xml;charset=utf-8'}));
  const diagram=new Image();
  try{diagram.src=src;await diagram.decode();}
  catch{throw Error('舞台图片生成失败，请重试。');}
  finally{URL.revokeObjectURL(src);}
  const paper=document.createElement('canvas'),c=paper.getContext('2d');
  const font=(size,bold=false)=>(bold?'600 ':'400 ')+size+'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
  function wrap(value,size,bold){
    c.font=font(size,bold);
    const lines=[];
    for(const p of value.split('\n')){
      let row='',w=0;
      for(const char of p){
        const advance=c.measureText(char).width;
        if(w+advance>1776){lines.push(row);w=0;row='';}
        row+=char;w+=advance;
      }
      lines.push(row);
    }
    return lines;
  }
  const caption=wrap(speech,40,true),comments=note?wrap('本句场记　'+note,32,false):[];
  const heading=wrap(title,30,true);
  const top=68+heading.length*48+caption.length*62;
  const stageH=diagram.height;
  const height=top+stageH+100+comments.length*51;
  if(height>12000)throw Error('这段台词或场记太长，请先拆分成较短的段落再导出图片。');
  paper.width=1920;paper.height=height;
  c.fillStyle='#fffefa';c.fillRect(0,0,1920,height);
  c.textBaseline='top';
  function write(lines,y,step,color,size,bold){
    c.fillStyle=color;c.font=font(size,bold);
    for(const s of lines){c.fillText(s,72,y);y+=step;}
  }
  write(heading,34,48,'#136556',30,true);
  write(caption,44+heading.length*48,62,'#202e2c',40,true);
  c.fillStyle='#192c2c';c.fillRect(0,top,1920,stageH);
  c.drawImage(diagram,0,top,1920,stageH);
  write(comments,top+stageH+34,51,'#263b34',32,false);
  write([count?count+' 条走位　·　虚线圈为起点，箭头表示行走方向':'本句站位'],height-57,0,'#61726a',26,false);
  c.textAlign='right';c.fillText('场记本',1848,height-57);
  const png=await new Promise(resolve=>paper.toBlob(resolve,'image/png'));
  if(!png)throw Error('无法生成走位图。');
  saveFile(png,filename);
}
