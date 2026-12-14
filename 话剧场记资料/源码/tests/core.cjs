'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const files=['model','parser','example','ai'];
const names=['newBook','newScene','parseScript','validateBook','demoBook','newLine','formation','splitSceneAt','routeLength','simplify','membersInScene','needsCheck','makeJob','chatRequest','readAnswer','checkSuggestions','prepareAICopy','removeMember'];
const api=new Function('"use strict";\n'+files.map(f=>fs.readFileSync(path.resolve(__dirname,'../'+f+'.js'),'utf8')).join('\n')+'\nreturn {'+names.join(',')+'}')();
let passed=0;
function test(name,fn){try{fn();passed++;console.log('PASS',name);}catch(e){console.error('FAILED',name);throw e;}}
const parse=s=>api.validateBook(api.parseScript(s,'本地测试.docx'));
const cast=b=>b.roster.filter(e=>e.kind==='actor').map(e=>e.name);
const props=b=>b.roster.filter(e=>e.kind==='prop').map(e=>e.name);
const who=(b,i)=>b.scenes[0].lines[i].who.map(id=>b.roster.find(e=>e.id===id).name);
test('DOCX sample normalized rows',()=>{
  const b=api.validateBook(api.demoBook());
  assert.deepEqual(cast(b),['小满','老周','站长']);assert.deepEqual(props(b),['长椅','皮箱','车票','围巾']);
  assert.deepEqual(b.roster.filter(api.needsCheck).map(e=>e.name),['围巾']);
  assert.equal(b.scenes.length,2);
  assert.deepEqual(api.membersInScene(b,b.scenes[0]).map(e=>e.name),['小满','老周']);
});
test('qualifiers, brackets and non-speaking actor',()=>{
  const b=parse('【第一幕】\n【第一场：屋内】\n【人物】张三、李四\n张三（拿起茶杯）：你来啦！\n李四  （拉开椅子）坐吧。\n（王五提着一盏油灯上场。）');
  assert.equal(b.scenes[0].title,'第一幕 · 第一场　屋内');
  assert.deepEqual(cast(b),['张三','李四','王五']);assert.equal(b.roster[2].proof.via,'出场推断');
  assert.deepEqual(props(b),['茶杯','椅子','油灯']);
});
test('cast bios, punctuated and counted props',()=>{
  const b=parse('《夜归》\n人物表：\n林青——女，32 岁，记者\n周阳——男，三十岁，医生\n守夜人：男，六十多岁。\n道具清单：雨伞两把、信封×2、旧皮箱1只\n第一幕·第一场 书房\n林青 （从包里掏出一张车票）我是来找人的。\n周阳（对林青）：我当然知道。');
  assert.deepEqual(cast(b),['林青','周阳','守夜人']);
  assert.deepEqual(props(b),['雨伞 1','雨伞 2','信封 1','信封 2','旧皮箱','车票']);
  assert.equal(b.scenes[0].lines[0].text,'（从包里掏出一张车票）我是来找人的。');
});
test('only directions supply extra prop suggestions',()=>{
  const b=parse('时间：早晨\n地点：家中\n第一场\n小明：我想起一把雨伞和你那台电话机。\n【音效】电话响起。\n【灯光】暖色。\n（她把钥匙放进皮箱。）');
  assert.deepEqual(cast(b),['小明']);assert.deepEqual(props(b),['钥匙','皮箱']);
  assert.equal(b.scenes[0].lines[0].text,'时间：早晨');
});
test('spaced names, independent paragraphs, duplicate alias keys',()=>{
  const b=parse('人物介绍\n阿明：王家长子，二十六岁，留洋归来。\n小兰：妹妹，十七岁。\n道具\n木椅 两把\n书桌 一张\n第一场\n阿　明　　你为什么还不回去？\n小 兰　因为还有你。\n（阿明从桌上拿起一封信，递给小兰。）\n阿明\n我看见了。');
  assert.deepEqual(cast(b),['阿明','小兰']);assert.equal(b.scenes.length,1);
  assert.deepEqual(who(b,0),['阿明']);assert.deepEqual(who(b,1),['小兰']);assert.deepEqual(who(b,3),['阿明']);
  assert.deepEqual(props(b),['木椅 1','木椅 2','书桌','信']);
});
test('group dialogue and script titles',()=>{
  const b=parse('话剧《春日》\n第一幕\n第一场　夜\n人物：甲、乙、丙\n甲：我在门口等。\n乙（冲丙） 你呀！\n甲、乙（齐）：走！\n丙 （提起行李箱）好。\n甲\n慢点。\n［丙拿出怀表看了看，又把钥匙放在桌上。］');
  assert.equal(b.title,'春日');assert.deepEqual(who(b,2),['甲','乙']);
  assert.deepEqual(props(b),['行李箱','怀表','钥匙']);
});
test('metadata, mixed punctuation, quantities and acts',()=>{
  const b=parse('剧本名称：《夏夜》\n【剧中人物】\n小玲——18岁，学生。\n小峰——20岁。\n【道具】\n1. 手机（黑色）\n2. 信封 x 2\n【场景一：家】\n小玲：等等。\n小峰：去哪？\n第二幕\n第二场 码头\n小玲: 上船。');
  assert.equal(b.title,'夏夜');assert.deepEqual(cast(b),['小玲','小峰']);assert.deepEqual(props(b),['手机','信封 1','信封 2']);
  assert.equal(b.scenes.length,2);assert.match(b.scenes[1].title,/第二幕/);
});
test('stage-only entrances and multiple names',()=>{
  const b=parse('第一幕 第一场\n舞台提示：张三在看报纸，李四拿着一把黑伞。\n张三：快走吧。\n路人甲上场。\n[小女孩和小男孩从左侧跑上。]\n（母亲坐在桌旁。）');
  assert.deepEqual(cast(b),['张三','李四','路人甲','小女孩','小男孩','母亲']);
});
test('blank document is not a project',()=>assert.throws(()=>parse('\n \r\n　'),/没有读到/));
test('common archive errors fail closed',()=>{
  for(const breakIt of [
    b=>b.version=2,b=>b.scenes[0].lines[0].who=['a_missing'],
    b=>b.roster[0].id=b.roster[1].id,b=>b.scenes[0].lines=[],
    b=>b.scenes[0].lines[0].moves[b.roster[0].id]={at:[-1,88]},
    b=>b.scenes[1].lines[4].moves[b.roster[0].id].path=[[Infinity,99]]
  ]){
    const b=api.demoBook();breakIt(b);assert.throws(()=>api.validateBook(b),/格式/);
  }
});
test('previous endpoint is inherited, exits are not',()=>{
  const b=api.demoBook(),s=b.scenes[1],id=b.roster[0].id;
  s.lines[1].moves[id].path.push([230,312]);
  assert.deepEqual(api.formation(s,4).get(id).start,[230,312]);
  assert.deepEqual(api.formation(s,5).get(id).end,[604,307]);
  s.lines[5].moves[id]={out:true};assert(!api.formation(s,6).has(id));
});
test('manual split retains formation and current route',()=>{
  const b=api.demoBook(),before=api.formation(b.scenes[1],4);
  api.splitSceneAt(b,1,4,'另一场');api.validateBook(b);
  const after=api.formation(b.scenes[2],0);
  assert.equal(before.size,after.size);
  for(const [id,p] of before)for(const k of ['start','end','path','angle'])assert.deepEqual(after.get(id)[k],p[k]);
});
test('conflicting alias merges retain both routes',()=>{
  const b=api.demoBook(),orig=structuredClone(b);
  assert.throws(()=>api.removeMember(b,b.roster[0].id,b.roster[1].id),/同一句/);assert.deepEqual(b,orig);
});
test('curves retain corners and final point',()=>{
  const points=[[10,10],[20,10],[100,10],[100,50],[100,60],[100,85],[22,85]];
  assert.deepEqual(api.simplify(points),[[10,10],[100,10],[100,85],[22,85]]);
});
test('large play, batching and only current scene',()=>{
  const b=parse('第一场\n'+Array.from({length:1500},(_,i)=>(i%2?'乙':'甲')+'：第'+i+'句').join('\n')+'\n第二场\n丙：走。');
  const job=api.makeJob(b,'all',0);
  assert.equal(job.chunks.flat().length,1501);assert(job.chunks.every(c=>c.length<=56));
  assert.deepEqual(job.refs.map(x=>x.row.n),Array.from({length:1501},(_,i)=>i+1));
  assert.equal(api.makeJob(b,'scene',1).refs.length,1);
});
test('AI payload does not include movements, notes or archive text',()=>{
  const b=api.demoBook();b.scenes[1].lines[1].note='秘密';b.original='排练资料';
  const batch=api.makeJob(b,'scene',1).chunks[0];
  for(const protocol of ['json_schema','json_object','prompt']){
    const req=api.chatRequest({model:'fixture',protocol},batch);
    assert(!/秘密|排练资料|moves|origin|檐下/.test(req.messages[1].content));
    assert.equal(req.response_format?.type,protocol==='prompt'?undefined:protocol);
  }
});
test('malformed or truncated API output cannot write a project',()=>{
  for(const sample of ['[]','{}','not-json','{"roles":[]}','{"roles":null,"props":[],"lines":[],"scenes":[]}']){
    assert.throws(()=>api.readAnswer(JSON.stringify({choices:[{message:{content:sample}}]})));
  }
  assert.throws(()=>api.readAnswer('{"choices":[{"finish_reason":"length"}]}'),/截断/);
  assert.throws(()=>api.readAnswer('{"choices":[{"message":{"refusal":"no"}}]}'),/没有处理/);
});
test('AI corrections require exact evidence and isolate the original',()=>{
  const b=parse('第一场\n【老何站在窗前，擦着老式留声机。】\n新客　请问有人吗？\n午后\n无言。');
  b.roster=b.roster.filter(i=>i.name!=='留声机');
  const batch=api.makeJob(b,'all',0).chunks[0],orig=structuredClone(b);
  const answer={roles:[{name:'客人',at:40,quote:'客人'}],props:[{name:'留声机',at:1,quote:'老式留声机'},{name:'飞船',at:2,quote:'飞船'}],
    lines:[{at:4,kind:'direction',speaker:''},{at:3,kind:'speech',speaker:'虚构演员'}],scenes:[{at:3,title:'午后'}]};
  const review=api.checkSuggestions(b,[{batch,answer}]);
  assert.equal(review.ignored,3);assert.equal(review.wishes.length,3);
  const copy=api.prepareAICopy(b,review.wishes);
  assert.equal(copy.scenes.length,2);assert.equal(copy.scenes[1].lines[1].kind,'direction');assert(props(copy).includes('留声机'));
  assert.deepEqual(b,orig);assert.notEqual(b.id,copy.id);
});

