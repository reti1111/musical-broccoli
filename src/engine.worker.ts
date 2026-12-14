import { Chess, type Square, type Color, type Move } from 'chess.js';

type Request = { fen: string; depth: number; color: Color; mode?: 'play' | 'hint' | 'analysis' };
type Candidate = { from: Square; to: Square; promotion?: string; san: string; score: number; pv: string[] };
type Reply = { move?: { from: Square; to: Square; promotion?: string }; analysis?: { depth: number; nodes: number; score: number; candidates: Candidate[] } };
const context = self as unknown as { onmessage: ((event: MessageEvent<Request>) => void) | null; postMessage: (message: Reply) => void };
const values: Record<string, number> = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
const table = new Map<string, { depth: number; score: number; flag: 'exact'|'lower'|'upper'; best?: string }>();
let nodes = 0;

function evaluate(game: Chess): number {
  if (game.isCheckmate()) return -100000;
  if (game.isDraw()) return 0;
  let score = 0;
  const board = game.board();
  for (let rank = 0; rank < 8; rank++) for (let file = 0; file < 8; file++) {
    const piece = board[rank][file];
    if (!piece) continue;
    const sign = piece.color === 'w' ? 1 : -1;
    const relativeRank = piece.color === 'w' ? 7-rank : rank;
    const center = 7-Math.abs(3.5-file)-Math.abs(3.5-rank);
    let positional = 0;
    if (piece.type === 'p') positional = relativeRank*7 + (3.5-Math.abs(3.5-file))*2;
    else if (piece.type === 'n') positional = center*8;
    else if (piece.type === 'b') positional = center*4;
    else if (piece.type === 'q') positional = center*2;
    else if (piece.type === 'k' && game.history().length > 24) positional = center*3;
    score += sign*(values[piece.type]+positional);
  }
  const mobility = game.moves().length;
  score += (game.turn()==='w'?1:-1)*mobility*2;
  if (game.isCheck()) score += game.turn()==='w'?-35:35;
  return game.turn()==='w'?score:-score;
}

function moveOrder(moves: Move[], preferred?: string): Move[] {
  return moves.sort((a,b)=>{
    const score=(m:Move)=> (m.from+m.to+(m.promotion??''))===preferred?100000:
      (m.captured?10000+values[m.captured]*10-values[m.piece]:0)+(m.promotion?values[m.promotion]*10:0)+(m.san.includes('+')?500:0)+(m.san.includes('#')?100000:0);
    return score(b)-score(a);
  });
}

function quiescence(game: Chess, alpha: number, beta: number, ply: number): number {
  nodes++;
  const stand=evaluate(game);
  if(ply>=4)return stand;
  if(stand>=beta)return beta;
  if(stand>alpha)alpha=stand;
  const captures=game.isCheck()?game.moves({verbose:true}):game.moves({verbose:true}).filter(m=>m.captured||m.promotion);
  for(const move of moveOrder(captures)){
    const next=new Chess(game.fen());next.move({from:move.from,to:move.to,promotion:move.promotion});
    const score=-quiescence(next,-beta,-alpha,ply+1);
    if(score>=beta)return beta;
    if(score>alpha)alpha=score;
  }
  return alpha;
}

function search(game: Chess, depth: number, alpha: number, beta: number, ply: number): {score:number;pv:Move[]} {
  nodes++;
  if(game.isGameOver())return {score:game.isCheckmate()?-100000+ply:0,pv:[]};
  if(depth<=0)return {score:quiescence(game,alpha,beta,0),pv:[]};
  const key=game.fen(),cached=table.get(key),originalAlpha=alpha;
  if(cached&&cached.depth>=depth){
    if(cached.flag==='exact')return {score:cached.score,pv:[]};
    if(cached.flag==='lower')alpha=Math.max(alpha,cached.score);
    else beta=Math.min(beta,cached.score);
    if(alpha>=beta)return {score:cached.score,pv:[]};
  }
  let best=-Infinity,bestPv:Move[]=[];
  const moves=moveOrder(game.moves({verbose:true}),cached?.best);
  for(const move of moves){
    const next=new Chess(game.fen());next.move({from:move.from,to:move.to,promotion:move.promotion});
    const child=search(next,depth-1,-beta,-alpha,ply+1);
    const score=-child.score;
    if(score>best){best=score;bestPv=[move,...child.pv];}
    alpha=Math.max(alpha,score);
    if(alpha>=beta)break;
  }
  const flag=best<=originalAlpha?'upper':best>=beta?'lower':'exact';
  table.set(key,{depth,score:best,flag,best:bestPv[0]?bestPv[0].from+bestPv[0].to+(bestPv[0].promotion??''):undefined});
  if(table.size>60000)table.clear();
  return {score:best,pv:bestPv};
}

function toSanLine(fen:string,pv:Move[]):string[]{
  const game=new Chess(fen),line:string[]=[];
  for(const move of pv){try{const played=game.move({from:move.from,to:move.to,promotion:move.promotion});if(!played)break;line.push(played.san);}catch{break;}}
  return line;
}

context.onmessage=(event)=>{
  const {fen,depth,color,mode='play'}=event.data;
  try{
    const game=new Chess(fen),moves=moveOrder(game.moves({verbose:true}));
    if(!moves.length){context.postMessage({});return;}
    table.clear();nodes=0;
    let finalCandidates:{move:Move;score:number;pv:Move[]}[]=[];
    const maxDepth=Math.max(1,Math.min(mode==='analysis'?5:3,depth));
    for(let currentDepth=1;currentDepth<=maxDepth;currentDepth++){
      const candidates=[];
      for(const move of moves){
        const next=new Chess(fen);next.move({from:move.from,to:move.to,promotion:move.promotion});
        const result=search(next,currentDepth-1,-Infinity,Infinity,1);
        candidates.push({move,score:-result.score,pv:[move,...result.pv]});
      }
      candidates.sort((a,b)=>b.score-a.score);
      finalCandidates=candidates.slice(0,mode==='analysis'?3:1);
    }
    const chosen=finalCandidates[0];
    if(mode==='analysis'){
      const scoreWhite=chosen.score*(color==='w'?1:-1);
      context.postMessage({analysis:{depth:maxDepth,nodes,score:scoreWhite,candidates:finalCandidates.map(c=>({from:c.move.from,to:c.move.to,...(c.move.promotion?{promotion:c.move.promotion}:{}),san:c.move.san,score:c.score*(color==='w'?1:-1),pv:toSanLine(fen,c.pv)}))}});
    }else context.postMessage(chosen?{move:{from:chosen.move.from,to:chosen.move.to,...(chosen.move.promotion?{promotion:chosen.move.promotion}:{})}}:{});
  }catch{context.postMessage({});}
};
