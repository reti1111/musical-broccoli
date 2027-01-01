import { Chess } from 'chess.js';
const FILES='abcdefgh';
const VALUE={p:1,n:3,b:3,r:5,q:9,k:100};
const VALUABLE=new Set(['q','r','b','n']);
const DIRECTIONS={b:[[1,1],[1,-1],[-1,1],[-1,-1]],r:[[1,0],[-1,0],[0,1],[0,-1]],q:[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]]};
function squareAt(file,rank){return file>=0&&file<8&&rank>=1&&rank<=8?FILES[file]+rank:null;}
function rayMotif(game,origin,piece){
 for(const [df,dr] of DIRECTIONS[piece.type]??[]){
  let file=FILES.indexOf(origin[0])+df,rank=Number(origin[1])+dr,first=null;
  while(squareAt(file,rank)){
   const square=squareAt(file,rank),target=game.get(square);
   if(target){
    if(!first){if(target.color===piece.color)break;first={square,piece:target};}
    else{
     if(target.color!==piece.color){
      const a=first.piece,b=target;
      if(a.type!=='k'&&['k','q'].includes(b.type))
       return {motif:'Açmaz',description:'Önerilen taş, rakip taşın arkasındaki şahı veya veziri aynı hat üzerinde baskı altında bırakıyor. İlk taşın hareketi önemli materyal kaybına yol açabilir.',forcing:true,targets:[first.square,square]};
      if((a.type==='k'||a.type==='q'||VALUE[a.type]>=VALUE[b.type])&&VALUABLE.has(b.type))
       return {motif:'Şiş',description:'Önerilen taş önce daha değerli bir hedefe saldırıyor; hedef yer değiştirirse arkasındaki taş açığa çıkabilir.',forcing:true,targets:[first.square,square]};
     }
     break;
    }
   }
   file+=df;rank+=dr;
  }
 }
 return null;
}
/** Conservative motifs for a legal engine candidate. Pin/skewer require two enemy targets on one clear slider ray. */
export function detectTacticalMotif(fen,uci){
 try{
  if(typeof fen!=='string'||typeof uci!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci))return {motif:'Belirlenemedi',description:'Motor hamlesi doğrulanamadı.',forcing:false};
  const game=new Chess(fen),from=uci.slice(0,2),to=uci.slice(2,4),piece=game.get(from);
  if(!piece||piece.color!==game.turn())return {motif:'Belirlenemedi',description:'Motor hamlesi bu konumda doğrulanamadı.',forcing:false};
  const move=game.move({from,to,...(uci[4]?{promotion:uci[4]}:{})});
  if(!move)return {motif:'Belirlenemedi',description:'Motor hamlesi yasal değil.',forcing:false};
  if(move.san.includes('#'))return {motif:'Mat',description:'Motorun önerdiği hamle doğrudan mat ediyor.',forcing:true,targets:[to]};
  if(move.promotion)return {motif:'Terfi',description:'Piyon terfisi maddi dengeyi ve konumun niteliğini değiştiriyor.',forcing:true,targets:[to]};
  const moved=game.get(to),lineMotif=rayMotif(game,to,moved);
  if(lineMotif)return lineMotif;
  const attacked=[];
  for(let rank=1;rank<=8;rank++)for(const file of FILES){
   const square=file+rank,target=game.get(square);
   if(!target||target.color===moved.color||square===to)continue;
   const df=FILES.indexOf(square[0])-FILES.indexOf(to[0]),dr=Number(square[1])-Number(to[1]),af=Math.abs(df),ar=Math.abs(dr);
   let attacks=false;
   if(moved.type==='p')attacks=af===1&&dr===(moved.color==='w'?1:-1);
   else if(moved.type==='n')attacks=(af===1&&ar===2)||(af===2&&ar===1);
   else if(moved.type==='k')attacks=Math.max(af,ar)===1;
   else if(moved.type==='b')attacks=af===ar&&af>0;
   else if(moved.type==='r')attacks=(df===0&&dr!==0)||(dr===0&&df!==0);
   else if(moved.type==='q')attacks=(af===ar&&af>0)||(df===0&&dr!==0)||(dr===0&&df!==0);
   if(attacks){
    let clear=true;
    if(['b','r','q'].includes(moved.type)){
     const stepF=Math.sign(df),stepR=Math.sign(dr);let f=FILES.indexOf(to[0])+stepF,r=Number(to[1])+stepR;
     while(f!==FILES.indexOf(square[0])||r!==Number(square[1])){if(game.get(FILES[f]+r)){clear=false;break;}f+=stepF;r+=stepR;}
    }
    if(clear)attacked.push({square,piece:target});
   }
  }
  const valuable=attacked.filter(item=>VALUABLE.has(item.piece.type)),king=attacked.some(item=>item.piece.type==='k');
  if((king&&valuable.length>=1)||valuable.length>=2){
   const names=valuable.slice(0,2).map(item=>item.piece.type==='q'?'vezir':item.piece.type==='r'?'kale':item.piece.type==='b'?'fil':'at');
   return {motif:'Çatal',description:'Önerilen taş aynı anda birden fazla değerli hedefe saldırıyor'+(names.length?' ('+names.join(', ')+')':'')+'. Rakibin savunma hamlesiyle hedeflerden birini koruyup koruyamayacağı varyantta kontrol edilmeli.',forcing:true,targets:attacked.map(item=>item.square)};
  }
  if(move.san.includes('+')&&game.isCheck())return {motif:'Şah',description:'Önerilen hamle şah çekiyor; rakibin cevapları yasal şah savunmalarıyla sınırlı.',forcing:true,targets:[to]};
  if(move.captured)return {motif:'Taş alışı',description:'Önerilen hamle taş alıyor; bunun gerçek kazanç olup olmadığı devam varyantındaki karşı alışlarla doğrulanmalı.',forcing:false,targets:[to]};
  return {motif:'Konumsal hamle',description:'Bu hamle için doğrudan mat, şah, terfi, çatal, açmaz veya şiş motifi doğrulanmadı. Fikir konumsal olabilir.',forcing:false,targets:[]};
 }catch{return {motif:'Belirlenemedi',description:'Taktik motif güvenilir biçimde çözümlenemedi.',forcing:false};}
}
