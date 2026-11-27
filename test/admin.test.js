import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer } from 'node:http';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addAdminRoutes } from '../server/admin.js';
import { createLeaderboard } from '../server/leaderboard.js';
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
