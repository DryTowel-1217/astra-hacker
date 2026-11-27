import React, { useState } from 'react';
import { ATTACKS, TUTORIAL_DEFENSES } from '../shared/rules.js';
export default function Tutorial({onFinish,onExit,busy,mode,difficulty}) {
  const [step,setStep]=useState(0);
  const [feedback,setFeedback]=useState('');
  const games=mode==='single'?TUTORIAL_DEFENSES:[...TUTORIAL_DEFENSES,'intercept'];
  const steps=[
    {title:'별빛 미니게임 대결',text:difficulty==='challenge'?'목숨 3개로 미니게임에 도전하세요. 성공한 개수가 최고 기록으로 저장됩니다.': '내 차례에는 행동을 고르고, 상대 차례에는 미니게임에 도전하세요. 상대 비밀번호를 먼저 맞히면 승리합니다.'},
    ...games.map(id=>({id,title:ATTACKS[id].name,text:ATTACKS[id].description+({spoof:' 상대 숫자 코드는 대결 화면에 표시되고 게임 도중에는 가려집니다.',ransom:' 카드를 아래 칸으로 드래그하거나 카드 선택 후 숫자키로 배치하세요. 전부 배치한 뒤 정렬 완료를 누르세요.',memory:' 3×3 칸과 불빛 3개로 시작합니다. 불빛이 모두 꺼지면 입력하세요. 레벨마다 불빛이 늘고 5레벨마다 판도 커집니다.',rhythm:' 금빛 선에 패킷이 도착할 때 Space를 누르세요. 화면 캐치 버튼도 사용할 수 있어요.',replay:' 벽을 피해 ●을 ✦까지 이동하세요. 화면의 방향 버튼도 사용할 수 있어요.',quiz:' 보기 하나를 선택하면 바로 정답을 확인합니다.'}[id] || '')})),
    {title:'시간과 아이템',text:difficulty==='tutorial'?'연습에서는 제한 시간이 없습니다. 모든 종류를 한 번씩 체험하면 비밀번호 힌트가 공개됩니다. 이후 정답을 입력해 연습을 마치세요.':difficulty==='challenge'?'2회 진행할 때마다 레벨이 올라갑니다. 아이템 없이 도전하며 성공한 미니게임만 클리어로 집계합니다.': '2턴마다 레벨이 올라갑니다. 행동 선택은 7.5초! 방화벽은 실패를 한 번 막고, 보급 상자는 내 차례를 사용합니다. 멀티에서는 VPN과 DDoS를 직접 사용할 수 있어요.'},
  ];
  function move(to){setStep(to);setFeedback('');}
  return <div className="modal-scrim tutorial-scrim"><section className="tutorial-modal" role="dialog" aria-modal="true" aria-labelledby="tutorial-title"><div className="tutorial-meta"><span>ASTRA / HOW TO PLAY</span><strong>{step+1} / {steps.length}</strong></div><div className="tutorial-progress">{steps.map((_,i)=><i key={i} className={i<=step?'done':''}/>)}</div><span className="modal-ornament">✦</span><h2 id="tutorial-title">{steps[step].title}</h2><p className="tutorial-subtitle arcade-tutorial-text">{steps[step].text}</p>
    {steps[step].id==='spoof'&&<div className="tutorial-ips">{['572','372','327'].map(v=><button key={v} onClick={()=>setFeedback(v==='372'?'정답! 기억한 숫자 코드를 찾았어요.':'예시의 상대 코드는 372예요. 다시 골라보세요.')}>{v}</button>)}<p>예시: 상대 코드는 372</p></div>}
    {steps[step].id==='ransom'&&<div className="tutorial-ips">{['C','A','B'].map(v=><button key={v} onClick={()=>setFeedback(v==='A'?'맞아요! 첫 칸은 A, 다음은 B와 C예요.':'첫 칸에 올 카드는 A예요.')}>{v}</button>)}<p>첫 칸에 들어갈 카드를 선택해 보세요.</p></div>}
    {steps[step].id==='intercept'&&<div className="tutorial-ips">{[1,2,3,4].map(v=><button key={v} onClick={()=>setFeedback(v===2?'상대와 겹쳤어요. 다른 칸을 골라보세요!':'성공! 상대가 고른 2번 칸을 피했어요.')}>선택 {v}</button>)}</div>}
    {steps[step].id==='phishing'&&<div className="tutorial-ips">{['✦ ★★★','✧ ★★★'].map(v=><button key={v} onClick={()=>setFeedback(v.startsWith('✦')?'정답! 문양까지 같아요.':'가운데 문양이 다르네요. 다시 비교해 보세요.')}>{v}</button>)}<p>원본: ✦ ★★★</p></div>}
    {feedback&&<p className="tutorial-feedback" aria-live="polite">{feedback}</p>}
    <div className="tutorial-actions"><button className="quiet-button" onClick={()=>step?move(step-1):onExit()}>{step?'이전':'시작 화면으로'}</button><button className="quiet-button" disabled={busy} onClick={onFinish}>건너뛰기</button><button className="gold-button" disabled={busy} onClick={()=>step<steps.length-1?move(step+1):onFinish()}>{step<steps.length-1?'다음':'준비 완료'}</button></div></section></div>;
}
