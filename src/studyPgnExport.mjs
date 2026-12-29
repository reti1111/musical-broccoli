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
function stripRav(pgn){
 let output='',depth=0,inBrace=false,inLine=false,inTag=false,inQuote=false;
 for(let i=0;i<pgn.length;i++){
  const char=pgn[i];
  if(inTag){if(char==='"')inQuote=!inQuote;if(char===']'&&!inQuote)inTag=false;output+=char;continue;}
  if(inBrace){if(char==='}')inBrace=false;if(depth===0)output+=char;continue;}
  if(inLine){if(char==='\n'||char==='\r'){inLine=false;if(depth===0)output+=char;}continue;}
  if(char==='['&&depth===0){inTag=true;output+=char;continue;}
  if(char==='{'){inBrace=true;if(depth===0)output+=char;continue;}
  if(char===';'){inLine=true;if(depth===0)output+=char;continue;}
  if(char==='('){depth++;continue;}
  if(char===')'){if(depth===0)throw new Error('PGN varyant parantezi eşleşmiyor.');depth--;continue;}
  if(depth===0)output+=char;
 }
 if(inTag)throw new Error('PGN başlık etiketi kapatılmamış.');
 if(inBrace)throw new Error('PGN yorum bloğu kapatılmamış.');
 if(depth!==0)throw new Error('PGN varyant parantezi kapatılmamış.');
 return output;
}
/** Import a standard PGN mainline and its recursive RAV alternatives as Veyra study branches. */
export function parseStandardPgnVariations(pgn){
 const source=String(pgn??'').trim();if(!source)throw new Error('PGN içeriği boş.');
 const mainlinePgn=stripRav(source),mainline=new Chess();mainline.loadPgn(mainlinePgn);
 const headers=mainline.getHeaders(),startFen=headers.FEN||new Chess().fen();
 const movetext=source.replace(/^\s*\[[^\]]*\]\s*$/gm,' ');
 const tokens=movetext.match(/\{[^}]*\}|;[^\r\n]*|\(|\)|\$[0-9]+|\d+\.(?:\.\.)?|1-0|0-1|1\/2-1\/2|\*|[^\s(){};]+/g)??[];
 const root={game:new Chess(startFen),variation:null,lastMoveBeforeFen:null,lastMoveIndex:-1,moveIndex:0};
 let current=root,counter=0;const stack=[],variations=[];
 for(const raw of tokens){
  if(raw.startsWith('{')||raw.startsWith(';')||/^\d+\.(?:\.\.)?$/.test(raw)||/^\$/.test(raw)||/^(1-0|0-1|1\/2-1\/2|\*)$/.test(raw)||raw==='e.p.')continue;
  if(raw==='('){
   if(!current.lastMoveBeforeFen||current.lastMoveIndex<0)throw new Error('PGN varyantı önceki bir hamleye bağlanamıyor.');
   const id='pgn-rav-'+(++counter),variation={id,name:'Harici varyant '+counter,fen:current.lastMoveBeforeFen,san:[],...(current.variation?{parentId:current.variation.id,branchPly:current.lastMoveIndex}:{})};
   variations.push(variation);stack.push(current);current={game:new Chess(variation.fen),variation,lastMoveBeforeFen:null,lastMoveIndex:-1};continue;
  }
  if(raw===')'){
   if(!stack.length)throw new Error('PGN varyant parantezi eşleşmiyor.');
   if(current.variation&&!current.variation.san.length)throw new Error('PGN içinde boş varyant bulundu.');
   current=stack.pop();continue;
  }
  const san=raw.replace(/[!?]+$/,'');
  if(!san||/^\$\d+$/.test(san))continue;
  const before=current.game.fen(),index=current.variation?current.variation.san.length:current.moveIndex;
  let move;try{move=current.game.move(san);}catch{throw new Error('PGN içinde yasal olmayan hamle veya tanınmayan SAN: '+raw);}
  if(current.variation)current.variation.san.push(move.san);else current.moveIndex++;
  current.lastMoveBeforeFen=before;current.lastMoveIndex=index;
 }
 if(stack.length)throw new Error('PGN varyant parantezi kapatılmamış.');
 return {mainlinePgn,variations};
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
export function readVeyraPgnVariations(pgn){const output=[],pattern=/\{\[%veyra-variation\s+([^}]+)\]\}/g;let match;while((match=pattern.exec(String(pgn??'')))!==null){try{const value=JSON.parse(decodeURIComponent(match[1]));if(value&&typeof value.fen==='string'&&Array.isArray(value.san))output.push(value);}catch{/* Ignore malformed third-party comments. */}}return output;}
