import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export function adminPassword(file) {
  if(process.env.ASTRA_ADMIN_PASSWORD)return process.env.ASTRA_ADMIN_PASSWORD;
  try{return readFileSync(file,'utf8').trim();}catch(error){if(error.code!=='ENOENT')throw error;}
  const password=randomBytes(12).toString('base64url');mkdirSync(dirname(file),{recursive:true});writeFileSync(file,password,{flag:'wx'});return password;
}
export function addAdminRoutes(app, leaderboard, password, onChange=()=>{}) {
  const hash=value=>createHash('sha256').update(value).digest(), sessions=new Map(), attempts=new Map();
  app.post('/api/admin/login',(req,res)=>{
    const now=Date.now(), previous=attempts.get(req.ip);
    if(previous&&now-previous.at<60000&&previous.count>=10)return res.status(429).json({error:'잠시 후 다시 시도해 주세요.'});
    const value=typeof req.body?.password==='string'?req.body.password:'';
    if(!timingSafeEqual(hash(value),hash(password))){attempts.set(req.ip,{at:previous?.at&&now-previous.at<60000?previous.at:now,count:previous&&now-previous.at<60000?previous.count+1:1});return res.status(401).json({error:'관리자 비밀번호를 확인해 주세요.'});}
    attempts.delete(req.ip);
    for(const [token,end] of sessions)if(end<now)sessions.delete(token);
    const token=randomBytes(32).toString('hex');sessions.set(token,now+3600000);res.json({token});
  });
  app.use('/api/admin',(req,res,next)=>{const token=req.headers.authorization?.replace(/^Bearer /,'');if(!token||!sessions.has(token)||sessions.get(token)<Date.now())return res.status(401).json({error:'관리자 로그인이 필요합니다.'});req.adminToken=token;next();});
  app.post('/api/admin/logout',(req,res)=>{sessions.delete(req.adminToken);res.json({ok:true});});
  app.get('/api/admin/leaderboard',(_req,res)=>{res.set('Cache-Control','no-store').json(leaderboard.list());});
  app.delete('/api/admin/leaderboard',(req,res)=>{leaderboard.clear();onChange();res.json({ok:true});});
  app.delete('/api/admin/player',(req,res)=>{if(typeof req.body?.name!=='string')return res.status(400).json({error:'플레이어 이름을 확인해 주세요.'});if(!leaderboard.remove(req.body.name))return res.status(404).json({error:'이미 삭제된 기록입니다.'});onChange();res.json({ok:true});});
}
