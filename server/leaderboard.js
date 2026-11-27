import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';
export function createLeaderboard(file) {
  let records = {};
  function reload() {
    try { records = JSON.parse(readFileSync(file, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; records={}; }
  }
  reload();
  function save() { mkdirSync(dirname(file), {recursive:true}); writeFileSync(`${file}.tmp`, JSON.stringify(records,null,2)); renameSync(`${file}.tmp`,file); }
  return {
    best(name) { reload();return records[name]?.score ?? 0; },
    remove(name) { reload();if(!Object.hasOwn(records,name))return false;delete records[name];save();return true; },
    clear() { records={};save(); },
    record(name, score) {
      if (!name || !Number.isInteger(score) || score < 0) return;
      reload();
      if (!Object.hasOwn(records,name) || score > records[name].score) { Object.defineProperty(records,name,{value:{score,updatedAt:Date.now()}, enumerable:true,writable:true,configurable:true}); save(); }
    },
    list() { reload();return Object.entries(records).map(([name,v])=>({name,...v})).sort((a,b)=>b.score-a.score || a.updatedAt-b.updatedAt).map((r,i)=>({...r,rank:i+1})); },
  };
}
export const validName = name => typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 30 && !/[\x00-\x1f\x7f]/.test(name);
