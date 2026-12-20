import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
export function createLeaderboard(file) {
  let records, history;
  function reload() {
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      // Existing booths used a plain name -> score map.
      const current = data.version === 2 && Array.isArray(data.history);
      records = current ? data.records : data;
      history = current ? data.history : [];
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      records = {};
      history = [];
    }
  }
  reload();
  function save() {
    // Commit the before-images and the changed ranking in one atomic rename.
    mkdirSync(dirname(file), {recursive:true});
    writeFileSync(file+'.tmp', JSON.stringify({version:2,records,history}));
    renameSync(file+'.tmp',file);
  }
  const snapshot = name => ({name,...records[name]});
  function audit(action, before, after = null) {
    history.push({at:Date.now(),action,before,after});
    save();
  }
  return {
    best(name) { reload();return records[name]?.score ?? 0; },
    history() { reload();return history.slice().reverse(); },
    merge(keep, remove) {
      reload();
      if (keep === remove || !Object.hasOwn(records,keep) || !Object.hasOwn(records,remove)) return false;
      const a = snapshot(keep), b = snapshot(remove);
      if (b.score > a.score || (b.score === a.score && b.updatedAt < a.updatedAt)) {
        records[keep] = records[remove];
      }
      delete records[remove];
      audit('merge', [a,b], snapshot(keep));
      return true;
    },
    remove(name) {
      reload();
      if (!Object.hasOwn(records,name)) return false;
      const prior = snapshot(name);
      delete records[name];
      audit('delete', [prior]);
      return true;
    },
    clear() {
      reload();
      const before = Object.keys(records).map(snapshot);
      records = {};
      if (before.length) audit('reset', before);
    },
    record(name, score) {
      if (!name || !Number.isInteger(score) || score < 0) return;
      reload();
      if (!Object.hasOwn(records,name) || score > records[name].score) { Object.defineProperty(records,name,{value:{score,updatedAt:Date.now()}, enumerable:true,writable:true,configurable:true}); save(); }
    },
    list() { reload();return Object.entries(records).map(([name,v])=>({name,...v})).sort((a,b)=>b.score-a.score || a.updatedAt-b.updatedAt).map((r,i)=>({...r,rank:i+1})); },
  };
}
export const validName = name => typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 30 && !/[\x00-\x1f\x7f]/.test(name);
