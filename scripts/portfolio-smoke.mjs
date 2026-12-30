import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
const reservation = createServer();
await new Promise((resolve,reject)=>reservation.listen(0,'127.0.0.1',resolve).once('error',reject));
const port = reservation.address().port;
await new Promise(resolve=>reservation.close(resolve));
const root = 'http://127.0.0.1:'+port;
const child=spawn(process.execPath,['dist/index.js'],{
  env:{...process.env,NODE_ENV:'production',HOST:'127.0.0.1',PORT:String(port),OPENAI_API_KEY:''},stdio:['ignore','pipe','pipe']
});
let output='';
for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{output=(output+chunk).slice(-5000)});
const expectJson=async(path,status,options={})=>{
  const res=await fetch(root+path,{...options,signal:AbortSignal.timeout(5000)});
  assert.equal(res.status,status,path);
  return await res.json();
};
try{
  let live=false;
  for(let i=0;i<60;i++){
    try{const result=await expectJson('/api/health',200);if(result.status==='ok'){live=true;break}}catch{}
    if(child.exitCode!==null)break;
    await new Promise(r=>setTimeout(r,500));
  }
  assert.ok(live,'Review server did not start');
  const page=await fetch(root);
  assert.equal(page.status,200);assert.match(await page.text(),/<html/i);
  const problems=await expectJson('/api/problems',200);
  assert.ok(Array.isArray(problems)&&problems.length>0,'Seeded catalogue is empty');
  const identifier=problems[0].slug||problems[0].id;
  assert.equal(typeof identifier,'string');
  assert.ok(await expectJson('/api/problems/'+encodeURIComponent(identifier),200));
  const detailPage=await fetch(root+'/problems/'+encodeURIComponent(identifier));
  assert.equal(detailPage.status,200);assert.match(await detailPage.text(),/<html/i);
  assert.equal((await expectJson('/api/execute',503,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).code,'JUDGE_PAUSED');
  assert.equal((await expectJson('/api/submissions',503,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).code,'JUDGE_PAUSED');
  console.log('PASS homepage, health, catalogue, problem detail, both paused judge gates (loopback only)');
}catch(err){console.error(output);throw err}
finally{child.kill('SIGTERM')}
