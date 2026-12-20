import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DEPLOYED_GAME } from '../shared/deployment.js';
export function adminPassword(file) {
  if(process.env.ASTRA_ADMIN_PASSWORD)return process.env.ASTRA_ADMIN_PASSWORD;
  try{return readFileSync(file,'utf8').trim();}catch(error){if(error.code!=='ENOENT')throw error;}
  const password=randomBytes(12).toString('base64url');mkdirSync(dirname(file),{recursive:true});writeFileSync(file,password,{flag:'wx'});return password;
}
export function addAdminRoutes(app, leaderboard, password, onChange=()=>{}, deployment=DEPLOYED_GAME) {
  const hash=value=>createHash('sha256').update(value).digest(), sessions=new Map(), attempts=new Map();
  app.post('/api/admin/login',(req,res)=>{
    const now=Date.now(), previous=attempts.get(req.ip);
    if(previous&&now-previous.at<60000&&previous.count>=10)return res.status(429).json({error:'잠시 후 다시 시도해 주세요.'});
    const value=typeof req.body?.password==='string'?req.body.password:'';
    if(!timingSafeEqual(hash(value),hash(password))){attempts.set(req.ip,{at:previous?.at&&now-previous.at<60000?previous.at:now,count:previous&&now-previous.at<60000?previous.count+1:1});return res.status(401).json({error:'관리자 비밀번호를 확인해 주세요.'});}
    attempts.delete(req.ip);
    for(const [token,session] of sessions)if(session.end<now)sessions.delete(token);
    const token=randomBytes(32).toString('hex');sessions.set(token,{end:now+3600000});res.set('Cache-Control','no-store').json({token,historyEnabled:true});
  });
  app.use('/api/admin',(req,res,next)=>{
    const token=req.headers.authorization?.replace(/^Bearer /,'');
    const session=sessions.get(token);
    res.set('Cache-Control','no-store');
    if(!session || session.end<=Date.now())return res.status(401).json({error:'관리자 로그인이 필요합니다.'});
    req.adminToken=token; req.adminSession=session; next();
  });
  app.post('/api/admin/logout',(req,res)=>{
    sessions.delete(req.adminToken);
    if(req.adminSession.remoteToken) void remote('/api/admin/logout','POST',req.adminSession.remoteToken).catch(()=>{});
    res.json({ok:true});
  });
  // Read the deployed public board even if the older deployment lacks the admin GET.
  // Mutations always require a separate login on that deployment.
  async function remote(path, method='GET', token, body) {
    const response = await fetch(deployment + path, {
      method, redirect:'error', signal:AbortSignal.timeout(75000), cache:'no-store',
      headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
      body:body ? JSON.stringify(body) : undefined,
    });
    const data=await response.json();
    if(!response.ok) throw Object.assign(Error(data.error || '배포 서버 요청에 실패했어요.'),{status:response.status});
    return data;
  }
  function deployed(handler) {
    return async (req,res)=>{
      try { await handler(req,res); }
      catch(error) {
        if(error.status===401) delete req.adminSession.remoteToken;
        res.status(error.status===401 ? 403 : error.status || 502).json({
          error:error.status ? error.message : '배포 서버에 연결하지 못했습니다. 잠시 후 새로고침해 주세요.'
        });
      }
    };
  }
  app.get('/api/admin/deployed/leaderboard',deployed(async (_req,res)=>{
    const rows=await remote('/api/leaderboard');
    if(!Array.isArray(rows)) throw Error('Invalid leaderboard');
    res.json(rows);
  }));
  app.post('/api/admin/deployed/login',deployed(async (req,res)=>{
    const result=await remote('/api/admin/login','POST',null,{password:req.body?.password});
    if(!result.token)throw Error('Missing token');
    if(!result.historyEnabled) {
      await remote('/api/admin/logout','POST',result.token).catch(()=>{});
      return res.status(409).json({error:'배포 서버를 변경 이력 지원 버전으로 업데이트한 뒤 관리할 수 있어요.'});
    }
    req.adminSession.remoteToken=result.token;
    res.json({ok:true});
  }));
  for (const [path, method] of [['player','delete'],['leaderboard','delete'],['merge','post'],['history','get']]) {
    app[method]('/api/admin/deployed/'+path,deployed(async(req,res)=>{
      const token=req.adminSession.remoteToken;
      if(!token)return res.status(403).json({error:'배포 서버 관리자 인증이 필요합니다.'});
      const body = path==='merge' ? {keep:req.body?.keep,remove:req.body?.remove}
        : path==='player' ? {name:req.body?.name} : undefined;
      const result=await remote('/api/admin/'+path,method.toUpperCase(),token,body);
      if(path==='history') {
        if(!Array.isArray(result))throw Error('Invalid history');
        return res.json(result);
      }
      if(result.ok!==true)throw Error('Missing confirmation');
      onChange(); res.json({ok:true});
    }));
  }
  app.get('/api/admin/history',(_req,res)=>res.json(leaderboard.history()));
  app.post('/api/admin/merge',(req,res)=>{
    const {keep,remove} = req.body ?? {};
    if(typeof keep!=='string'||typeof remove!=='string'||keep===remove) {
      return res.status(400).json({error:'서로 다른 아이디 두 개를 선택하세요.'});
    }
    if(!leaderboard.merge(keep,remove))return res.status(409).json({error:'기록이 변경됐어요. 새로고침 후 다시 선택하세요.'});
    onChange();
    res.json({ok:true});
  });
  app.get('/api/admin/leaderboard',(_req,res)=>{res.set('Cache-Control','no-store').json(leaderboard.list());});
  app.delete('/api/admin/leaderboard',(req,res)=>{leaderboard.clear();onChange();res.json({ok:true});});
  app.delete('/api/admin/player',(req,res)=>{if(typeof req.body?.name!=='string')return res.status(400).json({error:'플레이어 이름을 확인해 주세요.'});if(!leaderboard.remove(req.body.name))return res.status(404).json({error:'이미 삭제된 기록입니다.'});onChange();res.json({ok:true});});
}
