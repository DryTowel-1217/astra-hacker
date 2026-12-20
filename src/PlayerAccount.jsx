import { useLeaderboard } from './useLeaderboard.js';
import { DEPLOYED_GAME } from '../shared/deployment.js';
import { createPortal } from 'react-dom';
import React, { useEffect, useRef, useState } from 'react';
export function Login({onLogin,error,busy}) {
  const [name,setName]=useState('');
  return <div className="modal-scrim account-scrim"><form className="modal login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title" onSubmit={e=>{e.preventDefault();onLogin(name);}}><span className="modal-ornament">✦</span><p className="eyebrow">WELCOME TO ASTRA</p><h2 id="login-title">플레이어 로그인</h2><p className="modal-description">챌린지 최고 기록을 남길 아이디를 입력하세요.<br/>비밀번호 없이 같은 아이디로 기록을 이어갈 수 있어요.</p><label htmlFor="player-name">아이디</label><input className="name-input" id="player-name" placeholder="예시) 학번 이름" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={30} autoFocus required autoComplete="username"/>{error&&<p role="alert">{error}</p>}<button className="gold-button" disabled={busy||name.trim().length<2}>로그인</button></form></div>;
}
export function Leaderboard({home}) {
  const {rows,error}=useLeaderboard();
  return <main className="leaderboard-page"><p className="eyebrow">CHALLENGE LEADERBOARD</p><h1>별빛 챌린지 랭킹</h1><p>각 플레이어의 가장 높은 클리어 기록 · 같은 점수는 먼저 달성한 순서</p><button className="quiet-button" onClick={home}>시작 화면으로</button>
    <Ranking rows={rows} error={error}/>
  </main>;
}
function Ranking({rows,error}) {
  return <>{error&&<p role="alert">{error}</p>}<div className="ranking-podium">{rows?.slice(0,3).map(r=><article key={r.name} className={`podium-place place-${r.rank}`}><span>{r.rank===1?'♛':'✦'} {r.rank}등</span><h2>{r.name}</h2><strong>{r.score}<small>개 클리어</small></strong></article>)}</div>{rows?.length>3&&<table><thead><tr><th>순위</th><th>플레이어</th><th>최고 클리어</th></tr></thead><tbody>{rows?.slice(3).map(r=><tr key={r.name}><td>{r.rank}</td><td>{r.name}</td><td>{r.score}개</td></tr>)}</tbody></table>}{rows===null&&!error&&<p>기록을 불러오는 중…</p>}{rows?.length===0&&<p>첫 번째 챌린지 기록의 주인공이 되어 보세요!</p>}</>;
}

// Render only public ranking fields in presentation mode. Escape also works
// if the browser doesn't allow a native fullscreen request.
function RankingDisplay({rows,error,close}) {
  const screen = useRef(null);
  useEffect(()=>{
    const el = screen.current;
    const onKey = e => { if (e.key === 'Escape') close(false); };
    const onChange = () => { if (!document.fullscreenElement) close(false); };
    document.addEventListener('keydown',onKey);
    document.addEventListener('fullscreenchange',onChange);
    const app = document.getElementById('root');
    if (app) app.inert = true;
    el.focus();
    el.requestFullscreen?.().catch(()=>{});
    return () => {
      if (app) app.inert = false;
      document.removeEventListener('keydown',onKey);
      document.removeEventListener('fullscreenchange',onChange);
    };
  },[close]);
  return createPortal(<div className="ranking-screen" ref={screen} tabIndex={-1}
    role="dialog" aria-modal="true" aria-label="챌린지 랭킹 전체 화면" onDoubleClick={()=>close(false)}>
    <section className="leaderboard-page">
      <p className="eyebrow">✦　ASTRA HACKER　✦</p>
      <h1>Astra Hacker 챌린지 랭킹</h1>
      <Ranking rows={rows} error={error}/>
    </section>
  </div>,document.body);
}

