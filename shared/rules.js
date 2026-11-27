export const ATTACKS = {
  spoof: { name: '숫자 기억', icon: '◎', description: '미리 기억한 상대 숫자 코드를 찾으세요.', seconds: 5 },
  ransom: { name: '데이터 정렬', icon: '▦', description: '흩어진 알파벳을 A부터 순서대로 클릭하세요.', seconds: 7 },
  intercept: { name: '찍기', icon: '⇄', description: '상대가 선택하지 않은 칸을 고르세요.', seconds: 5 },
  phishing: { name: '같은 그림 찾기', icon: '◇', description: '원본과 완전히 같은 팝업을 찾으세요.', seconds: 5 },
  replay: { name: '미로 탈출', icon: '↻', description: '방향키 또는 WASD로 별이 있는 출구까지 이동하세요.', seconds: 12 },
  memory: { name: '불빛 기억', icon: '✦', description: '불빛이 켜진 순서대로 칸을 누르세요.', seconds: 8 },
  rhythm: { name: '리듬 캐치', icon: '♫', description: '패킷이 금빛 선에 닿을 때 Space 또는 캐치 버튼을 누르세요.', seconds: 8 },
  quiz: { name: '정보 퀴즈', icon: '?', description: '시간 안에 정답 하나를 고르세요.', seconds: 8 },
  brute: { name: '비밀번호 맞히기', icon: '⌁', description: '상대 비밀번호 4자리를 입력하세요. 연속 사용 가능합니다.' },
};
export const DIFFICULTIES = {
  easy: { name: '쉬움', lives:5, every:3, firewalls: 2, description: '하트 5개 · 방어 3회마다 힌트 · 방화벽 2개' },
  normal: { name: '보통', lives:4, every:4, firewalls: 1, description: '하트 4개 · 방어 4회마다 힌트 · 방화벽 1개' },
  hard: { name: '어려움', lives:3, every:6, firewalls: 0, description: '하트 3개 · 방어 6회마다 힌트' },
  challenge: { name: '챌린지', every: 0, firewalls: 0, description: '목숨 3개 · 방어 미니게임 클리어 기록' },
  tutorial: { name: '튜토리얼', every: 0, firewalls: 3, description: '제한 시간 없이 공격·아이템·방어 연습' },
};
export const validPassword = (value) => typeof value === 'string' && /^\d{4}$/.test(value);
export const interceptOptions = (level) => Math.max(2, 4 - level);
export const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
export const ARROW_SYMBOL = { ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ArrowLeft: '←' };
export const ITEM_NAMES = { ddos: 'DDoS', vpn: 'VPN', firewall: '방화벽', buffering:'버퍼링', none: '꽝' };
const EVEN_ITEM_ODDS = [['ddos',20],['vpn',20],['firewall',20],['buffering',20],['none',20]];
export const ITEM_ODDS = { box: EVEN_ITEM_ODDS, phishing: EVEN_ITEM_ODDS };
export const SINGLE_ITEM_ODDS = [['firewall',40],['buffering',40],['none',20]];
export const TUTORIAL_DEFENSES = ['ransom', 'replay', 'memory', 'rhythm', 'quiz', 'phishing', 'spoof'];
