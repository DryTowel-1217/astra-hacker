import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addAdminRoutes } from '../server/admin.js';
import { createLeaderboard } from '../server/leaderboard.js';
test('로컬 관리자는 배포 기록을 조회하며, 배포 인증 후에도 선택한 서버만 수정한다',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'astra-two-boards-'));
  const servers=[];
  async function fixture(name, deployment) {
    const store=createLeaderboard(join(folder,name+'.json'));
    const app=express();app.use(express.json());
    app.get('/api/leaderboard',(_req,res)=>res.json(store.list()));
    addAdminRoutes(app,store,name+'-password',()=>{},deployment);
    const server=createServer(app);servers.push(server);
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    return {store,origin:'http://127.0.0.1:'+server.address().port};
  }
  try {
    const remote=await fixture('remote'), local=await fixture('local',remote.origin);
    remote.store.record('같은이름',11);remote.store.record('다른이름',8);
    local.store.record('같은이름',3);
    let token;
    const admin=(path,method='GET',body)=>fetch(local.origin+'/api/admin/'+path,{
      method, headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:body && JSON.stringify(body),
    });
    assert.equal((await admin('deployed/leaderboard')).status,401);
    token=(await (await admin('login','POST',{password:'local-password'})).json()).token;
    const get=async path=>(await admin(path)).json();
    assert.deepEqual(await get('leaderboard'),local.store.list());
    assert.deepEqual(await get('deployed/leaderboard'),remote.store.list());
    remote.store.record('다른이름',14);
    assert.equal((await get('deployed/leaderboard'))[0].score,14);
    assert.equal((await admin('deployed/leaderboard','DELETE')).status,403);
    assert.equal((await admin('deployed/login','POST',{password:'local-password'})).status,403);
    assert.equal((await admin('deployed/login','POST',{password:'remote-password'})).status,200);
    assert.equal((await admin('deployed/player','DELETE',{name:'같은이름'})).status,200);
    assert.equal(remote.store.list().length,1);
    assert.equal((await admin('deployed/leaderboard','DELETE')).status,200);
    assert.deepEqual(remote.store.list(),[]);
    assert.equal(local.store.best('같은이름'),3);
    await admin('logout','POST');
    assert.equal((await admin('deployed/leaderboard')).status,401);
  } finally {
    for(const server of servers.reverse())await new Promise(resolve=>server.close(resolve));
    rmSync(folder,{recursive:true,force:true});
  }
});
test('관리자 인증 없이 삭제 불가, 개별 삭제와 전체 초기화는 파일에도 반영',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'astra-admin-test-')),file=join(folder,'records.json');
  const store=createLeaderboard(file);store.record('player_a',10);store.record('player_b',8);
  const app=express();app.use(express.json());addAdminRoutes(app,store,'test-only-password');
  const server=createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${server.address().port}/api/admin/`;
  const request=(path,method,body,token)=>fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:body?JSON.stringify(body):undefined});
  try{
    assert.equal((await request('leaderboard','DELETE')).status,401);
    assert.equal((await request('login','POST',{password:'wrong'})).status,401);
    const {token}=await (await request('login','POST',{password:'test-only-password'})).json();assert.ok(token);
    assert.equal((await request('player','DELETE',{name:'player_a'},token)).status,200);
    assert.equal(store.list().length,1);assert.equal(store.list()[0].name,'player_b');assert.equal(createLeaderboard(file).list().length,1);
    assert.equal((await request('leaderboard','DELETE',undefined,token)).status,200);assert.deepEqual(createLeaderboard(file).list(),[]);
    await request('logout','POST',undefined,token);assert.equal((await request('leaderboard','DELETE',undefined,token)).status,401);
  }finally{await new Promise(resolve=>server.close(resolve));rmSync(folder,{recursive:true,force:true});}
});
