// Read-only comparison of a reference and an automatically saved rehearsal copy.
const fs=require('node:fs'),assert=require('node:assert/strict');
const [oldFile,newFile]=process.argv.slice(2);
const [a,b]=[oldFile,newFile].map(p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')));
const cast=x=>x.roster.filter(e=>e.kind==='actor').map(e=>[e.name,[...(e.aliases||[])].sort()]).sort();
const props=x=>x.roster.filter(e=>e.kind==='prop').map(e=>e.name);
const project=x=>x.scenes.map(s=>s.lines.map(l=>[s.title,l.kind,l.text,l.who.map(id=>x.roster.find(e=>e.id===id)?.name)]));
assert.equal(a.original===b.original,true,'different source');
const expected=project(a),actual=project(b);
const counts=expected.map((sc,i)=>({scene:a.scenes[i].title,total:sc.length,actual:actual[i]?.length,
 matches:sc.filter((l,j)=>JSON.stringify(l)===JSON.stringify(actual[i]?.[j])).length}));
console.table(counts);
console.log({roles:cast(b),lines:actual.flat().length,speech:actual.flat().filter(l=>l[1]==='line').length,
  flags:b.scenes.flatMap(s=>s.lines).filter(l=>l.flag).length,
  referenceOnly:props(a).filter(p=>!props(b).includes(p)),newOnly:props(b).filter(p=>!props(a).includes(p))});
assert.deepEqual(cast(b),cast(a));
assert.equal(JSON.stringify(expected)===JSON.stringify(actual),true,'scene, type, content or speaker differs');
