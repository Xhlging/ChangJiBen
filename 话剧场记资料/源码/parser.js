// Parse common Chinese plays conservatively. Keep the original, including unclassified text.
const actorHeader = /^(?:剧中人物|人物(?:表|名单|介绍|小传)?|出场人物|本场人物|主要人物|演员表|登场人物|角色(?:表|名单|介绍|设定)?|出场角色|人物关系|人物简介|演员及角色)$/;
const propHeader = /^(?:主要|本场|舞台|所需)?(?:道具(?:表|清单|列表|准备|单|设置)?|物件|物品清单|布景及道具|陈设)$/;
const nonSpeaker = /^(?:时[间刻]|地点|场[景地次]|人物介绍|服装|时间地点|舞台.*|动作|提示|背景|音[乐响效]|环境音|灯光.*|光效|音效.*|字幕|幕起|幕落|幕启|说明|布景|布置|场记|备注|画面|剧终|开场|间奏|场面|剧情|主题|编剧|导演|改编|作者|原著|剧名|标题|剧本|选自|幕[一二三四五六七八九十\d]+|第.*[场幕]|人物|道具|哑剧|地点及时间|时间与地点|内景|外景|切换|故事背景|序幕|尾声|效果|幕间|舞美|音乐.*|音响.*|旁白说明|提示音|停顿|黑场|注|音|声|灯|转场|落幕|[A-Z]{1,3}\d+|\d+)$/i;
const actionLabel = /^(?:舞台|动作|提示|布景|道具|陈设|场景描述|置景|舞美|表演提示|场面|舞台说明|舞台指示|舞台提示|说明|舞台布置|舞台调度)$/;
const cleanName = n => n.normalize('NFKC').trim().replace(/^[\s•·●◆*\-—]+|[,，。;；：:、\s]+$/g,'').replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1').replace(/\s+/g, ' ');
const keyOf = n => cleanName(n).toLowerCase().replace(/\s/g,'');
const stageLine = s => /^(?:[（(【〔［\[〈].*[）)】〕］\]〉][。！]?$|[［\[]|幕启|幕落|黑场|幕起|灯暗|灯亮|闭幕|幕闭|转场|暗转|剧终|[△▲※])/.test(s);
const numeral = '[一二三四五六七八九十百零〇两壹贰叁肆伍陆柒捌玖拾0-9０-９]+';
const actPart = '(?:第\\s*'+numeral+'\\s*幕|幕\\s*'+numeral+'|[Aa][Cc][Tt]\\s+[0-9IVX]+)';
const scenePart = '(?:第\\s*'+numeral+'\\s*[场景节]|场(?:景|次)?\\s*'+numeral+'|[Ss][Cc][Ee][Nn][Ee]\\s+[0-9IVX]+)';
const scenePattern = new RegExp('^('+actPart+')?[\\s/·:：，,\\.、—-]*('+scenePart+'|序幕|尾声|终幕|序场|楔子)(.*)$');
const actPattern = new RegExp('^('+actPart+')(.*)$');
const removeBrackets = s => s.replace(/^[【［〔\[]([^】］〕\]]+)[】］〕\]]$/, '$1').trim();
const stripBullet = s => s.replace(/^(?:[·•●◆■]|[（(]?\d{1,4}[\s.、)）]+)\s*/,'');
const stageQualifier = /[（(【\[]([^）)】\]]*)[）)】\]]/g;

