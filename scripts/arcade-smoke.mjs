import assert from 'node:assert/strict';
import { io } from 'socket.io-client';
import { mazePath, chartInputs } from '../test/helpers.js';
import { TUTORIAL_DEFENSES } from '../shared/rules.js';
const url=process.env.TEST_URL || 'http://localhost:3000';
const s=io(url,{transports:['websocket'],reconnection:false});let room,peerCode;
s.on('room',r=>{room=r;if(r.peerIp)peerCode=r.peerIp;});
const send=(event,data={})=>new Promise((resolve,reject)=>s.timeout(5000).emit(event,data,(err,r)=>err||r?.error?reject(err||Error(r.error)):resolve(r)));
const action=data=>send('action',data);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,timeout=15000){const end=Date.now()+timeout;while(!fn()){if(Date.now()>end)throw Error('Timed out: '+JSON.stringify({stage:room?.stage,mini:room?.mini?.attack}));await sleep(20);}}
try{
  await new Promise((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject);});
  await send('login',{name:'test_arcade_player'});
  await assert.rejects(send('setRhythmOffset',{offsetMs:75}));
  const practice={mode:'single',difficulty:'light',game:'rhythm',level:9};
  await assert.rejects(send('createRoom',{...practice,trackId:1}));
  await assert.rejects(send('createRoom',{...practice,trackId:11}));
  await send('createRoom',{...practice,trackId:10});
  await assert.rejects(send('setRhythmOffset',{offsetMs:155}));
  await until(()=>room.mini?.attack==='rhythm');
  assert.equal(room.mini.rhythm.trackId,10);
  assert.equal(room.mini.rhythm.target,30);
  assert.equal(room.mini.rhythm.maxErrors,10);
  await send('setRhythmOffset',{offsetMs:105});
  assert.equal(room.offsetMs,105);
  const first=room.mini.startedAt+room.mini.notes[0].at+105;
  await sleep(Math.max(0,first-Date.now()));
  await action({type:'defend',id:room.mini.id,value:'hit',lane:room.mini.notes[0].lane,at:first});
  assert.equal(room.mini.judgement.grade,'PERFECT');
  const notes=room.mini.notes;
  await until(()=>room.stage==='result');
  await action({type:'retry'});
  await until(()=>room.mini?.attack==='rhythm');
  assert.equal(room.mini.rhythm.trackId,10);
  assert.deepEqual(room.mini.notes,notes);
  await send('logout');
  assert.equal((await send('login',{name:'test_other_player'})).offsetMs,0);
  await send('logout');
  assert.equal((await send('login',{name:'test_arcade_player'})).offsetMs,105);
  await send('createRoom',{mode:'single',difficulty:'light',game:'ransom',level:4});
  await assert.rejects(send('setRhythmOffset',{offsetMs:5}));
  await until(()=>room.mini?.attack==='ransom');
  assert.equal(room.mini.sequence.length,6);
  await action({type:'defend',id:room.mini.id,value:'Z'});
  await action({type:'retry'});await until(()=>room.mini?.attack==='ransom');
  assert.deepEqual(await (await fetch(url+'/api/leaderboard')).json(),[]);
  await send('createRoom',{mode:'single',difficulty:'tutorial'});
  assert.equal(room.offsetMs,105);
  assert.equal(room.requiresPassword,false); assert.equal(room.me.secret,null);
  const seen=[];
  for(const expected of TUTORIAL_DEFENSES){
    assert.equal(room.myTurn,false);await until(()=>room.stage==='defense');
    const mini=room.mini;seen.push(mini.attack);assert.equal(mini.attack,expected);
    const defend=value=>action({type:'defend',id:mini.id,value});
    if(mini.attack==='ransom')for(const letter of mini.sequence)await defend(letter);
    else if(mini.attack==='replay')for(const key of mazePath(mini.maze))await defend(key);
    else if(mini.attack==='memory'){await until(()=>room.mini?.countdown===3);
      await assert.rejects(defend(0));
      await until(()=>room.mini?.countdown===0);
      await defend(-1);}
    else if(mini.attack==='rhythm'){
      const origin=Date.now()-mini.beatElapsed;
      for(const event of chartInputs(mini)){
        if(room.stage==='result')break;
        const due=origin+event.at+room.offsetMs;
        await sleep(Math.max(0,due-Date.now()-20));
        if(room.stage==='result')break;
        await action({type:'defend',id:mini.id,...event,at:Date.now()});
      }
    }else if(mini.attack==='phishing')await defend(mini.options.findIndex(v=>JSON.stringify(v)===JSON.stringify(mini.reference)));
    else await defend(mini.attack==='spoof'?peerCode:0);
    await until(()=>room.stage==='result');
    assert.equal(room.tutorial.seen.length,seen.length);
  }
  assert.equal(room.me.hint.length,4);await until(()=>room.myTurn&&room.stage==='attack');await action({type:'attack',attack:'brute',guess:room.me.hint});assert.equal(room.phase,'finished');
  await send('logout');await send('login',{name:'test_arcade_player'});
  await send('createRoom',{mode:'single',difficulty:'challenge'});await send('tutorialComplete');
  // Let three unprotected games expire. Challenge results must be persisted by the server.
  await until(()=>room.phase==='finished',65000);
  const ranking=await fetch(url+'/api/leaderboard').then(r=>r.json());assert.equal(ranking.find(r=>r.name==='test_arcade_player').score,0);
  await send('logout');const login=await send('login',{name:'test_arcade_player'});assert.equal(login.best,0);
  if(process.env.TEST_ADMIN_PASSWORD){
    const result=await fetch(url+'/api/admin/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:process.env.TEST_ADMIN_PASSWORD})});
    assert.equal(result.status,200);const {token}=await result.json();
    const headers={Authorization:`Bearer ${token}`};
    const publicResponse=await fetch(url+'/api/leaderboard');assert.equal(publicResponse.headers.get('cache-control'),'no-store');
    const adminResponse=await fetch(url+'/api/admin/leaderboard',{headers});assert.equal(adminResponse.status,200);assert.equal(adminResponse.headers.get('cache-control'),'no-store');assert.deepEqual(await adminResponse.json(),await publicResponse.json());
    const notification=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Ranking update notification missing')),3000);s.once('leaderboardChanged',()=>{clearTimeout(timeout);resolve();});});
    const removed=await fetch(url+'/api/admin/player',{method:'DELETE',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({name:'test_arcade_player'})});assert.equal(removed.status,200);await notification;
    assert.deepEqual(await (await fetch(url+'/api/leaderboard')).json(),[]);assert.deepEqual(await (await fetch(url+'/api/admin/leaderboard',{headers})).json(),[]);
    console.log('PASS: public/admin rankings match, cache disabled, deletion broadcast and refresh');
  }
  console.log('PASS: light mode, 6-game tutorial, maze, sorting, rhythm, completion, login/logout, challenge ranking');
}finally{s.disconnect();}
