import React from 'react';

export default function Inventory({ room, disabled, action }) {
  return <section className="battle-panel items-panel"><p className="eyebrow">INVENTORY</p><h2>내 아이템</h2>
    {(room.mode === 'multi' || room.difficulty === 'tutorial') && <div className="inventory-item"><span>◎</span><div><strong>VPN <b>{room.me.items.vpn}</b></strong><small>원할 때 내 숫자 코드 변경 · 1개 소모</small></div><button disabled={disabled || room.me.items.vpn < 1} onClick={() => action({ type: 'vpn' })}>사용</button></div>}
    <div className="inventory-item"><span>▣</span><div><strong>방화벽 <b>{room.me.items.firewall}</b></strong><small>실패 1회 자동 만회</small></div><em>자동</em></div>
    {(room.mode === 'multi' || room.difficulty === 'tutorial') && <div className="inventory-item"><span>ϟ</span><div><strong>DDoS <b>{room.me.items.ddos}</b></strong><small>{room.mode === 'multi' ? '내 공격 선택 중 사용 · 여러 개 중첩 가능' : '다음 방어 난이도 +1'}</small></div><button disabled={disabled || room.me.items.ddos < 1 || (room.mode === 'multi' && (!room.myTurn || room.stage !== 'attack'))} onClick={() => action({ type: 'ddos' })}>사용</button></div>}
    <div className="inventory-item"><span>◷</span><div><strong>버퍼링 <b>{room.me.items.buffering || 0}</b></strong><small>내 미니게임 시간을 3초 정지</small></div><button disabled={disabled || !room.me.items.buffering || room.myTurn || room.stage!=='defense' || room.mini?.showing || !!room.mini?.countdown || (room.mini?.seconds===null&&room.mini?.attack!=='rhythm')} onClick={()=>action({type:'buffering',id:room.mini.id})}>사용</button></div>
    {room.me.boost > 0 && <p className="boost-warning">방어 난이도 +{room.me.boost} 적용 · 방어 종료 후 해제</p>}
    {room.mode === 'single' && <p className="mini-help">방화벽은 실패 1회를 막고, 버퍼링은 시간이 부족할 때 직접 사용해요.</p>}
  </section>;
}
