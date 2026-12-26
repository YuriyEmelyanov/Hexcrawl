import type {DiceRoll} from './vttDice.ts';

// This store deliberately has no room transport or snapshot dependency.
export type PrivateRollEntry = {scope:string; id:string; at:number; rolls:DiceRoll[]};
const storeName = 'rolls';
function openArchive(): Promise<IDBDatabase> {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('hexcrawl-private-rolls',1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(storeName,{keyPath:['scope','id']});
      store.createIndex('byTime',['scope','at','id']);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function privateHistory(scope:string) {
  let connection:Promise<IDBDatabase> | undefined;
  async function transaction<T>(mode:IDBTransactionMode, action:(store:IDBObjectStore)=>()=>T) {
    const db = await (connection ??= openArchive());
    return new Promise<T>((resolve,reject)=>{
      const tx = db.transaction(storeName,mode);
      tx.onabort = () => reject(tx.error);
      const result = action(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(result());
    });
  }
  // A reload can cancel IndexedDB transactions before their completion.
  // Keep only uncommitted results in the synchronous recovery queue.
  const prefix = 'hexcrawl-pending-private:' + scope + ':';
  async function commit(entry:PrivateRollEntry) {
    await transaction('readwrite',store=>{
      store.put(entry);
      return ()=>undefined;
    });
    localStorage.removeItem(prefix + entry.id);
  }
  return {
    async recover() {
      const keys = Object.keys(localStorage).filter(key=>key.startsWith(prefix));
      await Promise.all(keys.map(async key=>{
        const raw = localStorage.getItem(key);
        if (!raw) return;
        const entry = JSON.parse(raw);
        if (entry.scope === scope && prefix + entry.id === key) await commit(entry);
      }));
    },
    close() { void connection?.then(db=>db.close(),()=>{}); },
    async append(id:string, at:number, rolls:DiceRoll[]) {
      // Inline positions, surrounding prose and player profile stay in the rolling chat.
      const entry:PrivateRollEntry = {scope,id,at,rolls:rolls.map(({formula,groups,total,crowTest})=>({formula,groups,total,...(crowTest&&{crowTest})}))};
      try { localStorage.setItem(prefix + id,JSON.stringify(entry)); }
      catch { /* IndexedDB may still have space. */ }
      await commit(entry);
    },
    page(before?:PrivateRollEntry, matches?: (entry:PrivateRollEntry)=>boolean) {
      return transaction('readonly',store=>{
        const entries:PrivateRollEntry[] = [];
        const upper = before ? [scope,before.at,before.id] : [scope,[]];
        const range = IDBKeyRange.bound([scope],upper,false,true);
        const request = store.index('byTime').openCursor(range,'prev');
        request.onsuccess = ()=>{
          const cursor = request.result;
          if (!cursor) return;
          if (!matches || matches(cursor.value)) entries.push(cursor.value);
          if (entries.length <= 50) cursor.continue();
        };
        return ()=>({rows:entries.slice(0,50).reverse(),more:entries.length>50});
      });
    }
  };
}
