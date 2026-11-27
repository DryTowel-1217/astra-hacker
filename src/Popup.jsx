import React from 'react';
export function Popup({ value, original = false, onClick, disabled, index }) {
  const content = <><span className="popup-top">{original ? '원본 · 이것과 같은 팝업 찾기' : `팝업 ${index + 1}`}</span><strong>{value.title}</strong><span className="popup-seal">{value.seal}</span><b>{value.item}</b><span className="popup-stars">{'★'.repeat(value.stars)}</span></>;
  return onClick ? <button className="item-popup" disabled={disabled} onClick={onClick}>{content}</button> : <div className="item-popup original">{content}</div>;
}

