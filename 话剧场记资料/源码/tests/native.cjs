'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict');
const {spawn,execFileSync}=require('node:child_process');
const data=path.resolve(__dirname,'../..'),root=path.dirname(data),lib=path.join(data,'运行组件');
const work=fs.mkdtempSync(path.join(process.env.TEMPJOB||os.tmpdir(),'test-native-'));
const dlls=['Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll'];
for(const dll of dlls)fs.copyFileSync(path.join(lib,dll),path.join(work,dll));
fs.copyFileSync(path.join(data,'示例台本','末班车.docx'),path.join(work,'fixture.docx'));
console.log(work);
const harness=path.join(work,'NativeCheck.exe');
const run=(filename,...args)=>execFileSync(filename,args,{cwd:work,windowsHide:true,stdio:'inherit'});
run(path.join(process.env.WINDIR,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),'/nologo','/target:exe','/platform:x64','/codepage:65001','/r:System.Web.Extensions.dll',
   ...dlls.map(n=>'/r:'+n),'/out:'+harness,path.join(__dirname,'NativeCheck.cs'));
let n=0,errors=[];
const mock=http.createServer((req,res)=>{
  let body='';req.setEncoding('utf8');req.on('data',b=>body+=b);
  req.on('end',()=>{
    try{
      n++;
      console.log('Mock request '+n);
      assert.equal(req.method,'POST');assert.equal(req.url,'/v1/chat/completions');
      assert.equal(req.headers.authorization,'Bearer only-a-fake-fixture');
      assert(!body.includes('private-note-marker'));assert(!body.includes('only-a-fake-fixture'));
      const request=JSON.parse(body);
      assert.equal(request.model,'test-structure');
      const data=JSON.parse(request.messages[1].content).rows;
      assert.equal(data.length,n===1?14:17);assert(data.every(r=>!r.moves&&!r.note));
      const fmt=request.response_format;
      if(n===1){
        assert.equal(fmt.type,'json_schema');assert.equal(fmt.json_schema.strict,true);
        assert.deepEqual(fmt.json_schema.schema.required,['roles','props','lines','scenes','splits','aliases','removals']);
      }else if(n===2)assert.equal(fmt.type,'json_object');
      else assert.equal(fmt,undefined);
      const row=data.find(t=>t.body.includes('汽笛响起'));
      const result={roles:[],lines:[],props:n===1?[{name:'不存在的东西',at:2,quote:'不存在的东西'}]:[],scenes:[]};
      if(n===1){
        const input=JSON.parse(request.messages[1].content);
        assert(!input.original);assert(!data.some(r=>r.body.includes('檐下')));assert(input.roster.some(e=>e.name==='站长'));
        const l=data.find(r=>r.body.includes('等一下')&&r.body.includes('转身'));
        result.splits=[{at:l.n,parts:[{kind:'speech',text:'小满，'},{kind:'direction',text:'（转身）'},{kind:'speech',text:'等一下。'}]}];
        result.aliases=[{at:data.find(r=>r.body.includes('爸，')).n,name:'爸',target:'老周',quote:'爸，',reason:'小满呼唤父亲，老周随即回应。'}];
        assert(input.roster.some(e=>e.name==='汽笛'));
        result.removals=[{at:row.n,kind:'prop',name:'汽笛',quote:'汽笛响起',reason:'此处仅为音效。'}];
      }
      if(n===2||n===5){res.writeHead(401);res.end('denied');return;}
      const reply=()=>{if(!res.destroyed){res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({choices:[{message:{content:n===3?'bad-json':JSON.stringify(result)},finish_reason:'stop'}]}));}};
      if(n===4){
        fs.writeFileSync(path.join(work,'request-started'),'');
        setTimeout(reply,1200);
      }else reply();
    }catch(e){errors.push(String(e));console.error(e);res.writeHead(500);res.end('invalid');}
  });
});
mock.listen(0,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+mock.address().port;
 const child=spawn(harness,[path.join(root,'场记本.exe'),work,url,lib],{windowsHide:true,stdio:'inherit',cwd:work});
 const timer=setTimeout(()=>{errors.push('native timeout');child.kill();},50000);
 child.on('exit',code=>{
   clearTimeout(timer);mock.close();
   console.log({code,n,errors});
   process.exitCode=code===0 && n===6 && !errors.length?0:1;
 });
});
