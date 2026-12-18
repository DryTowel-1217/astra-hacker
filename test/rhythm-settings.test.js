import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRhythmSettings } from '../server/rhythm-settings.js';

test('아이디별 싱크는 재시작 후 복원되고 초기화는 본인 값만 바꾼다', () => {
  const folder=mkdtempSync(join(tmpdir(),'astra-sync-'));
  try {
    const file=join(folder,'rhythm-settings.json');
    const settings=createRhythmSettings(file);
    settings.set('플레이어1',-150);
    settings.set('플레이어2',95);
    for(const bad of [151,-155,3,0.5,'5',null,NaN])assert.throws(()=>settings.set('플레이어1',bad));
    const restored=createRhythmSettings(file);
    assert.equal(restored.get('플레이어1'),-150);
    assert.equal(restored.get('플레이어2'),95);
    assert.equal(restored.get('신규'),0);
    restored.set('플레이어1',0);
    assert.equal(createRhythmSettings(file).get('플레이어1'),0);
    assert.equal(createRhythmSettings(file).get('플레이어2'),95);
  } finally { rmSync(folder,{recursive:true,force:true}); }
});