test('full mode includes raw cast and distant lines once, scene mode excludes deleted text',()=>{
  const b=parse('人物：赵山、母亲\n第一场\n'+('赵山：回来吧。\n').repeat(120)+'第二场\n母亲：小山！');
  b.original+='删改前';b.scenes[0].lines[1].note='不可上传';
  const job=api.makeJob(b,'full',0);assert.equal(job.chunks.length,1);
  const body=JSON.parse(api.chatRequest({},job.chunks[0]).messages[1].content);
  assert.equal(body.original,b.original);assert.equal(body.rows.length,121);
  assert(!JSON.stringify(body).includes('不可上传'));
  assert(!api.chatRequest({},api.makeJob(b,'scene',1).chunks[0]).messages[1].content.includes('删改前'));
});
test('interleaved cues, nickname, false actor and prop, scene boundaries',()=>{
  const b=parse('人物：陈禾、母亲、回声\n道具：汽笛\n第一场\n母亲：小禾，回来！\n小禾：别急。（转身）妈！【停顿】我来了。\n［回声，汽笛响起。］\n午后\n陈禾：走。');
  const batch=api.makeJob(b,'full',0).chunks[0],before=structuredClone(b);
  const parts=['别急。','（转身）','妈！','【停顿】','我来了。'].map((text,i)=>({kind:i%2?'direction':'speech',text}));
  const answer={roles:[],props:[],lines:[],scenes:[{at:4,title:'午后'}],splits:[{at:2,parts}],
    aliases:[{at:1,name:'小禾',target:'陈禾',quote:'小禾，回来！',reason:'母亲呼唤后应答'}],
    removals:['回声','汽笛'].map((name,i)=>({at:3,name,kind:i?'prop':'actor',quote:name,reason:'音效'}))};
  const review=api.checkSuggestions(b,[{batch,answer}]);assert.equal(review.ignored,0);
  const copy=api.prepareAICopy(b,review.wishes);
  assert.deepEqual(b,before);assert.deepEqual(cast(copy),['陈禾','母亲']);assert.deepEqual(props(copy),[]);
  assert.deepEqual(copy.roster[0].aliases,['小禾']);assert.equal(copy.scenes[1].lines[0].text,'午后');
  assert.deepEqual(copy.scenes[0].lines.slice(1,6).map(l=>l.kind),['line','direction','line','direction','line']);
  assert.equal(copy.scenes[0].lines.slice(1,6).map(l=>l.text).join(''),b.scenes[0].lines[1].text);
  for(const i of [1,3,5])assert.deepEqual(who(copy,i),['陈禾']);
  parts[0].text='改写';answer.aliases[0].target='假名';answer.removals[0].quote='无依据';
  assert.equal(api.checkSuggestions(b,[{batch,answer}]).ignored,3);
});
test('silent entrants and transferred items survive contradictory removals',()=>{
  const b=parse('第一场\n［送货员默默上场，递给苏齐一张地图，退场。］\n［苏齐从袋中取出信封。］');
  assert(cast(b).includes('送货员'));assert(!cast(b).includes('苏齐从袋中'));assert(props(b).includes('地图'));
  const batch=api.makeJob(b,'full',0).chunks[0];
  const answer={roles:[{at:1,name:'地图',quote:'一张地图'}],props:[],scenes:[],lines:[],
    removals:[{at:1,kind:'actor',name:'送货员',quote:'送货员',reason:'不应删除，撤回此条'}]};
  const review=api.checkSuggestions(b,[{batch,answer}]);
  assert.equal(review.wishes.length,0);
});
test('exact misplaced alias evidence, duplicate bylines, cue fallback and dialogue-only nouns',()=>{
  const b=parse('人物：顾静\n第一场\n顾静：昨天我想买一辆汽车。\n顾姐：听。（停顿）听见了？\n顾静：书名是《雨（停顿）》。\n顾静：我说的是——\n以后再问。');
  const batch=api.makeJob(b,'full',0).chunks[0];
  const answer={roles:[],props:[{name:'汽车',quote:'汽车',at:1}],scenes:[],
    lines:[{at:2,kind:'speech',speaker:'顾静'}],aliases:[{at:1,name:'顾姐',target:'顾静',quote:'顾姐：听。',reason:'同一人'}]};
  const review=api.checkSuggestions(b,[{batch,answer}]);
  const c=api.prepareAICopy(b,review.wishes.filter(w=>!w.manual));
  assert.deepEqual(cast(c),['顾静']);assert(!props(c).includes('汽车'));
  assert.equal(c.scenes[0].lines.length,7);assert.equal(c.scenes[0].lines[2].kind,'direction');
  assert.deepEqual(who(c,6),['顾静']);assert.equal(c.scenes[0].lines[4].text,'书名是《雨（停顿）》。');
});
test('explicit self identification outranks an incompatible alias, negation does not',()=>{
  for(const phrase of ['这是我的小名','这不是我的小名']){
    const b=parse('人物：刘洋、刘玲\n第一场\n刘洋：豆豆。'+phrase+'。\n豆豆：来啦。');
    const batch=api.makeJob(b,'full',0).chunks[0];
    const answer={roles:[],props:[],lines:[],scenes:[],aliases:[{at:2,name:'豆豆',target:'刘玲',quote:'豆豆',reason:'猜测'}]};
    const c=api.prepareAICopy(b,api.checkSuggestions(b,[{batch,answer}]).wishes);
    assert.deepEqual(who(c,1),[phrase.includes('不')?'刘玲':'刘洋']);
  }
});
test('all bylines plus nickname explanation create one reference',()=>{
  const b=parse('人物：林晨、宋秋\n第一场\n宋秋：她的小名叫蓝蓝。\n蓝蓝：你知道呀。');
  const batch=api.makeJob(b,'full',0).chunks[0];
  const answer={roles:[],props:[],scenes:[],lines:[{at:2,speaker:'林晨',kind:'speech'}]};
  const c=api.prepareAICopy(b,api.checkSuggestions(b,[{batch,answer}]).wishes.filter(w=>!w.manual));
  assert.deepEqual(who(c,1),['林晨']);assert.deepEqual(c.roster[0].aliases,['蓝蓝']);
});
test('nested carriers follow rotations, handoff, release and exit',()=>{
  const sc={lines:[
    {moves:{desk:{at:[200,200]},cup:{at:[230,200],parent:'desk',offset:[30,0]},person:{at:[100,120]}}},
    {moves:{desk:{angle:270}}},
    {moves:{cup:{parent:'person',offset:[40,0]},person:{origin:[100,120],path:[[500,220]]}}},
    {moves:{cup:{parent:null,at:[300,300]},person:{out:true}}},
    {moves:{}}
  ]};
  assert.deepEqual(api.formation(sc,1).get('cup').end,[200,230]);
  assert.deepEqual(api.formation(sc,2).get('cup').end,[540,220]);
  assert.deepEqual(api.formation(sc,4).get('cup').end,[300,300]);
  assert(!api.formation(sc,4).has('person'));
});
test('reduce noisy freehand samples and keep sharp reversal',()=>{
  const points=Array.from({length:250},(_,i)=>[100+i*2,240+90*Math.sin(i/50)+2*Math.sin(i*3)]);
  const route=api.simplify(points);
  console.log('Path nodes: old',api.simplify(points,1.5).length,'new',route.length);
  assert(route.length<25);assert.deepEqual(route.at(-1),points.at(-1));
  assert.deepEqual(api.simplify([[0,0],[20,0],[100,0],[0,0]]),[[0,0],[100,0],[0,0]]);
});
test('same cue pickup, handoff, exit, split scene, delete and reload',()=>{
  const b=api.demoBook(),s=b.scenes[1],[a,z,,desk,bag]=b.roster.map(e=>e.id);
  const carry=parent=>({moves:{[bag]:{at:[100,120],parent,offset:[36,-15],fixed:true,basis:{ratio:1,scale:[1,1]}}}});
  s.lines[1].steps=[carry(a),{moves:{[a]:{origin:[455,381],path:[[500,300]]}}},carry(z),{moves:{[z]:{at:[420,200]}}}];
  s.lines[2].steps=[{moves:{[desk]:{angle:225}}}];
  s.lines[3].steps=[{moves:{[z]:{out:true}}}];
  api.validateBook(b);
  assert.deepEqual(api.formation(s,1).get(bag).end,[456,185]);
  assert.equal(api.formation(s,3).get(bag).out,true);
  assert(!api.formation(s,4).has(bag));
  api.splitSceneAt(b,1,2,'换场');
  const c=api.validateBook(JSON.parse(JSON.stringify(b)));
  assert.deepEqual(api.formation(c.scenes[2],0).get(bag).end,[456,185]);
  assert.equal(api.formation(c.scenes[2],1).get(bag).out,true);
  api.removeMember(c,z);api.validateBook(c);
  assert.equal(api.formation(c.scenes[2],0).get(bag).parent,null);
});
test('multi-step safety: malformed move, cycle and invalid metric',()=>{
  const b=api.demoBook(),s=b.scenes[1],[,,,chair,bag]=b.roster.map(e=>e.id);
  s.lines[1].steps=[{moves:{[chair]:{parent:bag,offset:[0,0]},[bag]:{parent:chair,offset:[1,1]}}}];
  const p=api.formation(s,1);
  assert(!p.get(chair).parent||!p.get(bag).parent);
  s.lines[1].steps[0].moves[bag].at=[-1,2];assert.throws(()=>api.validateBook(b));
  delete s.lines[1].steps;b.metric={w:12,d:8,g:0};assert.throws(()=>api.validateBook(b));
});
console.log('Checks passed:',passed);
