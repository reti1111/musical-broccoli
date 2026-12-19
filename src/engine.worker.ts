import { Chess, type Square, type Color, type Move } from 'chess.js';
type ReviewMove={from:Square;to:Square;promotion?:string};
type Request={fen:string;depth:number;color:Color;mode?:'play'|'hint'|'analysis'|'review';moves?:ReviewMove[]};
type Candidate={from:Square;to:Square;promotion?:string;san:string;score:number;pv:string[]};
type ReviewEntry={ply:number;san:string;color:Color;bestSan:string;loss:number;evalWhite:number;accuracy:number;label:string;phase:'Açılış'|'Oyun ortası'|'Oyun sonu'};
type Reply={move?:{from:Square;to:Square;promotion?:string};analysis?:{depth:number;nodes:number;score:number;candidates:Candidate[]};review?:{entries:ReviewEntry[];nodes:number};reviewProgress?:{done:number;total:number}};
type Entry={depth:number;score:number;flag:'exact'|'lower'|'upper';best?:string};
const ctx=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage:(m:Reply)=>void};
const values:Record<string,number>={p:100,n:320,b:335,r:500,q:900,k:20000};
const tt=new Map<string,Entry>(),killers:string[][]=Array.from({length:80},()=>[]);
const history=new Map<string,number>();let nodes=0;
const INF=1_000_000,MATE=100_000;
const key=(m:Move)=>m.from+m.to+(m.promotion??'');
function evaluate(g:Chess):number{
 if(g.isCheckmate())return -MATE;if(g.isDraw())return 0;
 let s=0;const b=g.board();
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){const p=b[r][f];if(!p)continue;const sign=p.color==='w'?1:-1,rr=p.color==='w'?7-r:r,center=7-Math.abs(3.5-f)-Math.abs(3.5-r);let pos=0;
 if(p.type==='p')pos=rr*7+(3.5-Math.abs(3.5-f))*2;else if(p.type==='n')pos=center*8;else if(p.type==='b')pos=center*4;else if(p.type==='q')pos=center*2;else if(p.type==='k'&&g.history().length>24)pos=center*3;s+=sign*(values[p.type]+pos);}
 s+=(g.turn()==='w'?1:-1)*g.moves().length*2;if(g.isCheck())s+=g.turn()==='w'?-35:35;return g.turn()==='w'?s:-s;
}
function order(ms:Move[],preferred?:string,ply=0){return ms.sort((a,b)=>score(b)-score(a));function score(m:Move){const k=key(m);if(k===preferred)return 2e6;if(m.san.includes('#'))return 1.9e6;if(m.promotion)return 1.5e6+values[m.promotion];if(m.captured)return 1e6+values[m.captured]*16-values[m.piece];if(killers[ply]?.[0]===k)return 8e5;if(killers[ply]?.[1]===k)return 7e5;return history.get(m.color+m.from+m.to)??0;}}
function qsearch(g:Chess,a:number,b:number,ply:number):number{
 nodes++;if(g.isGameOver())return g.isCheckmate()?-MATE+ply:0;const check=g.isCheck(),stand=check?-INF:evaluate(g);if(ply>=8)return check?evaluate(g):stand;
 if(!check){if(stand>=b)return b;if(stand>a)a=stand;}
 const ms=g.moves({verbose:true}),tactical=check?ms:ms.filter(m=>m.captured||m.promotion||m.san.includes('+'));
 for(const m of order(tactical,undefined,ply)){const n=new Chess(g.fen());n.move({from:m.from,to:m.to,promotion:m.promotion});const v=-qsearch(n,-b,-a,ply+1);if(v>=b)return b;if(v>a)a=v;}return a;
}
function search(g:Chess,d:number,a:number,b:number,ply:number):{score:number;pv:Move[]}{
 nodes++;if(g.isGameOver())return{score:g.isCheckmate()?-MATE+ply:0,pv:[]};if(d<=0)return{score:qsearch(g,a,b,0),pv:[]};const check=g.isCheck();if(check)d++;
 const k=g.fen(),e=tt.get(k),oa=a,ob=b;if(e&&e.depth>=d){if(e.flag==='exact')return{score:e.score,pv:[]};if(e.flag==='lower')a=Math.max(a,e.score);else b=Math.min(b,e.score);if(a>=b)return{score:e.score,pv:[]};}
 let best=-INF,pv:Move[]=[];const ms=order(g.moves({verbose:true}),e?.best,ply);let i=0;
 for(const m of ms){const n=new Chess(g.fen());n.move({from:m.from,to:m.to,promotion:m.promotion});const quiet=!m.captured&&!m.promotion&&!n.isCheck();let child:{score:number;pv:Move[]};
 if(i>=4&&d>=3&&quiet&&!check){child=search(n,d-2,-a-1,-a,ply+1);if(-child.score>a)child=search(n,d-1,-b,-a,ply+1);}
 else if(i===0)child=search(n,d-1,-b,-a,ply+1);
 else{child=search(n,d-1,-a-1,-a,ply+1);if(-child.score>a&&-child.score<b)child=search(n,d-1,-b,-a,ply+1);}
 const v=-child.score;if(v>best){best=v;pv=[m,...child.pv];}if(v>a)a=v;
 if(a>=b){if(quiet&&ply<killers.length){const ks=killers[ply];if(ks[0]!==key(m)){ks[1]=ks[0]??'';ks[0]=key(m);}const hk=m.color+m.from+m.to;history.set(hk,Math.min(100000,(history.get(hk)??0)+d*d));}break;}i++;}
 const flag=best<=oa?'upper':best>=ob?'lower':'exact';tt.set(k,{depth:d,score:best,flag,best:pv[0]?key(pv[0]):undefined});if(tt.size>100000)tt.clear();return{score:best,pv};
}
function sanLine(fen:string,pv:Move[]){const g=new Chess(fen),out:string[]=[];for(const m of pv){try{const x=g.move({from:m.from,to:m.to,promotion:m.promotion});if(!x)break;out.push(x.san);}catch{break;}}return out;}
ctx.onmessage=e=>{const{fen,depth,color,mode='play',moves=[]}=e.data;try{const g=new Chess(fen);tt.clear();history.clear();killers.forEach(x=>x.splice(0));nodes=0;
 if(mode==='review'){
  const entries:ReviewEntry[]=[];const total=moves.length;const searchDepth=Math.max(1,Math.min(2,depth));
  for(let index=0;index<total;index++){
   if(g.isGameOver())break;
   const legal=g.moves({verbose:true});let bestScore=-INF,bestSan='';
   for(const candidate of legal){
    const child=new Chess(g.fen());child.move({from:candidate.from,to:candidate.to,...(candidate.promotion?{promotion:candidate.promotion}:{})});
    const score=-search(child,searchDepth-1,-INF,INF,1).score;
    if(score>bestScore){bestScore=score;bestSan=candidate.san;}
   }
   const requested=moves[index],played=legal.find(m=>m.from===requested.from&&m.to===requested.to&&(m.promotion??undefined)===(requested.promotion??undefined));
   if(!played)break;
   const mover=played.color,after=new Chess(g.fen());after.move({from:played.from,to:played.to,...(played.promotion?{promotion:played.promotion}:{})});
   const actualScore=-search(after,searchDepth-1,-INF,INF,1).score;
   const loss=Math.max(0,Math.min(5000,bestScore-actualScore));
   const label=loss<=12?'En iyi':loss<=35?'Çok iyi':loss<=75?'İyi':loss<=130?'Hafif hata':loss>=180&&bestScore>=220?'Kaçırılan fırsat':loss<=250?'Hata':loss<=450?'Büyük hata':'Ciddi hata';
   const winPercent=(cp:number)=>50+50*(2/(1+Math.exp(-0.00368208*cp))-1);
   const winChanceDrop=Math.max(0,winPercent(bestScore)-winPercent(actualScore));
   const accuracy=Math.max(0,Math.min(100,103.1668*Math.exp(-0.04354*winChanceDrop)-3.1669));
   const activePieces=g.board().flat().filter(piece=>piece&&piece.type!=='p'&&piece.type!=='k').length;
   const phase:ReviewEntry['phase']=index<20?'Açılış':activePieces<=6?'Oyun sonu':'Oyun ortası';
   entries.push({ply:index+1,san:played.san,color:mover,bestSan,loss,evalWhite:actualScore*(mover==='w'?1:-1),accuracy,label,phase});
   g.move({from:played.from,to:played.to,...(played.promotion?{promotion:played.promotion}:{})});
   if(index%2===1||index===total-1)ctx.postMessage({reviewProgress:{done:index+1,total}});
  }
  ctx.postMessage({review:{entries,nodes}});return;
 }
 const root=g.moves({verbose:true});if(!root.length){ctx.postMessage({});return;}let bests:{move:Move;score:number;pv:Move[]}[]=[],preferred:string|undefined;const max=Math.max(1,Math.min(mode==='analysis'?5:3,depth));
 for(let d=1;d<=max;d++){const candidates=[];for(const m of order([...root],preferred)){const n=new Chess(fen);n.move({from:m.from,to:m.to,promotion:m.promotion});const r=search(n,d-1,-INF,INF,1);candidates.push({move:m,score:-r.score,pv:[m,...r.pv]});}candidates.sort((x,y)=>y.score-x.score);bests=candidates.slice(0,mode==='analysis'?3:1);preferred=bests[0]?key(bests[0].move):undefined;}
 const best=bests[0];if(mode==='analysis'&&best)ctx.postMessage({analysis:{depth:max,nodes,score:best.score*(color==='w'?1:-1),candidates:bests.map(c=>({from:c.move.from,to:c.move.to,...(c.move.promotion?{promotion:c.move.promotion}:{}),san:c.move.san,score:c.score*(color==='w'?1:-1),pv:sanLine(fen,c.pv)}))}});else if(best)ctx.postMessage({move:{from:best.move.from,to:best.move.to,...(best.move.promotion?{promotion:best.move.promotion}:{})}});else ctx.postMessage({});
 }catch{ctx.postMessage({});}};
