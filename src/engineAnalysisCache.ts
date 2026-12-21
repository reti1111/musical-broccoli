const CACHE_KEY='veyra-stockfish-analysis-cache-v1';
const CACHE_TTL=7*24*60*60*1000;
const CACHE_LIMIT=80;

type CacheEntry<T>={savedAt:number;value:T};

function readStore<T>():Record<string,CacheEntry<T>>{
 try{
  const raw=localStorage.getItem(CACHE_KEY);
  if(!raw)return {};
  const parsed=JSON.parse(raw) as Record<string,CacheEntry<T>>;
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return {};
  return parsed;
 }catch{return {};}
}

export function readEngineAnalysisCache<T>(key:string,now=Date.now()):T|null{
 if(typeof localStorage==='undefined')return null;
 const store=readStore<T>();
 const entry=store[key];
 if(!entry||!Number.isFinite(entry.savedAt)||now-entry.savedAt>CACHE_TTL||now<entry.savedAt)return null;
 return entry.value??null;
}

export function writeEngineAnalysisCache<T>(key:string,value:T,now=Date.now()):void{
 if(typeof localStorage==='undefined')return;
 const store=readStore<T>();
 store[key]={savedAt:now,value};
 const fresh=Object.entries(store).filter(([,entry])=>Number.isFinite(entry.savedAt)&&now-entry.savedAt<=CACHE_TTL&&now>=entry.savedAt).sort((a,b)=>b[1].savedAt-a[1].savedAt).slice(0,CACHE_LIMIT);
 try{localStorage.setItem(CACHE_KEY,JSON.stringify(Object.fromEntries(fresh)));}catch{
  try{localStorage.removeItem(CACHE_KEY);}catch{/* Private browsing may block storage. */}
 }
}
