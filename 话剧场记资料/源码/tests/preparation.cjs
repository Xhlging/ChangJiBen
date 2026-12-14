// Recreate the reported crowded opening using an isolated offline profile.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const data=path.resolve(__dirname,'../..');
const out=fs.mkdtempSync(path.join(process.env.TEMPJOB||os.tmpdir(),'stage-preset-'));
const old=process.argv.includes('--before');
const backup=path.join(data,'升级前备份','2026-12-14-预置分离前');
const exe=process.env.CHROME||'C:/Program Files/Google/Chrome/Application/chrome.exe';
console.log(out);
async function run(){
  const browser=await chromium.launch({executablePath:exe,headless:true,chromiumSandbox:true});
  const page=await browser.newPage({offline:true,viewport:{width:1710,height:1010},acceptDownloads:true});
  const errors=[];
  page.setDefaultTimeout(5500);
  page.on('pageerror',e=>errors.push(String(e)));
  const loc=s=>page.locator(s),click=s=>loc(s).click(),key=k=>page.keyboard.press(k);
  const shot=n=>page.screenshot({path:path.join(out,n+'.png')});
  const saved=()=>page.waitForFunction(()=>document.querySelector('#save').innerText.includes('已存'));
  const pt=q=>page.evaluate(([x,y])=>{
    const c=new DOMPoint(x,y).matrixTransform(document.querySelector('#floor').getScreenCTM());
    return [c.x,c.y];
  },q);
  const drag=async(from,...points)=>{
    if(Array.isArray(from))await page.mouse.move(...await pt(from));
    else await loc(from).hover();
    await page.mouse.down();
    for(const q of points)await page.mouse.move(...await pt(q),{steps:5});
    await page.mouse.up();
  };
  const token=name=>'.token:has-text("'+name+'")',obj=name=>'#floor [data-item]:has-text("'+name+'")';
  const pos=name=>loc(obj(name)).evaluate(t=>{const m=t.transform.baseVal.consolidate().matrix;return [m.e,m.f];});
  const near=async(name,x,y)=>{const [a,b]=await pos(name);assert(Math.hypot(a-x,b-y)<4,JSON.stringify({name,a,b,x,y}));};
  const exported=async label=>{
    const pending=page.waitForEvent('download');await click('#export');
    const f=path.join(out,label+'.json');await (await pending).saveAs(f);return JSON.parse(fs.readFileSync(f,'utf8'));
  };
  const count=async n=>assert.match(await loc('#actionCount').innerText(),new RegExp('· '+n+' 步'));
  const open=async f=>{await loc('#bookFile').setInputFiles(f);await page.waitForFunction(()=>document.querySelector('#notice').innerText.includes('已打开场记副本'));await saved();};
  try{
    await page.goto(pathToFileURL(path.join(old?backup:data,'场记本.html')).href);
    await saved();
    await click('#moreImport');
    await loc('#paste').fill('人物：罗伯特、凯萨琳、哈尔、克莱尔\n道具：水瓶、钥匙\n第一场\n罗伯特：我在这里。\n凯萨琳：听到了。\n哈尔：开始吧。\n克莱尔：灯亮了。');
    await click('#ok');await loc('#row0:has-text("我在这里")').waitFor();
    await click('#stageOptions');await loc('#metric').check();await loc('#met0').fill('20');await click('#ok');
    await click('#spread');await key('Escape');
    await click('#setAdd');await loc('#template').selectOption({label:'平台'});
    await loc('#sw').fill('8');await loc('#sd').fill('5');await loc('#sh').fill('0.3');await loc('#sf').fill('#a87c51');await click('#ok');await key('Escape');
    await drag([480,180],[633,158]);await click('#setup');
    for(const [name,p] of [['罗伯特',[618,185]],['凯萨琳',[344,245]],['哈尔',[265,330]],['克莱尔',[410,350]]])await drag(token(name),p);
    await drag(token('水瓶'),[455,100]);await drag(token('钥匙'),[350,122]);
    for(let i=0;i<13;i++)await drag(await pos('罗伯特'),[625+i%3*5,187]);
    await saved();await shot('opening');
    console.log('Opening',await loc('#actionCount').innerText(),await loc('#people .objectName').allTextContents(),await loc('#people .objectName').evaluateAll(ns=>ns.map(n=>[n.getAttribute('x'),n.getAttribute('y')])));
    if(old)return;
    await count(0);assert(await loc('#play').isDisabled());
    assert.equal(await loc('#people .objectName').count(),0);
    assert.equal(await loc(obj('罗伯特')+' .actorName').textContent(),'罗伯特');
    const before=await exported('prepared'),first=before.scenes[0].lines[0];
    assert.equal(Object.keys(first.preset).length,7);assert.deepEqual(first.moves,{});
    await click('#propNames');assert.equal(await loc('#floor .objectName').count(),1);
    await click('#setNames');await click('#actorStyle');await page.reload();await saved();
    assert.equal(await loc('#floor .objectName').count(),0);
    assert.equal(await loc(obj('罗伯特')+' .actorName').textContent(),'特');
    await click('#stageOptions');await loc('#vf-shortNames').uncheck();await click('#ok');
    assert.deepEqual(await exported('unchanged'),before);
    await click('#draw');await drag(await pos('罗伯特'),[750,200]);await count(1);
    await click('#setup');await near('罗伯特',625,187);
    await drag(await pos('罗伯特'),[570,220]);await count(1);await click('#draw');
    await near('罗伯特',750,200);
    assert(Math.abs(Number(await loc('#trails circle').getAttribute('cx'))-570)<4);
    await click('#row1');await near('罗伯特',750,200);await count(0);
    await click('#buildSet');await drag([560,140],[520,140]);await count(0);
    await click('#draw');await click('#recordSets');await drag([520,140],[550,140]);await count(1);
    await click('#row2');assert.equal(await loc('#recordSets').getAttribute('aria-pressed'),'false');
    await open(path.join(data,'项目交接','窗边的灯.场记.json'));
    await click('#sequence summary');const original=await exported('original');
    const oldSteps=original.scenes[0].lines[0].steps;
    await click('[data-seq=prepare]');const n=Number(await loc('#prepareUntil').inputValue());
    assert(n>0&&n<oldSteps.length);await click('#ok');await count(oldSteps.length-n);
    const result=await exported('folded');assert.deepEqual(result.scenes[0].lines[0].steps,oldSteps.slice(n));
    await click('#undo');assert.deepEqual((await exported('undo')).scenes,original.scenes);
    await click('#redo');await saved();await page.reload();await saved();await count(oldSteps.length-n);
    console.log('PASS preparation, names, persistence, recording, conversion, undo and reload');
    assert.deepEqual(errors,[]);
  }catch(e){await shot('failure');console.log(errors,(await loc('body').innerText()).slice(-750));throw e;}
  finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
