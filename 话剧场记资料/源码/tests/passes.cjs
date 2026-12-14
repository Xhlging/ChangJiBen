const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const api=new Function(['model','parser','ai','passes'].map(n=>fs.readFileSync(path.join(__dirname,'..',n+'.js'),'utf8')).join('\n')+
  ';return {reviewScenes,playSource,playRequest,playAnswer,assemblePlay}')();
const source={title:'港口',source:'港口.docx',note:'不应上传'};
const job=api.playSource('目录\n第一景\t2\n第二景\t9\n角色\n江雪（Sue, Su）▶二十岁\n顾明（Ming）▶三十岁\n第一幕\n第一景\n港口。\n江：等一等。（站起）别走。\n我们再谈谈。\n第二景\n深夜。\n顾 明：是你。\n（江雪把信封\n递给顾明。）\n雪：再见。');
assert.deepEqual(job.scenes.map(x=>x.title),['第一幕 · 第一景','第一幕 · 第二景']);
const cast=[{name:'江雪',aliases:['江']},{name:'顾明',aliases:['顾','雪']}];
const answers=[{cast,scenes:[]},{props:[],fixes:[]},{props:[],fixes:[]},{cast,props:[{name:'飞船',at:2,quote:'飞船'}],fixes:[]}];
for(let i=0;i<4;i++){
  const payload=api.playRequest({model:'demo',protocol:'json_schema'},job,i,answers.slice(0,i));
  assert(!JSON.stringify(payload).includes(source.note));
  if(i===1)assert(!payload.messages[1].content.includes('深夜'));
  assert(payload.response_format.json_schema.strict);
}
const copy=api.assemblePlay(source,job,answers);
assert.deepEqual(copy.scenes[0].lines.map(l=>l.text),['港口。','等一等。','（站起）','别走。','我们再谈谈。']);
assert.equal(copy.scenes[1].lines[2].text,'（江雪把信封\n递给顾明。）');
assert.equal(copy.scenes[1].lines.at(-1).who[0],copy.roster[0].id);
assert(copy.roster[0].aliases.includes('Sue'));
assert(!copy.roster.some(e=>e.name==='飞船'));
const raw=JSON.stringify({choices:[{message:{content:JSON.stringify({props:[],fixes:[{at:2,kind:'direction'}]})}}]});
assert.equal(api.playAnswer(raw,1,2).fixes[0].speaker,'');
assert.throws(()=>api.playAnswer(raw,0,2));
console.log('PASS cast, scene boundaries, split directions, continuations, evidence and response validation');

const extra=api.playSource('人物：程晓、宋河\n第一场\n程晓（挥手）：我看过《渡口（修订版）》。【宋河走近】别走。\n宋河：等等！［拿起手电筒］\n（程晓把大钥匙和小钥匙递给宋河。）');
const roster=[{name:'程晓',aliases:[]},{name:'宋河',aliases:[]}];
const requested=['大钥匙','小钥匙'].map(name=>({at:5,name,quote:name}));
const another=api.assemblePlay(source,extra,[{cast:roster,scenes:[]},{props:requested,fixes:[]},{cast:roster,props:[...requested,{name:"手电筒",at:4,quote:"手电筒"}],fixes:[]}]);
assert.deepEqual(another.scenes[0].lines.map(l=>l.kind),['direction','line','direction','line','line','direction','direction']);
assert.equal(another.scenes[0].lines[1].text,'我看过《渡口（修订版）》。');
for(const name of ['大钥匙','小钥匙','手电筒'])assert(another.roster.some(e=>e.name===name));
console.log('PASS other play: qualifiers, quoted parentheses, mixed brackets and distinct props');

