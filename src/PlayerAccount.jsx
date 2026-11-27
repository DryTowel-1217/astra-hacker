import React, { useEffect, useState } from 'react';
export function Login({onLogin,error,busy}) {
  const [name,setName]=useState('');
  return <div className="modal-scrim account-scrim"><form className="modal login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title" onSubmit={e=>{e.preventDefault();onLogin(name);}}><span className="modal-ornament">✦</span><p className="eyebrow">WELCOME TO ASTRA</p><h2 id="login-title">플레이어 로그인</h2><p className="modal-description">챌린지 최고 기록을 남길 아이디를 입력하세요.<br/>비밀번호 없이 같은 아이디로 기록을 이어갈 수 있어요.</p><label htmlFor="player-name">아이디</label><input className="name-input" id="player-name" placeholder="예시) 학번_김일맥" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={30} autoFocus required autoComplete="username"/>{error&&<p role="alert">{error}</p>}<button className="gold-button" disabled={busy||name.trim().length<2}>로그인</button></form></div>;
}
export function Leaderboard({home}) {
  const [rows,setRows]=useState(null),[error,setError]=useState('');
  useEffect(()=>{let active=true;const update=()=>fetch('/api/leaderboard').then(r=>{if(!r.ok)throw Error();return r.json();}).then(r=>{if(active){setRows(r);setError('');}}).catch(()=>{if(active)setError('기록을 불러오지 못했습니다. 잠시 후 다시 시도합니다.');});update();const timer=setInterval(update,10000);return()=>{active=false;clearInterval(timer);};},[]);
  return <main className="leaderboard-page"><p className="eyebrow">CHALLENGE LEADERBOARD</p><h1>별빛 챌린지 랭킹</h1><p>각 플레이어의 가장 높은 클리어 기록 · 같은 점수는 먼저 달성한 순서</p><button className="quiet-button" onClick={home}>시작 화면으로</button>{error&&<p role="alert">{error}</p>}<table><thead><tr><th>순위</th><th>플레이어</th><th>최고 클리어</th></tr></thead><tbody>{rows?.map(r=><tr key={r.name}><td>{r.rank<=3?'✦ ':''}{r.rank}</td><td>{r.name}</td><td>{r.score}개</td></tr>)}</tbody></table>{rows===null&&!error&&<p>기록을 불러오는 중…</p>}{rows?.length===0&&<p>첫 번째 챌린지 기록의 주인공이 되어 보세요!</p>}</main>;
}
