import { useCallback, useEffect, useRef, useState } from 'react';
export async function fetchLeaderboard({url='/api/leaderboard',token,signal}={}) {
  const response=await fetch(url,{cache:'no-store',signal,headers:token?{Authorization:`Bearer ${token}`}:{}});
  if(!response.ok)throw Error(response.status===401?'관리자 로그인이 만료됐습니다. 다시 로그인해 주세요.':'기록을 불러오지 못했습니다.');
  const rows=await response.json();
  if(!Array.isArray(rows))throw Error('서버에서 올바른 랭킹 목록을 받지 못했습니다.');
  return rows;
}
export function useLeaderboard({enabled=true,token,url='/api/leaderboard'}={}) {
  const [rows,setRows]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const request=useRef(null),version=useRef(0);
  const reload=useCallback(async()=>{
    request.current?.abort();const controller=new AbortController();request.current=controller;const id=++version.current;
    setLoading(true);
    try{const next=await fetchLeaderboard({url,token,signal:controller.signal});if(id===version.current){setRows(next);setError('');}}
    catch(e){if(e.name!=='AbortError'&&id===version.current)setError(e.message);}
    finally{if(id===version.current){request.current=null;setLoading(false);}}
  },[token,url]);
  useEffect(()=>{
    if(!enabled)return;
    const update=()=>{void reload();};update();
    // A sleeping deployment may take longer than one polling interval to wake.
    const timer=setInterval(()=>{ if(!request.current)update(); },10000);
    window.addEventListener('focus',update);window.addEventListener('astra-leaderboard-changed',update);
    return()=>{clearInterval(timer);window.removeEventListener('focus',update);window.removeEventListener('astra-leaderboard-changed',update);++version.current;request.current?.abort();};
  },[enabled,reload]);
  return {rows,error,loading,reload};
}
