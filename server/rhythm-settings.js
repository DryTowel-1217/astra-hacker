import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { validOffset } from '../shared/rhythm.js';

export function createRhythmSettings(file) {
  let offsets = new Map();
  try {
    offsets = new Map(Object.entries(JSON.parse(readFileSync(file, 'utf8')))
      .filter(([, value]) => validOffset(value)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return {
    get(name) { return offsets.get(name) ?? 0; },
    set(name, value) {
      if (!name || !validOffset(value)) throw new Error('Invalid rhythm setting');
      if ((offsets.get(name) ?? 0) === value) return;
      const next = new Map(offsets);
      if (value === 0) next.delete(name);
      else next.set(name, value);
      mkdirSync(dirname(file), {recursive:true});
      writeFileSync(file + '.tmp', JSON.stringify(Object.fromEntries(next)));
      renameSync(file + '.tmp', file);
      offsets = next;
    }
  };
}
