import React, { useState } from 'react';
import { ATTACKS, TUTORIAL_DEFENSES } from '../shared/rules.js';
export default function Tutorial({onFinish,onExit,busy,mode,difficulty}) {
  const [step,setStep]=useState(0);
  const [feedback,setFeedback]=useState('');
  const games=mode==='single'?TUTORIAL_DEFENSES:[...TUTORIAL_DEFENSES,'intercept'];
  const steps=[
    {title:'별빛 미니게임 대결',text:difficulty==='challenge'?'목숨 3개로 미니게임에 도전하세요. 성공한 개수가 최고 기록으로 저장됩니다.': mode==='single'&&difficulty!=='tutorial'?'상대 비밀번호를 먼저 맞히면 승리해요. 내 생존 상태는 하트로 표시하며 쉬움 5개, 보통 4개, 어려움 3개예요. 방화벽이 없으면 방어 실패 시 하트가 줄어요. 방어 3/4/6회마다 상대 비밀번호 힌트를 얻어요.':'내 차례에는 행동을 고르고, 상대 차례에는 미니게임에 도전하세요. 상대 비밀번호를 먼저 맞히면 승리합니다.'},
    ...games.map(id=>({id,title:ATTACKS[id].name,text:ATTACKS[id].description+({spoof:' 상대 숫자 코드는 대결 화면에 표시되고 게임 도중에는 가려집니다.',ransom:' A → B → C 순서로 누르면 됩니다. 잘못 누르면 실패하며 입력은 즉시 반영돼요.',memory:' 2초 준비 후 3×3 칸에서 불빛 3개를 보여줘요. 패턴이 끝나고 3·2·1이 사라지면 순서대로 누르세요. 판은 3×3으로 고정되고 레벨마다 불빛이 하나씩 늘어요.',rhythm:' 메트로놈과 3·2·1 카운트다운에 맞춰 준비하세요. 금빛 판정선에 맞춰 누르고, 한 손으로 긴 노트를 누른 채 반대쪽 노트도 쳐보세요. PERFECT·GOOD·SOSO는 성공, BAD·OUT은 실패 게이지를 채워요. 레벨에 따라 곡과 노트가 달라져요. 목표는 Lv. 1~3에서 20개, Lv. 4~6에서 25개, Lv. 7~9에서 30개예요. 실수는 10번까지 괜찮아요.'+(mode==='multi'?' DDoS 1개마다 목표는 2개 늘고 허용 실수는 1회 줄어요. 최소 1회는 허용해요.':''),replay:' 벽을 피해 ●을 ✦까지 이동하세요. 화면의 방향 버튼도 사용할 수 있어요.'}[id] || '')})),
    {title:'시간과 아이템',text:difficulty==='tutorial'?'연습에서는 제한 시간이 없습니다. 모든 종류를 한 번씩 체험하면 비밀번호 힌트가 공개됩니다. 이후 정답을 입력해 연습을 마치세요.':difficulty==='challenge'?'2회 진행할 때마다 레벨이 올라갑니다. 아이템 없이 도전하며 성공한 미니게임만 클리어로 집계합니다.': mode==='single'?'2턴마다 레벨이 올라갑니다. 상자와 같은 그림 보상은 방화벽 40%·버퍼링 40%·꽝 20%예요. 버퍼링은 내 미니게임 시간을 3초 정지합니다.':'2턴마다 레벨이 올라갑니다. 상자와 같은 그림 보상은 VPN·DDoS·방화벽·버퍼링·꽝 각각 20%예요. 버퍼링은 내 미니게임 시간을 3초 정지하고 방화벽은 실패를 한 번 막아요.'},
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
