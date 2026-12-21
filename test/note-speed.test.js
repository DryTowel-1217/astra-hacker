import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SPEED, stepSpeed, speedDirection, scrollDuration } from '../src/note-speed.js';

test('배속은 3.0에서 시작해 0.1씩 조절하고 1.0과 10.0에서 멈춘다', () => {
  assert.equal(DEFAULT_SPEED, 30);
  assert.equal(stepSpeed(DEFAULT_SPEED, 1), 31);
  assert.equal(stepSpeed(DEFAULT_SPEED, -1), 29);
  assert.equal(stepSpeed(10, -1), 10);
  assert.equal(stepSpeed(100, 1), 100);
});

test('키보드와 숫자 키패드로 배속을 바꿔도 F와 J는 레인 전용이다', () => {
  for (const code of ['Equal', 'NumpadAdd']) assert.equal(speedDirection({code}), 1);
  for (const code of ['Minus', 'NumpadSubtract']) assert.equal(speedDirection({code}), -1);
  for (const code of ['KeyF', 'KeyJ']) assert.equal(speedDirection({code}), 0);
  assert.equal(speedDirection({key:'+'}), 1);
  assert.equal(speedDirection({key:'-'}), -1);
});

test('같은 판정 시각을 기준으로 배속에 반비례해 노트가 보이는 시간을 조절한다', () => {
  assert.equal(scrollDuration(1500, 10), 4500);
  assert.equal(scrollDuration(1500, DEFAULT_SPEED), 1500);
  assert.equal(scrollDuration(1500, 60), 750);
  assert.equal(scrollDuration(1500, 100), 450);
});
