// Store tenths so that rapid 0.1 steps never accumulate rounding errors.
export const MIN_SPEED = 10;
export const DEFAULT_SPEED = 30;
export const MAX_SPEED = 100;

export function stepSpeed(current, direction) {
  return Math.min(MAX_SPEED, Math.max(MIN_SPEED, current + direction));
}

export function speedDirection(event) {
  if (event.code === 'Equal' || event.code === 'NumpadAdd' || event.key === '+') return 1;
  if (event.code === 'Minus' || event.code === 'NumpadSubtract' || event.key === '-') return -1;
  return 0;
}

// 3.0× keeps the original lane travel time. This is only a drawing scale.
export function scrollDuration(travelMs, tenths) {
  return travelMs * DEFAULT_SPEED / tenths;
}

export function readSpeed(playerName) {
  try {
    const value = Number(localStorage.getItem('astra-note-speed:' + playerName));
    if (Number.isInteger(value) && value >= MIN_SPEED && value <= MAX_SPEED) return value;
  } catch { /* Storage may be unavailable in a private browser. */ }
  return DEFAULT_SPEED;
}

export function saveSpeed(playerName, tenths) {
  try {
    localStorage.setItem('astra-note-speed:' + playerName, String(tenths));
  } catch { /* The setting still works for the current game. */ }
}

