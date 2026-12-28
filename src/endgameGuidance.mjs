const FILES='abcdefgh';
const CORNERS=['a8','h1','a1','h8'];
function locate(fen,piece){
 const placement=String(fen??'').trim().split(/\s+/)[0];
 if(!placement)return null;
 const ranks=placement.split('/');
 if(ranks.length!==8)return null;
 for(let row=0;row<8;row++){
  let file=0;
  for(const token of ranks[row]){
   if(/[1-8]/.test(token)){file+=Number(token);continue;}
   if(token===piece)return FILES[file]+String(8-row);
   file++;
  }
 }
 return null;
}
function squareColor(square){
 if(!square||square.length!==2)return null;
 const file=FILES.indexOf(square[0]),row=8-Number(square[1]);
 if(file<0||row<0||row>7)return null;
 return (file+row)%2;
}
function cornerDistance(from,to){
 return Math.max(Math.abs(FILES.indexOf(from[0])-FILES.indexOf(to[0])),Math.abs(Number(from[1])-Number(to[1])));
}
export function getKbnkGuidance(fen){
 const bishopSquare=locate(fen,'B'),kingSquare=locate(fen,'k');
 if(!bishopSquare||!kingSquare)return null;
 const color=squareColor(bishopSquare);
 const targetCorners=CORNERS.filter(square=>squareColor(square)===color);
 const ranked=targetCorners.map(square=>({square,distance:cornerDistance(kingSquare,square)})).sort((a,b)=>a.distance-b.distance);
 const targetCorner=ranked[0]?.square;
 if(!targetCorner)return null;
 const rank=Number(kingSquare[1]),file=kingSquare[0];
 const onEdge=rank===1||rank===8||file==='a'||file==='h';
 const onCorner=onEdge&&(rank===1||rank===8)&&(file==='a'||file==='h');
 let stage,title,hint;
 if(kingSquare===targetCorner){
  stage='corner-control';title='Doğru köşe: alanı koru';
  hint='Rakip şah filinin kontrol ettiği köşede. Şahını yaklaştır, atınla kaçış karelerini kapat ve filinle mat ağını daralt.';
 }else if(onCorner){
  stage='wrong-corner';title='Yanlış renkli köşe';
  hint='Rakip şah filinin kontrol etmediği köşede. Şahı kenar boyunca doğru renkli köşeye aktarmalısın; atınla geri dönüş karelerini kontrol et.';
 }else if(onEdge){
  stage='edge-drive';title='Kenar boyunca yönlendir';
  hint='Rakip şah kenarda. Filin kontrol ettiği köşeye giden kenarı seç; şahınla yaklaşırken atın kaçış karelerini kapatsın.';
 }else{
  stage='drive-to-edge';title='Şahı kenara sür';
  hint='Önce rakip şahın hareket alanını daralt. Kendi şahını yaklaştır, filinle bir diyagonal sınır oluştur ve atı kaçış karelerine göre konumlandır.';
 }
 return {bishopSquare,kingSquare,targetCorner,targetCorners,distance:ranked[0].distance,stage,title,hint};
}