function sceneHeading(text) {
  let s = removeBrackets(text.replace(/^#+\s*/, ''));
  if (s.length>92) return;
  const tidy = s => (s||'').replace(/^[\s/·：:，、.。—-]+/,'').trim();
  const heading = s.match(scenePattern);
  if (heading) return {act:heading[1],scene:[heading[2],tidy(heading[3])].filter(Boolean).join('　')};
  const act = s.match(actPattern);
  if (act) return {act:[act[1],tidy(act[2])].filter(Boolean).join('　')};
  if (/^场次\s*[：:]\s*.+/.test(s)) return {scene:tidy(s.replace(/^场次/,''))};
}

function namesFrom(label) {
  const names = label.replace(stageQualifier,'').split(/[、，,/／&＆+＋]/).map(cleanName).filter(Boolean);
  if (!names.length || names.some(n => n.length>16 || !/^[\p{L}·.\d _'’-]+$/u.test(n) ||
      nonSpeaker.test(n) || actorHeader.test(n) || propHeader.test(n))) return [];
  return [...new Set(names)];
}

function labelAndBody(s) {
  // Scripts often add a full-width space inside a two-character name to align columns.
  s=s.replace(/^([\u3400-\u9fff])[\u3000 ]([\u3400-\u9fff])(?=\s{2,}|[：:（(])/, '$1$2');
  const p = s.match(/^[【［\[](.{1,23}?)[】］\]]\s*[：:]?\s*(.*)$/);
  if (p) return {label:p[1],body:p[2],bracket:true};
  const m = s.match(/^([^:：\t]{1,36}?)\s*(?:[：:]|\t+)\s*(.*)$/);
  if (m) return {label:m[1],body:m[2]};
  const columns = s.match(/^(.{1,18}?)(?:　+| {2,})(.+)$/);
  if (columns) return {label:columns[1],body:columns[2],columns:true};
  const plain=s.match(/^([\u3400-\u9fffA-Za-z0-9·]{1,6})([（(][^）)]{1,40}[）)])? (.+)$/);
  if(plain&&(/^(?:甲|乙|丙|丁|戊|旁白|[A-Za-z])$/.test(plain[1]) || plain[2] || /^[（(]/.test(plain[3]) || /[。！？，…?!]$/.test(plain[3]) && plain[1].length<=4))
    return {label:plain[1]+(plain[2]||''),body:plain[3],columns:true,weak:true};
}

function listHeading(s) {
  const x=labelAndBody(s);
  const label=cleanName(x ? x.label : removeBrackets(s).replace(/[：:]$/,''));
  const kind=actorHeader.test(label) ? 'actor' : propHeader.test(label) ? 'prop' : null;
  return kind && {kind,body:x?.body||''};
}

const amount = /^(?:共|约)?[一二三四五六七八九十两数几\d]+[件把只个张本盏支壶箱瓶封块条台辆副对套袋杯枝幅面双根束盘扇桶匹份枚座碗组包串顶盆艘架颗次部床柄罐盒]/;
const countSuffix = /(?:[xX×*]\s*\d+|[一二三四五六七八九十两数几\d]+[件把只个张本盏支壶箱瓶封块条台辆副对套袋杯枝幅面双根束盘扇桶匹份枚座碗组包串顶盆艘架颗部床柄罐盒])$/;
const countPrefix = new RegExp('^'+countSuffix.source.slice(0,-1));
function cleanProp(s) {
  return cleanName(s.replace(stageQualifier,'').replace(countSuffix,'').replace(amount,'').replace(/^(?:那|这|一|些|自己的|他的|她的|一只|一张|一把|一条|一件|一封|一个|一本|一支|一杯|一双|一顶)(?=.{2})/, ''));
}

function propQuantity(name,source){
  const text=source.normalize('NFKC').replace(/\s+/g,'').replace(/[()（）]/g,'');
  name=name.normalize('NFKC').replace(/\s+/g,'');
  if(!name)return 1;
  const digit=s=>s==='两'?2:'零一二三四五六七八九'.indexOf(s);
  let best=1;
  for(let at=text.indexOf(name);at>=0;at=text.indexOf(name,at+name.length)){
    const tail=text.slice(at+name.length).replace(/^[:：]/,'');
    const qty=text.slice(0,at).match(countSuffix)?.[0]||tail.match(countPrefix)?.[0]||'';
    const n=qty.match(/[一二三四五六七八九十两\d]+/)?.[0];
    if(!n)continue;
    const count=/^\d+$/.test(n)?Number(n):n.includes('十')?(digit(n.split('十')[0])||1)*10+digit(n.split('十')[1]):digit(n);
    if(count>=2&&count<=24)best=Math.max(best,count);
  }
  return best;
}
function listNames(raw,kind) {
  let s=stripBullet(raw).replace(stageQualifier,'').trim().replace(/[。；;]+$/,'');
  if(kind==='prop')s=s.replace(/\s*([xX×*])\s*(\d+)/g,'$1$2').replace(/[\t ]+(?=[一二三四五六七八九十两\d]+[件把只个张本盏支壶箱瓶封块条台辆副对套袋杯枝幅面双根束盘扇桶匹份枚座碗组包串顶盆艘架颗部床柄罐盒])/g,'');
  if (!s || /^(?:无|暂无|略|无特殊|待定|无道具|无特殊要求|同上|同前场)$/.test(s)) return [];
  // A single role followed by a biography is not a list of people.
  if (kind==='actor') {
    s=s.split(/[:：\t]|——|[—-]{1,2}(?=\s*[\u4e00-\u9fa5])|[，,、\s](?=(?:男|女|\d+岁|[一二三四五六七八九十]+岁|青年|中年|老年|由.{1,8}饰))/)[0];
  }
  const sep = /[、，,；;\/／\n]|(?:以及|和|及|与)(?=[\u4e00-\u9fff]{1,5}$)/;
  const split = sep.test(s) ? s.split(sep) : /[\u4e00-\u9fff]/.test(s) ? s.split(/[\t 　]+/) : [s];
  return split.map(n=>kind==='actor'?cleanName(n):cleanProp(n)).filter(n=>n && n.length<=16 &&
    (kind==='prop' ? !/[。！？：:]/.test(n) && !/^(?:无|若干|等|\d+)$/.test(n) : namesFrom(n).length===1));
}

// Only stage directions and parenthetical performance instructions can imply physical props.
const propLexicon = ('玻璃杯 水杯 茶杯 咖啡杯 酒杯 杯子 茶壶 水壶 暖水壶 水瓶 矿泉水 酒瓶 酒壶 红酒 啤酒 茶具 茶盘 托盘 饭盒 碟子 盘子 筷子 碗 勺子 碗筷 水果 苹果 面包 糕点 蛋糕 糖果 '+ 
'长椅 椅子 木椅 摇椅 靠椅 轮椅 折叠椅 沙发 茶几 餐桌 办公桌 课桌 书桌 圆桌 木桌 桌子 桌布 凳子 板凳 长凳 床铺 木床 柜子 书柜 屏风 窗帘 镜子 地毯 书架 衣架 挂钟 闹钟 台灯 油灯 蜡烛 手电筒 灯笼 花瓶 花束 鲜花 盆栽 玫瑰 枕头 被子 毛毯 毛巾 围巾 外套 大衣 帽子 草帽 手套 眼镜 墨镜 手帕 口袋表 怀表 手表 戒指 项链 拐杖 雨衣 雨伞 纸伞 黑伞 折扇 扇子 弓形椅 '+ 
'信封 信纸 信件 书信 纸条 纸张 白纸 纸巾 文件袋 文件夹 合同 文件 报纸 旧报纸 书本 课本 书籍 笔记本电脑 笔记本 日记本 钢笔 铅笔 圆珠笔 毛笔 画笔 照片 相框 相册 海报 地图 请柬 车票 机票 船票 票根 门票 名片 身份证 护照 钥匙串 钥匙 行李箱 旅行箱 皮箱 手提箱 箱子 纸箱 箱包 书包 背包 提包 手提包 钱包 零钱 钞票 硬币 红包 药瓶 药盒 盒子 礼物 礼盒 包裹 篮子 竹篮 镜框 麦克风 话筒 收音机 留声机 录音机 固定电话 电话机 手机 电话 听筒 相机 电脑 电视机 吉他 小提琴 钢琴 自行车 扫帚 拖把 水桶 绳子 黑板 粉笔 门牌 招牌').split(/\s+/).sort((a,b)=>b.length-a.length);
propLexicon.push('方桌','桌布','木凳','包袱','纸袋','帆布包','小提包','花篮','公文包','手绢','靠垫','火柴盒','灯罩','镜框','茶叶','铁锹','自行车','门钥匙','饭碗','汤碗');
const propWord = new RegExp([...new Set(propLexicon)].sort((a,b)=>b.length-a.length).join('|'),'g');
const takeProp = /(?:拿起|手拿|抱着|手捧|捧着|提着|带着|挎着|掏出|从.*?中取出|取出|举起|抓起|捡起|拾起|举着|拎着|握着|端着|端起|递过|放着|摆着|放下|搬来|搬上|摆上|推来|拉着|拄着|撑着|翻开|打开|拿着|递出|扛着|丢下|捏着|握住|接过|抽出|抬着|手持|取下|拖着)([\u3400-\u9fff\d]{1,14})/g;
function inferProps(text) {
  const found=new Set();
  for(const m of text.matchAll(propWord)){
    if (m[0]==='电话' && /(?:打|接|通|拨|挂|多|来)$/.test(text.slice(0,m.index))) continue;
    if (m[0]==='碗' && /[一两三四五\d]$/.test(text.slice(0,m.index)) && /[\u4e00-\u9fff]/.test(text[m.index+1]||'')) continue;
    found.add(m[0]);
  }
  // An explicit transfer with a classifier separates the recipient from the object.
  for(const m of text.matchAll(/(?:递给|交给|送给|还给|塞给|递上|递来|交出)[\u3400-\u9fff]{0,6}?[一两二三四五1-5][只支张本封把件枚串盏条个块盒顶双卷]([\u3400-\u9fff]{1,7})(?=[，。；、！）】］]|$)/g)){
    if(!/[着了向把等在从也才上下的]|^(?:眼神|微笑|拥抱|机会|惊喜|耳光|吻|问题|答复|回答|理由|消息|承诺|希望)$/.test(m[1]))found.add(m[1]);
  }
  for(const m of text.matchAll(takeProp)){
    const raw=m[1].split(/走|上场|下场|离开|放在|递给|交给|转身|站在|来到|冲向|来到|坐在|时[，。]?|看向|回头|并|然后|而|来到|跑|进门|出门|向|来[到]?|从|给|，|慢慢|缓缓|里[面]?的|放到|朝/)[0];
    if (!raw || propLexicon.some(n=>raw.includes(n))) continue;
    const n=cleanProp(raw);
    if (n && n.length<=6 && !/^(?:手|头|脚|门|门口|目光|身子|双手|胳膊|头来|窗|窗户|嗓子|她|他|它|自己|什么|东西|一点|这|那|眼睛|脸|拳头|双臂|嘴|心|所有|两人|人|对方|一切|声音|勇气|架子|希望|动作|怀里|手臂|胳膊|双腿|脑袋|手指|右手|左手|步子|右脚|左脚|一口气|微笑|笑容|眼神|泪水|眼泪|眉头|肩膀|双肩|双脚|手中|双眼)$/.test(n) && !/[的上下着]|^[他她你我]/.test(n)) found.add(n);
  }
  for(const m of text.matchAll(/(?:一|两)[封张本把束支只条枚根盏顶柄](信|纸|书|伞|花|笔|鞋|裤|表|灯|帽|椅|凳|扇|笛|刀|票|床|桌)(?=[，。！？、\s）\]］]|$)/g)) found.add(m[1]);
  for(const m of text.matchAll(/(?:拿出|取出|接过|提起|拿起|拾起|捡起|接住|递上|放下|递过|举起|握着|打开|掏出|接过|抽出|拿着|手拿|捧着|撑开)(信|纸|书|伞|花|笔|鞋|表|灯|帽|椅|凳|扇|票|床|桌)(?=[，。！？、\s）\]］]|$)/g))found.add(m[1]);
  return [...found];
}

// These are suggestions only. Verbs must follow a short clause-initial name.
function impliedActors(text) {
  const found=new Set();
  const verb=/(?:从|自|由)(?:(?:舞台|台)?[左右上下前后]|门|后台|侧幕)|上场|出场|登场|下场|入场|进场|退场|上台|走上|走进|走入|跑进|入内|出门|推门|冲入|出现在|上$|下$|进$|退$|在看|坐在|站在|跪在|拿着|提着|抱着|手持|持(?=.{1,10}(?:出场|上场|进场|登场|走进))|端着|手捧|推着|拄着|背着|扛着|拎着|抬着|牵着|走到|走向|递给|拿起|拾起|放下|掏出|取出|倒在|望向|开门|转身/;
  for(let clause of text.replace(/舞台(?:指示|提示|说明|动作)[：:]/g,'').split(/[，。；,;：:（）【】〔〕\[\]［］、\n]/)){
    clause=clause.trim().replace(/^(?:此时|这时|随后|接着|只见|忽然|同时|一名|一个|一位|几名|几个|两名|两位)/,'');
    const match=clause.match(verb);
    if(!match || !match.index)continue;
    const label=clause.slice(0,match.index).replace(/(?:从|自)[^从自]{1,8}[里中内旁外上下]$/,'').replace(/(?:一言不发地?|默不作声地?|无言地?|无声地?|默默地?|缓缓|慢慢|悄悄|急忙|慌忙|匆匆|一起|一同|快步|手里|手中|正|仍|刚|便|又|已|各|随即|同时|正在)$/,'');
    for(const n of label.split(/和|与|及/).map(cleanName)){
      if(n.length>5||!n||!namesFrom(n).length)continue;
      if(/^(?:甲|乙|丙|丁|戊|[A-Za-z])$/.test(n)){found.add(n);continue;}
      if(n.length<2 || /^(?:舞台|台上|台下|幕后|后台|台中|台口|侧幕|房间|左边|右边|中央|屋里|门口|门外|门内|一旁|桌上|桌旁|远处|角落|面前|身后|窗外|旁边|座位|脚步|铃声|音乐|灯光|黑暗|汽笛|沉默|此刻|此时|一阵|雨声|两人|二人|众人|大家|所有人|她们|他们|我们|有人|镜头|然后|突然|慢慢|随即|发出|灯暗|灯亮|声音|空台|楼上|楼下|一人|场上|台左|台右|剧中人)|[的着了向把等在从也才就边前后上下里]$/.test(n))continue;
      if (/^(他|她|你|我|它)/.test(n) || propLexicon.includes(n))continue;
      found.add(n);
    }
  }
  return [...found];
}

function parseScript(source, filename='新剧本') {
  const original=source.replace(/\r\n?|\u2028|\u2029/g,'\n').replace(/[\u200b\uFEFF]/g,'').trim();
  if (!original) throw Error('没有读到文字。请确认正文可以在 Word 中选中复制，图片台本需先转成文字。');
  if (original.length>2500000) throw Error('台本正文过长，请按幕拆分。');
  const rows=original.split('\n').map(s=>s.trim());
  const book=newBook(filename.replace(/\.(?:docx|txt)$/i,'') || '新剧本');
  book.source=filename;
  book.original=original;
  const rosterKeys=new Map(),quantities=new Map();
  function register(kind, name, via, evidence, line=null) {
    name=cleanName(name);
    const key=kind+':'+keyOf(name);
    if (!rosterKeys.has(key)) {
      const item=newMember(book,kind,name);
      item.proof={via,text:evidence.slice(0,240),line:line?.id||''};
      rosterKeys.set(key,item);
    }
    const entry=rosterKeys.get(key);
    if(kind==='prop'){
      const qty=propQuantity(name,evidence);
      if(qty>(quantities.get(entry)||1)){
        quantities.set(entry,qty);
        entry.proof.text=evidence.slice(0,240);
      }
    }
    return entry;
  }
  let act='',scene=null,list='',preamble=[],begin=false;
  const deferred=[];
  function ensureScene(title) {
    if(!scene || title) {
      scene=newScene(title || act || '第一场');
      book.scenes.push(scene);
    }
    return scene;
  }
  function addLine(text,names=[],kind='text',raw=text) {
    const line=newLine(text,kind);
    for(const n of names) line.who.push(register('actor',n,'台词署名',raw,line).id);
    ensureScene().lines.push(line);
    let stage='';
    if (kind==='direction') stage=text;
    else if (kind==='line') stage=Array.from(text.matchAll(stageQualifier),m=>m[1]).join('。');
    if(stage) deferred.push({line,stage});
    begin=true;
    return line;
  }
  function startScene(heading) {
    if(heading.act) act=heading.act;
    scene=null;
    if(heading.scene) {
      const sc=ensureScene([act,heading.scene].filter(Boolean).join(' · '));
      if(preamble.length) sc.lines.push(...preamble.splice(0));
    }
    begin=true;
  }
  for(let index=0;index<rows.length;index++){
    const raw=rows[index];
    if(!raw){list='';continue;}
    const s=stripBullet(raw);
    const title=s.match(/^(?:剧名|标题|剧本名(?:称)?|剧目名称|剧目)\s*[:：]\s*(.{1,300})$/) || s.match(/^(?:独幕剧|话剧|话剧剧本|小品|课本剧|剧本)?\s*《(.{1,80}?)》(?:\s*[\(（].*|[ \t]*(?:话剧|剧本|台本|排练稿).*)?$/);
    if(!begin && title) {book.title=title[1].replace(/^[《]|[》]$/g,''); continue;}
    const heading=sceneHeading(s);
    if(heading){list='';startScene(heading);continue;}
    const head=listHeading(s);
    if(head) {
      list=head.body?'':head.kind;
      for(const n of listNames(head.body,head.kind)) register(head.kind,n,head.kind==='actor'?'人物表':'道具表',raw);
      continue;
    }
    let x=labelAndBody(s);
    if(list) {
      const asDescription=x && (/^(男|女|约?\d+岁|青年|老年|中年|学生|[一二三四五六七八九十]+岁)/.test(x.body) ||
        list==='actor' && !begin && /(?:\d+|[一二三四五六七八九十]+)(?:多)?岁|扮演|饰演/.test(x.body));
      const knownRow=x && (nonSpeaker.test(cleanName(x.label)) || rosterKeys.has('actor:'+keyOf(x.label)));
      if(!stageLine(s) && (!x || asDescription || !knownRow && (x.columns || list==='prop' && !/[。！？]/.test(s) || /\t|饰$/.test(s)))) {
        const names=listNames(asDescription||/\t/.test(s)?s.split(/[:：\t]/)[0]:s,list);
        if(names.length){ for (const n of names) register(list,n,list==='actor'?'人物表':'道具表',raw);continue; }
      }
      list='';
    }
    if (x && (nonSpeaker.test(cleanName(x.label)) || actionLabel.test(cleanName(x.label)))) {
      const isDirection=actionLabel.test(cleanName(x.label));
      if (!begin && !isDirection) preamble.push(newLine(raw,'text'));
      else addLine(raw,[],isDirection?'direction':'text');
      continue;
    }
    // Printed plays can use a name printed on a separate line or a single space after a known role.
    if(!x) {
      const m=s.match(/^([^\s：:（(]{1,12})((?:[（(].+?[）)])?\s*.*)$/);
      if(m && rosterKeys.has('actor:'+keyOf(m[1])) && (!m[2] || /^[\s（(]/.test(m[2])))
        x={label:m[1],body:m[2].trim()};
    }
    if (x && (!x.bracket || x.body || rosterKeys.has('actor:'+keyOf(x.label)))) {
      const names=namesFrom(x.label);
      if(names.length && !/^(?:第[一二三四五六七八九十\d]+[幕场]|时间|地点)/.test(x.label)) {
        let body=x.body;
        const qualifier=[...x.label.matchAll(stageQualifier)].map(m=>m[0]).join('');
        if(!body && rows[index+1] && !labelAndBody(rows[index+1]) && !sceneHeading(rows[index+1]) && !stageLine(rows[index+1])) body=rows[++index];
        if(body || !x.bracket){
          const entry=addLine(qualifier+body,names,'line',raw);
          if(x.weak)for(const n of names){
            const item=rosterKeys.get('actor:'+keyOf(n));
            if(item?.proof?.line===entry.id)item.proof.via='署名推断';
          }
          continue;
        }
      }
    }
    if(!begin && !stageLine(s) && rows.slice(index+1,index+5).some(t=>sceneHeading(t) || listHeading(t))) {
      if(!index && s.length<45 && !/[，。？！]/.test(s)) book.title=s;
      else preamble.push(newLine(raw,'text'));
      continue;
    }
    const direction=stageLine(s) || /(?:上场|下场|走进|走向|退场|从.*入|登场|鞠躬|转身|冲进|走上|舞台上|台中央|放着|摆着|幕开|跑下|推门|拿起|走到|递给|坐下|离场|手持|掏出|取出)/.test(s);
    addLine(raw,[],direction?'direction':'text');
  }
  if(preamble.length){
    const first=book.scenes[0]||ensureScene();
    first.lines=preamble.concat(first.lines);
  }
  if(!book.scenes.length && !book.roster.length) throw Error('没能辨认出正文，请检查文档格式。');
  ensureSceneIfEmpty(book);
  // Explicit prop lists take precedence over later guesses, even if printed after the play.
  for(const {line,stage} of deferred) {
    if(line.kind!=='direction')continue;
    for(const name of impliedActors(stage)) {
      if(rosterKeys.has('prop:'+keyOf(name)))continue;
      register('actor',name,'出场推断',stage,line);
    }
  }
  const listed=book.roster.filter(e=>e.kind==='prop');
  for(const {stage,line} of deferred) {
    for(const n of inferProps(stage)) {
      if (rosterKeys.has('actor:'+keyOf(n)) || listed.some(e=>e.name.includes(n)||n.includes(e.name))) continue;
      register('prop',n,'动作推断',stage,line);
    }
  }
  for(const [e,qty] of quantities)setPropCount(book,[e],e.name,qty);
  return book;
}
