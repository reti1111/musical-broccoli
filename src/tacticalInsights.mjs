import { Chess } from 'chess.js';

const FILES='abcdefgh';
const VALUE_TYPES=new Set(['q','r','b','n']);

function coordinates(square){return {file:FILES.indexOf(square[0]),rank:Number(square[1])};}
function clearRay(game,from,to,stepFile,stepRank){
  const a=coordinates(from),b=coordinates(to);let file=a.file+stepFile,rank=a.rank+stepRank;
  while(file!==b.file||rank!==b.rank){if(game.get(FILES[file]+rank))return false;file+=stepFile;rank+=stepRank;}
  return true;
}
function pieceAttacksSquare(game,from,to,piece){
  const a=coordinates(from),b=coordinates(to),df=b.file-a.file,dr=b.rank-a.rank,af=Math.abs(df),ar=Math.abs(dr);
  if(piece.type==='p')return af===1&&dr===(piece.color==='w'?1:-1);
  if(piece.type==='n')return (af===1&&ar===2)||(af===2&&ar===1);
  if(piece.type==='k')return Math.max(af,ar)===1;
  if(piece.type==='b'&&af===ar&&af>0)return clearRay(game,from,to,Math.sign(df),Math.sign(dr));
  if(piece.type==='r'&&((df===0&&dr!==0)||(dr===0&&df!==0)))return clearRay(game,from,to,Math.sign(df),Math.sign(dr));
  if(piece.type==='q'&&((af===ar&&af>0)||(df===0&&dr!==0)||(dr===0&&df!==0)))return clearRay(game,from,to,Math.sign(df),Math.sign(dr));
  return false;
}

/**
 * Conservative motif detection for the engine's proposed first move.
 * A fork is reported only when the moved piece geometrically attacks at least
 * two valuable enemy pieces (or the king plus one valuable piece) after blockers.
 */
export function detectTacticalMotif(fen,uci){
  try{
    if(typeof fen!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci))return {motif:'Belirlenemedi',description:'Motor hamlesi doğrulanamadı.',forcing:false};
    const game=new Chess(fen),from=uci.slice(0,2),to=uci.slice(2,4),piece=game.get(from);
    if(!piece||piece.color!==game.turn())return {motif:'Belirlenemedi',description:'Motor hamlesi bu konumda doğrulanamadı.',forcing:false};
    const move=game.move({from,to,...(uci[4]?{promotion:uci[4]}:{})});
    if(!move)return {motif:'Belirlenemedi',description:'Motor hamlesi yasal değil.',forcing:false};
    if(move.san.includes('#'))return {motif:'Mat',description:'Motorun önerdiği hamle doğrudan mat ediyor.',forcing:true};
    if(move.promotion)return {motif:'Terfi',description:'Piyon terfisi maddi dengeyi ve konumun niteliğini değiştiriyor.',forcing:true};
    const moved=game.get(to);
    const attacked=[];
    for(let rank=1;rank<=8;rank++)for(const file of FILES){
      const square=file+rank,target=game.get(square);
      if(!target||target.color===moved.color||square===to)continue;
      if(pieceAttacksSquare(game,to,square,moved))attacked.push({square,piece:target});
    }
    const valuable=attacked.filter(item=>VALUE_TYPES.has(item.piece.type));
    const king=attacked.some(item=>item.piece.type==='k');
    if((king&&valuable.length>=1)||valuable.length>=2){
      const names=valuable.slice(0,2).map(item=>item.piece.type==='q'?'vezir':item.piece.type==='r'?'kale':item.piece.type==='b'?'fil':'at');
      return {motif:'Çatal',description:'Önerilen taş aynı anda birden fazla değerli hedefe saldırıyor'+(names.length?' ('+names.join(', ')+')':'')+'.',forcing:true};
    }
    if(move.san.includes('+'))return {motif:'Şah',description:'Önerilen hamle şah çekerek rakibin cevaplarını sınırlandırıyor.',forcing:true};
    if(move.captured)return {motif:'Taş alışı',description:'Önerilen hamle taş alıyor; bunun gerçek kazanç olup olmadığı devam varyantındaki karşı alışlarla doğrulanmalı.',forcing:true};
    return {motif:'Konumsal hamle',description:'Bu hamle için mat, şah, terfi veya doğrulanmış çatal motifi tespit edilmedi. Fikir konumsal olabilir.',forcing:false};
  }catch{return {motif:'Belirlenemedi',description:'Taktik motif güvenilir biçimde çözümlenemedi.',forcing:false};}
}
