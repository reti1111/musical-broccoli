import { Chess } from 'chess.js';
function cleanComment(value){return String(value??'').replace(/[{}]/g,'').replace(/\s+/g,' ').trim();}
function appendComment(game,text){const value=cleanComment(text);if(!value)return;const previous=game.getComment?.();game.setComment(previous?previous+' | '+value:value);}
function positionKey(fen){return String(fen??'').trim().split(/\s+/).slice(0,4).join(' ');}
function createVariationNode(variation){
 if(!variation||typeof variation.fen!=='string'||!Array.isArray(variation.san)||!variation.san.length)return null;
 const game=new Chess(variation.fen),moves=[],positions=[game.fen()];
 for(const token of variation.san){let move;try{move=game.move(String(token));}catch{throw new Error('Varyantta yasal olmayan hamle var: '+token);}if(!move)throw new Error('Varyantta yasal olmayan hamle var: '+token);moves.push({san:move.san,color:move.color,fullmove:Number(move.before.split(/\s+/)[5])||1});positions.push(game.fen());}
 return {id:String(variation.id??''),name:cleanComment(variation.name||'Veyra varyantı'),fen:variation.fen,moves,positions,children:new Map(),parentId:variation.parentId?String(variation.parentId):'',branchPly:Number.isInteger(variation.branchPly)?variation.branchPly:undefined};
}
function renderVariation(node){
 const tokens=[];
 for(let i=0;i<node.moves.length;i++){const move=node.moves[i];if(move.color==='w')tokens.push(move.fullmove+'. '+move.san);else if(i===0||node.moves[i-1].color!=='w')tokens.push(move.fullmove+'... '+move.san);else tokens.push(move.san);for(const child of node.children.get(i)??[])tokens.push('('+renderVariation(child)+')');}
 return tokens.join(' ');
}
/** Export saved study branches as standard PGN RAV where their parent position is known. */
export function buildStudyPgn({mainlinePgn,notes={},variations=[]}){
 const game=new Chess();game.loadPgn(String(mainlinePgn??'').trim());const headers=game.getHeaders();const sourceComments=new Map((game.getComments?.()??[]).map(item=>[item.fen,item.comment]));const replay=new Chess(headers.FEN||undefined);if(Object.keys(headers).length)replay.setHeader(...Object.entries(headers).flat());
 const history=game.history({verbose:true}),mainlinePositions=[replay.fen()],mainlineMoves=[];
 appendComment(replay,sourceComments.get(replay.fen()));appendComment(replay,notes[replay.fen()]);
 for(const move of history){const before=replay.fen(),played=replay.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});mainlineMoves.push({san:played.san,color:played.color,fullmove:Number(before.split(/\s+/)[5])||1});mainlinePositions.push(replay.fen());appendComment(replay,sourceComments.get(replay.fen()));appendComment(replay,notes[replay.fen()]);}
 const nodes=variations.map(createVariationNode).filter(Boolean),byId=new Map(nodes.map(node=>[node.id,node])),mainlineBranches=new Map();
 for(const node of nodes){
  if(node.parentId){const parent=byId.get(node.parentId),ply=node.branchPly;if(!parent||!Number.isInteger(ply)||ply<0||ply>=parent.moves.length)continue;if(positionKey(parent.positions[ply])!==positionKey(node.fen))continue;const siblings=parent.children.get(ply)??[];siblings.push(node);parent.children.set(ply,siblings);node.fen=parent.positions[ply];continue;}
  let positionIndex=mainlinePositions.findIndex(fen=>fen===node.fen);if(positionIndex<0)positionIndex=mainlinePositions.findIndex(fen=>positionKey(fen)===positionKey(node.fen));if(positionIndex<0||positionIndex>=mainlineMoves.length)continue;node.fen=mainlinePositions[positionIndex];const siblings=mainlineBranches.get(positionIndex)??[];siblings.push(node);mainlineBranches.set(positionIndex,siblings);
 }
 const comments=new Map((replay.getComments?.()??[]).map(item=>[item.fen,cleanComment(item.comment)])),movetext=[],openingComment=comments.get(mainlinePositions[0]);if(openingComment)movetext.push('{'+openingComment+'}');
 for(let i=0;i<mainlineMoves.length;i++){const move=mainlineMoves[i];if(move.color==='w')movetext.push(move.fullmove+'. '+move.san);else if(i===0||mainlineMoves[i-1].color!=='w')movetext.push(move.fullmove+'... '+move.san);else movetext.push(move.san);for(const branch of mainlineBranches.get(i)??[])movetext.push('('+renderVariation(branch)+')');const comment=comments.get(mainlinePositions[i+1]);if(comment)movetext.push('{'+comment+'}');}
 const generatedPgn=replay.pgn({maxWidth:100}),headerBlock=generatedPgn.split(/\r?\n\r?\n/)[0],originalPgn=game.pgn(),result=/(?:1-0|0-1|1\/2-1\/2|\*)\s*$/.exec(originalPgn)?.[0]??'*',branchDirectives=[];
 for(const variation of variations){if(!variation||typeof variation.fen!=='string'||!Array.isArray(variation.san)||!variation.san.length)continue;const payload={id:String(variation.id??''),name:cleanComment(variation.name||'Veyra varyantı'),fen:variation.fen,san:variation.san.map(String),parentId:variation.parentId?String(variation.parentId):undefined,branchPly:Number.isInteger(variation.branchPly)?variation.branchPly:undefined};branchDirectives.push('{[%veyra-variation '+encodeURIComponent(JSON.stringify(payload))+']}');}
 const body=[...movetext,result].filter(Boolean).join(' ');return [headerBlock,body,branchDirectives.length?branchDirectives.join(' '):''].filter(Boolean).join('\n\n')+'\n';
}
export function readVeyraPgnVariations(pgn){const output=[],pattern=/\{\[%veyra-variation\s+([^}]+)\]\}/g;let match;while((match=pattern.exec(String(pgn??''))){try{const value=JSON.parse(decodeURIComponent(match[1]));if(value&&typeof value.fen==='string'&&Array.isArray(value.san))output.push(value);}catch{/* Ignore malformed third-party comments. */}}return output;}