const mention=api.playSource('人物：林静\n第一场\n林：小苏昨天来过。博士，你好。\n（方宁上场。）');
const people=['林静','小苏','方宁'].map(name=>({name,aliases:name==='林静'?['林','静','博士']:[]}));
const draft=api.assemblePlay(source,mention,[{cast:people,scenes:[]},{props:[],fixes:[]},{cast:people,props:[],fixes:[]}]);
assert.deepEqual(draft.roster.filter(x=>x.kind==='actor').map(x=>x.name),['林静','方宁']);
assert.deepEqual(draft.roster[0].aliases,['林']);
(async()=>{
  const out=[{}],session={cancelled:false},calls=[];
  let busy=0,peak=0;
  await api.reviewScenes(7,out,session,async i=>{
    calls.push(i);peak=Math.max(peak,++busy);
    await new Promise(resolve=>setTimeout(resolve,8-i));busy--;
    if(i===2&&calls.filter(n=>n===2).length===1)throw Error('model_concurrency_exceeded');
    out[i]=i;
  });
  assert.equal(peak,3);
  assert.deepEqual(out.slice(1),[1,2,3,4,5,6,7]);
  assert.equal(calls.length,8);
  let count=0;
  await api.reviewScenes(7,[],session,async()=>{count++;session.cancelled=true});
  assert.equal(count,1);
  console.log('PASS evidence, ordered concurrency, throttling and cancellation');
})();

const luggage=api.playSource('人物：宋河\n第一场\n宋河：我没带雨伞。\n（宋河取出一枚徽章、两支粉笔、一张车票。）\n（他将蓝木箱搬上来，又把蓝箱推到门边。）\n（红木箱和蓝木箱并排。）\n（并没有电话。）');
const inventory=[
  {at:3,name:'雨伞',quote:'雨伞'},
  {at:4,name:'徽章',quote:'徽章'},
  {at:5,name:'蓝木箱',quote:'蓝木箱',aliases:['蓝箱','木箱']},
  {at:5,name:'蓝箱',quote:'蓝箱'},
  {at:6,name:'红木箱',quote:'红木箱',aliases:['木箱']},
  {at:7,name:'电话',quote:'电话'}
];
const checked=api.assemblePlay(source,luggage,[{cast:roster,scenes:[]},{props:[],fixes:[]},{cast:roster,props:inventory,fixes:[]}]);
const materials=checked.roster.filter(e=>e.kind==='prop');
assert.deepEqual(materials.map(e=>e.name).sort(),['徽章','粉笔 1','粉笔 2','车票','蓝木箱','红木箱'].sort());
assert(materials.every(e=>!e.aliases?.includes('木箱')));
assert.deepEqual(materials.find(e=>e.name==='蓝木箱').aliases,['蓝箱']);
assert(materials.every(e=>checked.scenes[0].lines.some(l=>l.id===e.proof.line&&l.kind==='direction')));
console.log('PASS enumeration, duplicate aliases, distinct props, negation and dialogue exclusion');

const lunch=api.playSource('人物：宋河\n第一场\n（宋河坐在长椅上，拿起装有梨和面包的托盘。）\n（拿起一瓶汽水、两支画笔。）');
const meal=api.assemblePlay(source,lunch,[{cast:roster,scenes:[]},{props:[],fixes:[]},{cast:roster,props:[{name:'装有梨和面包的托盘',at:3,quote:'托盘'}],fixes:[]}]);
assert.deepEqual(meal.roster.filter(e=>e.kind==='prop').map(e=>e.name).sort(),['梨','面包','托盘','长椅','汽水瓶','画笔 1','画笔 2'].sort());
console.log('PASS furniture, containers and individual contents');

const furniture=api.playSource('人物：宋河\n第一场\n（舞台上摆着两张木桌、四把椅子。）\n第二场\n（仍有两把椅子。）');
const chairs=api.assemblePlay(source,furniture,[{cast:roster,scenes:[]},{props:[],fixes:[]},{props:[],fixes:[]},{cast:roster,props:[],fixes:[]}]);
assert.equal(chairs.roster.filter(e=>e.propBase==='椅子').length,4);
assert.equal(chairs.roster.filter(e=>e.propBase==='木桌').length,2);
console.log('PASS furniture counts use maximum, not sum across scenes');
