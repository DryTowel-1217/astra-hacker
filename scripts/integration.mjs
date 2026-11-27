import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'astra-integration-')),url='http://localhost:3017';
const testAdminPassword='integration-test-admin-only';
const server=spawn(process.execPath,['server/index.js'],{env:{...process.env,PORT:'3017',LEADERBOARD_FILE:join(dir,'scores.json'),ASTRA_ADMIN_PASSWORD:testAdminPassword},stdio:['ignore','pipe','pipe']});
server.stderr.on('data',d=>process.stderr.write(d));
async function run(script){await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[script],{env:{...process.env,TEST_URL:url,TEST_ADMIN_PASSWORD:testAdminPassword},stdio:'inherit'});child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(Error(`${script}: ${code}`)));});}
try{
  let ready=false;
  for(let i=0;i<80;i++){try{ready=(await fetch(url+'/api/health')).ok;}catch{}if(ready)break;await new Promise(r=>setTimeout(r,100));}
  if(!ready)throw Error('Test server did not start');
  await run('scripts/smoke.mjs');await run('scripts/arcade-smoke.mjs');
}finally{
  const closed=new Promise(resolve=>server.once('exit',resolve));server.kill();await closed;
  rmSync(dir,{recursive:true,force:true});
}