function History({entries,error}) {
  const labels = {merge:'아이디 병합', delete:'개별 삭제', reset:'전체 초기화'};
  const format = row => row.name+' ('+row.score+'개)';
  return <details className="audit-log">
    <summary>관리자 변경 이력 {entries && ' · '+entries.length+'건'}</summary>
    {error && <p role="alert">{error}</p>}
    {!error && !entries && <p>변경 이력을 불러오는 중…</p>}
    {entries?.length===0 && <p>아직 변경한 기록이 없습니다.</p>}
    {entries?.map((entry,i)=><article key={i}>
      <header><strong>{labels[entry.action]}</strong><time>{new Date(entry.at).toLocaleString('ko-KR')}</time></header>
      <p>변경 전　{entry.before.map(format).join(' · ')}</p>
      {entry.after && <p>병합 후　{format(entry.after)}</p>}
    </article>)}
  </details>;
}

async function adminRequest(path, method, token, body) {
  const response = await fetch('/api/admin/'+path, {
    method, cache:'no-store',
    headers:{'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
    body:body ? JSON.stringify(body) : undefined,
  });
  const result=await response.json();
  if(!response.ok) throw Object.assign(Error(result.error || '요청에 실패했어요.'),{status:response.status});
  return result;
}

function AdminLogin({remote=false, busy, submit}) {
  const [password,setPassword]=useState('');
  const label=remote?'배포 서버 관리자 비밀번호':'관리자 비밀번호';
  return <form className="admin-login" onSubmit={e=>{e.preventDefault();submit(password);setPassword('');}}>
    <label htmlFor="admin-password">{label}</label>
    <input id="admin-password" type="password" className="name-input" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required/>
    <button className="gold-button" disabled={busy}>{remote?'관리 권한 인증':'관리자 로그인'}</button>
  </form>;
}

export function AdminLeaderboard({home}) {
  const local = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const [token,setToken]=useState(''), [remote,setRemote]=useState(local);
  const [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const [canEditRemote,setCanEditRemote]=useState(false);
  async function request(path, method, body) {
    setBusy(true);setError('');
    try {
      const result=await adminRequest(path,method,token,body);
      if(path==='login')setToken(result.token);
      if(path==='deployed/login')setCanEditRemote(true);
      return true;
    } catch(e) {
      if(e.status===401)setToken('');
      if(e.status===403)setCanEditRemote(false);
      setError(e.message);
      return false;
    } finally {
      if(path==='logout'||(path==='login'&&!token))setCanEditRemote(false);
      if(path==='logout')setToken('');
      setBusy(false);
    }
  }
  return <main className="leaderboard-page admin-page">
    <p className="eyebrow">LEADERBOARD ADMIN</p><h1>리더보드 관리</h1>
    <button className="quiet-button" onClick={home}>시작 화면으로</button>
    {error&&<p role="alert">{error}</p>}
    {!token ? <><p className="admin-source">{location.host} 관리자 계정으로 로그인하세요.</p>
      <AdminLogin busy={busy} submit={password=>request('login','POST',{password})}/></> : <>
      <div className="admin-actions">
        {local && [true,false].map(target=><button key={String(target)} className="quiet-button" disabled={busy} aria-pressed={remote===target}
          onClick={()=>{setRemote(target);setError('');}}>{target?'배포 사이트':'이 컴퓨터'}</button>)}
        <button className="quiet-button" disabled={busy} onClick={()=>request('logout','POST')}>관리자 로그아웃</button>
      </div>
      <AdminRecords key={String(remote)} {...{token,remote,busy,request,canEditRemote}} clearError={()=>setError('')}/>
    </>}
  </main>;
}

function AdminRecords({token,remote,busy,request,canEditRemote,clearError}) {
  const prefix=remote?'deployed/':'';
  const origin=remote?DEPLOYED_GAME:location.origin;
  const {rows,error,loading,reload}=useLeaderboard({token,url:'/api/admin/'+prefix+'leaderboard'});
  const canEdit=!remote||canEditRemote;
  const [selected,setSelected]=useState(null);
  const [expanded,setExpanded]=useState(false);
  const history=useLeaderboard({token,url:'/api/admin/'+prefix+'history',enabled:canEdit});
  const keep=rows?.find(r=>r.name===selected);
  const locked=busy||loading||!!error;
  const refresh=()=>Promise.all([reload(),canEdit && history.reload()]);
  async function change(path,method,body) {
    if(await request(prefix+path,method,body)) {
      setSelected(null);
      await refresh();
    }
  }
  async function remove(name) {
    const scope=name?'“'+name+'”의 이름과 최고 기록을 삭제할까요?':'모든 이름과 기록을 삭제할까요?';
    if(!window.confirm(origin+'\n'+scope))return;
    await change(name?'player':'leaderboard','DELETE',name?{name}:undefined);
  }
  async function select(row) {
    if(!keep || keep.name===row.name)return setSelected(keep?null:row.name);
    const score=Math.max(keep.score,row.score);
    if (!window.confirm([origin,'A　'+keep.name+' ('+keep.score+'개)','B　'+row.name+' ('+row.score+'개)',
      '',keep.name+'에 '+score+'개를 남기고 '+row.name+'의 랭킹 기록을 삭제할까요?'].join('\n')))return;
    await change('merge','POST',{keep:keep.name,remove:row.name});
  }
  if(expanded)return <RankingDisplay rows={rows} error={error} close={setExpanded}/>;
  return <>
    <div className="admin-source">
      <a href={origin+'/leaderboard'} target="_blank" rel="noreferrer">{new URL(origin).host} 공개 랭킹 ↗</a>
      <button className="quiet-button" disabled={busy} onClick={()=>{clearError();void refresh();}}>{loading?'불러오는 중…':'새로고침'}</button>
      <button className="quiet-button" title="Esc 또는 더블 클릭으로 돌아오기" disabled={!rows||!!error} onClick={()=>setExpanded(true)}>순위만 확대</button>
      {canEdit&&<button className="quiet-button" disabled={busy||loading||!!error||!rows?.length} onClick={()=>remove()}>전체 기록 초기화</button>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {loading&&rows===null&&<p>기록을 불러오는 중…</p>}
    {rows?.length===0&&!error&&<p>이 서버에 저장된 기록이 없습니다.</p>}
    {canEdit && rows?.length>1 && <p className="merge-hint">{keep
      ? <>남길 아이디 <strong>{keep.name}</strong> 선택됨　·　합칠 B를 선택하세요. <button className="quiet-button" onClick={()=>setSelected(null)}>선택 취소</button></>
      : '아이디 병합은 남길 A를 먼저 선택하고 합칠 B를 고르세요. 두 기록 중 높은 점수만 A에 남아요.'}</p>}
    {!!rows?.length&&<table><thead><tr><th>순위</th><th>플레이어</th><th>기록</th><th>관리</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.name}><td>{r.rank}</td><td>{r.name}</td><td>{r.score}개</td>
        <td>{canEdit?<div className="manage-row">
          {rows.length>1 && <button className="quiet-button" aria-pressed={keep?.name===r.name} disabled={locked} onClick={()=>select(r)}>
            {!keep?'A로 선택':keep.name===r.name?'A 선택됨':'B로 합치기'}</button>}
          <button className="quiet-button" disabled={locked} onClick={()=>remove(r.name)}>삭제</button>
        </div>:<small>읽기 전용</small>}</td>
      </tr>)}</tbody></table>}
    {canEdit && <History entries={history.rows} error={history.error}/>}
    {!canEdit&&<details className="remote-edit"><summary>배포 사이트 기록 관리</summary>
      <p>병합·삭제 및 이력 조회는 {new URL(origin).host}의 관리자 비밀번호로 인증하세요. 이 비밀번호는 해당 서버로 전송됩니다.</p>
      <AdminLogin remote busy={busy} submit={password=>request('deployed/login','POST',{password})}/>
    </details>}
  </>;
}
