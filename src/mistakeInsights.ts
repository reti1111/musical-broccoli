export type AnalyzedMove={ply:number;san:string;bestSan:string;loss:number;phase:string;color?:'w'|'b';fen?:string;bestUci?:string;bestLine?:string[];replyLine?:string[]};
export type MistakeCategory='missed-check'|'missed-capture'|'missed-castle'|'missed-promotion'|'positional';
export type StoredMistake={ply:number;san:string;bestSan:string;loss:number;phase:string;category:MistakeCategory;date:string;color?:'w'|'b';fen?:string;bestUci?:string;bestLine?:string[];replyLine?:string[]};
type StoredGame={key:string;date:string;mistakes:StoredMistake[]};
const STORAGE_KEY='veyra:review-mistake-insights:v1';
const categoryMeta=[
 {id:'missed-check' as const,label:'Kaçan şah / mat fırsatları',description:'Motorun en iyi hamlesi şah veya mat tehdidi içeriyordu.'},
 {id:'missed-capture' as const,label:'Kaçan taş alma fırsatları',description:'En iyi hamle rakip taşı alıyordu.'},
 {id:'missed-castle' as const,label:'Şah güvenliği ve rok',description:'Motorun ilk tercihi rok yapmaktı.'},
 {id:'missed-promotion' as const,label:'Piyon terfisi',description:'En iyi hamle piyon terfisi içeriyordu.'},
 {id:'positional' as const,label:'Konumsal kararlar',description:'En iyi hamle yukarıdaki zorlayıcı hamle biçimlerine girmiyordu.'}
];
function classify(bestSan:string):MistakeCategory{
 if(bestSan.includes('#')||bestSan.includes('+'))return 'missed-check';
 if(bestSan.includes('x'))return 'missed-capture';
 if(bestSan.startsWith('O-O'))return 'missed-castle';
 if(bestSan.includes('='))return 'missed-promotion';
 return 'positional';
}
function readGames():StoredGame[]{
 try{const raw=localStorage.getItem(STORAGE_KEY);if(!raw)return [];const value=JSON.parse(raw);return Array.isArray(value)?value.filter(item=>item&&typeof item.key==='string'&&Array.isArray(item.mistakes)):[];}catch{return [];}
}
function hashText(value:string){let hash=2166136261;for(let i=0;i<value.length;i++){hash^=value.charCodeAt(i);hash=Math.imul(hash,16777619);}return (hash>>>0).toString(16);}
export function getAnalyzedGameKey(pgn:string){return hashText(pgn.trim());}
export function readAnalyzedGameKeys():Set<string>{return new Set(readGames().map(game=>game.key));}

export function saveAnalyzedMistakes(pgn:string,moves:AnalyzedMove[]){
 if(typeof window==='undefined')return;
 const date=new Date().toISOString();
 const mistakes=moves.filter(move=>move.loss>60).map(move=>({ply:move.ply,san:move.san,bestSan:move.bestSan,loss:Math.round(move.loss),phase:move.phase,category:classify(move.bestSan),date,color:move.color,fen:move.fen,bestUci:move.bestUci,bestLine:move.bestLine,replyLine:move.replyLine}));
 const games=readGames().filter(game=>game.key!==hashText(pgn.trim()));
 games.push({key:hashText(pgn.trim()),date,mistakes});
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(games.slice(-50)));window.dispatchEvent(new Event('veyra-mistake-insights-updated'));}catch{/* Private browsing or storage quota: keep the review usable. */}
}
export type MistakeInsightSnapshot={games:number;mistakes:number;averageLoss:number;lastReviewed:string;categories:{id:MistakeCategory;label:string;description:string;count:number}[];recommendation:{title:string;description:string}};
export function readMistakeInsights():MistakeInsightSnapshot{
 const games=readGames();const mistakes=games.flatMap(game=>game.mistakes);const categories=categoryMeta.map(meta=>({...meta,count:mistakes.filter(item=>item.category===meta.id).length})).sort((a,b)=>b.count-a.count);
 const top=categories[0];const recommendation=mistakes.length?{title:top.label,description:top.count?top.description+' Bu tema, kaydedilmiş hata örneklerinde en sık görünen kategori. Önce bu tip konumlarda aday hamlelerini ve rakibin zorlayıcı cevaplarını hesapla.':'Daha fazla analiz tamamla.'}:{title:'Önce bir oyun analiz et',description:'Bir veya daha fazla oyunu Game Review ile analiz et. Veyra, 60 centipawn üzerindeki hamle kayıplarını burada biriktirecek.'};
 return {games:games.length,mistakes:mistakes.length,averageLoss:mistakes.length?Math.round(mistakes.reduce((sum,item)=>sum+item.loss,0)/mistakes.length):0,lastReviewed:games.length?new Date(games[games.length-1].date).toLocaleDateString('tr-TR'):'',categories,recommendation};
}

/** Returns bounded, locally saved Game Review mistakes for repertoire diagnostics. */
export function readAnalyzedMistakeRecords():(StoredMistake&{gameKey:string})[]{
 return readGames().flatMap(game=>game.mistakes
  .filter(item=>item&&Number.isInteger(item.ply)&&typeof item.loss==='number'&&Number.isFinite(item.loss)&&item.loss>60&&typeof item.phase==='string')
  .map(item=>({...item,gameKey:game.key} as StoredMistake&{gameKey:string})))
  .slice(-1000);
}

/** Returns only saved mistakes that contain a legal, replayable engine best move. */
export function readPersonalMistakePuzzles():(StoredMistake&{gameKey:string})[]{
 return readGames().flatMap(game=>game.mistakes.map(mistake=>({...mistake,gameKey:game.key} as StoredMistake&{gameKey:string})))
  .filter((item):item is StoredMistake&{gameKey:string}=>typeof item.fen==='string'&&typeof item.bestUci==='string'&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(item.bestUci))
  .sort((a,b)=>b.loss-a.loss||b.date.localeCompare(a.date))
  .filter((item,index,all)=>all.findIndex(other=>other.fen===item.fen&&other.bestUci===item.bestUci)===index)
  .slice(0,30);
}
