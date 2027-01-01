import { lazy, Suspense, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import type { AppPage } from './PageTabs';
import studyData from './studyData.json';
import { readMistakeInsights, type MistakeInsightSnapshot } from './mistakeInsights';
import PersonalMistakeTrainer from './PersonalMistakeTrainer';
import WeeklyTrainingChallenge from './WeeklyTrainingChallenge';
import WeeklyLeague from './WeeklyLeague';
import AcademyLibrary from './AcademyLibrary';
import TacticalDuelCenter from './TacticalDuelCenter';
import DailyPuzzleCenter from './DailyPuzzleCenter';
import PuzzleRushCenter from './PuzzleRushCenter';
import PuzzleStreakCenter from './PuzzleStreakCenter';
import EndgameLab from './EndgameLab';
import TacticalCurriculum from './TacticalCurriculum';
import ImportedTacticsLibrary from './ImportedTacticsLibrary';
const GambitTacticsArena=lazy(()=>import('./GambitTacticsArena'));
const PerformanceLab=lazy(()=>import('./PerformanceLab'));

type ArchiveGame={id:number;pgn:string;result:string;date:string;moves:number;outcome?:'win'|'loss'|'draw';mode?:string;provider?:string};
type Props={archive:ArchiveGame[];onNavigate:(page:AppPage)=>void};
type LessonTrack={id:string;level:string;label:string;description:string;lessons:{id:string;title:string;category:string;minutes:number;summary:string;content:string;task:string}[]};
const TRACKS=(studyData as {tracks:LessonTrack[]}).tracks;
const FILES='abcdefgh';
const PUZZLE_FEN='r1bqkb1r/pppppppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNBQKBNR w KQkq - 4 4';
const PIECES:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const QUIZ=[
 {question:'Rakibin şahı tehdit altındayken ilk neyi kontrol etmelisin?',answers:['Şahı kurtaran yasal hamleleri','Rastgele bir piyon sürüşünü','Veziri değişmeyi'],correct:0,why:'Şah çekildiğinde tehdidi hemen ortadan kaldırmalısın: şahı kaçır, saldıran taşı al veya araya gir.'},
 {question:'Açılışta genellikle hangi üç ilke önemlidir?',answers:['Veziri erken çıkarmak, piyon toplamak, aynı taşı oynamak','Merkezi kontrol, taş gelişimi, şah güvenliği','Sadece kanat piyonlarını sürmek'],correct:1,why:'Merkez, gelişim ve şah güvenliği açılış kararlarının temelidir.'},
 {question:'Pat hangi durumda oluşur?',answers:['Şah tehdit altındayken yasal hamle kalmazsa','Sırası gelen oyuncunun şahı tehditte değilken yasal hamlesi kalmazsa','Her iki oyuncunun da veziri kalmayınca'],correct:1,why:'Pat beraberliktir. Şah tehdit altında olsaydı ve kurtuluş olmasaydı mat olurdu.'},
 {question:'Bir taktiği hesaplamaya başlarken hangi hamle gruplarını önce ararsın?',answers:['Şah çekişleri, taş almalar, tehditler','Yalnızca piyon hamleleri','Sadece rok'],correct:0,why:'Zorlayıcı hamleler rakibin seçeneklerini daraltır ve hesaplamayı sistematikleştirir.'}
];

export default function TrainingHub({archive,onNavigate}:Props){
 const [tab,setTab]=useState<'home'|'courses'|'class'|'practice'|'insights'|'academy'|'duels'|'rush'|'streak'|'endgames'|'tactics'|'performance'>('home');
 const [puzzleFen,setPuzzleFen]=useState(PUZZLE_FEN);
 const [selected,setSelected]=useState<Square|null>(null);
 const [targets,setTargets]=useState<Square[]>([]);
 const [solved,setSolved]=useState(false);
 const [puzzleNotice,setPuzzleNotice]=useState('Beyaz oynuyor. Tek hamlede matı bul.');
 const [quizIndex,setQuizIndex]=useState(0);
 const [quizAnswer,setQuizAnswer]=useState<number|null>(null);
 const [quizScore,setQuizScore]=useState(0);
 const [mistakeInsights,setMistakeInsights]=useState<MistakeInsightSnapshot>(()=>readMistakeInsights());
 const game=new Chess(puzzleFen);
 const squares=Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square);
 const stats=useMemo(()=>{
  const valid=archive.filter(item=>item.pgn);
  const wins=valid.filter(item=>item.outcome==='win').length;
  const losses=valid.filter(item=>item.outcome==='loss').length;
  const draws=valid.filter(item=>item.outcome==='draw').length;
  const avgMoves=valid.length?Math.round(valid.reduce((sum,item)=>sum+(item.moves||0),0)/valid.length):0;
  const openings=new Map<string,number>();
  for(const item of valid){try{const parsed=new Chess();parsed.loadPgn(item.pgn);const header=parsed.header();const opening=header.Opening||header.ECO;if(opening)openings.set(opening,(openings.get(opening)||0)+1);}catch{/* Skip invalid archived PGNs. */}}
  const common=[...openings.entries()].sort((a,b)=>b[1]-a[1])[0];
  return {games:valid.length,wins,losses,draws,avgMoves,winRate:valid.length?Math.round(wins/valid.length*100):0,commonOpening:common?.[0]??'Henüz yeterli veri yok',openingCount:openings.size};
 },[archive]);
 const clickSquare=(square:Square)=>{
  if(solved)return;
  if(selected&&targets.includes(square)){
   const next=new Chess(PUZZLE_FEN);
   try{
    const move=next.move({from:selected,to:square,promotion:'q'});
    if(move?.san==='Qxf7#'&&next.isCheckmate()){
     setPuzzleFen(next.fen());setSolved(true);setPuzzleNotice('Mükemmel! Qxf7# mat. Filin veziri koruyor.');setSelected(null);setTargets([]);return;
    }
    setPuzzleNotice('Bu hamle matı bulmuyor. Rakibin şahına giden en kısa yolu tekrar hesapla.');
   }catch{setPuzzleNotice('Bu hamle yasal değil. Başka bir kare dene.');}
   setSelected(null);setTargets([]);return;
  }
  const piece=game.get(square);
  if(piece&&piece.color===game.turn()){
   setSelected(square);setTargets(game.moves({square,verbose:true}).map(move=>move.to as Square));
  }else{setSelected(null);setTargets([]);}
 };
 const boardDrag=useBoardDrag<Square>((from,to)=>{
  if(solved)return;
  const next=new Chess(PUZZLE_FEN);
  try{const move=next.move({from,to,promotion:'q'});if(move?.san==='Qxf7#'&&next.isCheckmate()){setPuzzleFen(next.fen());setSolved(true);setPuzzleNotice('Mükemmel! Qxf7# mat. Filin veziri koruyor.');setSelected(null);setTargets([]);return;}setPuzzleNotice('Bu hamle matı bulmuyor. Rakibin şahına giden en kısa yolu tekrar hesapla.');}
  catch{setPuzzleNotice('Bu hamle yasal değil. Başka bir kare dene.');}
  setSelected(null);setTargets([]);
 },from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn()&&!solved);});
 const resetPuzzle=()=>{setPuzzleFen(PUZZLE_FEN);setSelected(null);setTargets([]);setSolved(false);setPuzzleNotice('Beyaz oynuyor. Tek hamlede matı bul.');};
 const nextQuiz=()=>{setQuizAnswer(null);setQuizIndex(value=>(value+1)%QUIZ.length);};
 const answerQuiz=(index:number)=>{if(quizAnswer!==null)return;setQuizAnswer(index);if(index===QUIZ[quizIndex].correct)setQuizScore(value=>value+1);};
 const tabButton=(id:typeof tab,label:string)=> <button type="button" className={tab===id?'active':''} onClick={()=>setTab(id)}>{label}</button>;
 return <main className="app-shell training-shell">
  <header className="training-header"><div><p className="eyebrow">VEYRA CHESS · GELİŞİM MERKEZİ</p><h1>Eğitim <em>al.</em></h1><p>Öğren, tahtada dene, oyunlarını incele ve gelişimini takip et.</p></div><div className="training-mark">♞</div></header>
  <nav className="training-tabs" aria-label="Eğitim merkezi">{tabButton('home','Genel bakış')}{tabButton('courses','Kurslar')}{tabButton('class','Analiz sınıfı')}{tabButton('practice','Pratik yap')}{tabButton('tactics','Taktik laboratuvarı')}{tabButton('performance','Performans laboratuvarı')}{tabButton('rush','Puzzle Rush')}{tabButton('streak','Puzzle Streak')}{tabButton('endgames','Oyun sonu')}{tabButton('insights','Veyra Insights')}{tabButton('academy','Açılış laboratuvarı')}{tabButton('duels','Arkadaş düellosu')}</nav>
  {tab==='home'&&<section className="training-content">
   <DailyPuzzleCenter/><WeeklyTrainingChallenge/><WeeklyLeague/>\n   <div className="training-welcome"><div><span>BUGÜNÜN HEDEFİ</span><h2>Her oyundan bir şey öğren.</h2><p>Kısa bir ders, bir taktik sorusu ve bir oyun incelemesiyle düzenli gelişim sağla.</p></div><button onClick={()=>setTab('practice')}>Pratiğe başla →</button></div>
   <div className="training-quick-grid">
    <button onClick={()=>setTab('courses')}><span>▤</span><b>Kurslar</b><small>{TRACKS.reduce((n,t)=>n+t.lessons.length,0)} ders · 4 seviye</small><i>İçeri gir →</i></button>
    <button onClick={()=>setTab('class')}><span>⌕</span><b>Analiz sınıfı</b><small>Hamleleri incele ve planını açıkla</small><i>Çalışmaya başla →</i></button>
    <button onClick={()=>setTab('practice')}><span>♟</span><b>Pratik yap</b><small>Mat bulmacası ve satranç bilgisi</small><i>Alıştırmaları aç →</i></button>
    <button onClick={()=>setTab('insights')}><span>◷</span><b>Veyra Insights</b><small>Oyun geçmişinden gelişim özeti</small><i>Raporu gör →</i></button><button onClick={()=>setTab('academy')}><span>♜</span><b>Açılış laboratuvarı</b><small>25 gambit · tuzaklar · gelişim</small><i>Akademiyi keşfet →</i></button><button onClick={()=>setTab('duels')}><span>⚔</span><b>Arkadaş düellosu</b><small>Aynı taktik sorusunda yarış</small><i>Meydan oku →</i></button><button onClick={()=>onNavigate('play')}><span>♞</span><b>Botla antrenman</b><small>Seviyene uygun rakiple pratik maç</small><i>Maça başla →</i></button><button onClick={()=>setTab('tactics')}><span>♞</span><b>Taktik laboratuvarı</b><small>Çatal, açmaz ve çok hamleli kombinasyonlar</small><i>Çalışmaya başla →</i></button><button onClick={()=>setTab('rush')}><span>⚡</span><b>Puzzle Rush</b><small>3 dakikada hız ve taktik serisi</small><i>Rekorunu dene →</i></button><button onClick={()=>setTab('streak')}><span>♜</span><b>Puzzle Streak</b><small>Süre baskısı olmadan seri yap</small><i>Serini başlat →</i></button><button onClick={()=>setTab('endgames')}><span>♔</span><b>Endgame Lab</b><small>Şah, kale ve piyon oyun sonları</small><i>Teknik çalış →</i></button>
   </div>
   <div className="training-section-head"><div><p className="eyebrow">ÖĞRENME YOLU</p><h2>Seviyene göre kurs seç</h2></div><button onClick={()=>setTab('courses')}>Tüm kurslar →</button></div>
   <div className="training-course-grid">{TRACKS.map(track=><article className="training-course-card" key={track.id}><small>{track.level.toUpperCase()}</small><h3>{track.label}</h3><p>{track.description}</p><div><b>{track.lessons.length} ders</b><span>Yaklaşık {track.lessons.reduce((n,l)=>n+l.minutes,0)} dakika</span></div><button onClick={()=>onNavigate('academy')}>Akademide aç →</button></article>)}</div>
  </section>}
  {tab==='courses'&&<section className="training-content"><div className="training-section-head"><div><p className="eyebrow">KADEMELİ MÜFREDAT</p><h2>Satranç kursları</h2><p>Her seviyede temel bilgilerden ileri oyun anlayışına ilerle.</p></div><span>{TRACKS.reduce((n,t)=>n+t.lessons.length,0)} ders</span></div><div className="training-course-grid">{TRACKS.map(track=><article className="training-course-card" key={track.id}><small>{track.level.toUpperCase()}</small><h3>{track.label}</h3><p>{track.description}</p><ul>{track.lessons.slice(0,5).map(lesson=><li key={lesson.id}>{lesson.title} <span>{lesson.minutes} dk</span></li>)}</ul><button onClick={()=>onNavigate('academy')}>Kursu aç ve derslere başla →</button></article>)}</div></section>}
  {tab==='class'&&<section className="training-content"><div className="training-section-head"><div><p className="eyebrow">BİRLİKTE DÜŞÜN</p><h2>Analiz sınıfı</h2><p>Bir konumu incele, aday hamlelerini yaz, motorun önerileriyle karşılaştır.</p></div></div><div className="training-class-grid"><article><span>01 · KENDİ OYUNUN</span><h3>Oyununu analiz et</h3><p>PGN veya FEN yükle, Stockfish çizgilerini gör ve varyantları karşılaştır.</p><button onClick={()=>onNavigate('analysis')}>Analiz masasını aç →</button></article><article><span>02 · GEÇMİŞ MAÇLAR</span><h3>Bir maçı yeniden oyna</h3><p>Arşivindeki oyunu aç, kritik anları belirle ve farklı hamleler dene.</p><button onClick={()=>onNavigate('records')}>Oyun arşivini aç →</button></article><article><span>03 · AÇILIŞ PLANI</span><h3>Konumu anlamlandır</h3><p>Açılış çizgilerindeki planları ve tipik hataları tahta üzerinde çalış.</p><button onClick={()=>onNavigate('openings')}>Açılış gezginini aç →</button></article><article><span>04 · ANTRENMAN MAÇI</span><h3>Botla pratik yap</h3><p>Öğrendiğin fikirleri kendi hızında bir maçta uygula.</p><button onClick={()=>onNavigate('play')}>Antrenman maçı başlat →</button></article></div><div className="training-note">Analiz motoru öneri üretir; en iyi öğrenme için her varyantın neden işe yaradığını kendi cümlenle açıkla.</div></section>}
  {tab==='practice'&&<section className="training-content"><DailyPuzzleCenter/><div className="training-section-head"><div><p className="eyebrow">TAHTA ÜZERİNDE ÇALIŞ</p><h2>Taktik antrenmanı</h2><p>Bu konumda beyazın tek hamlede matını bul. Taşları seçip hedef kareye dokun.</p></div><span className="training-puzzle-tag">MAT · 1 HAMLE</span></div><div className="training-puzzle-layout"><div className="training-puzzle-board">{squares.map((square,index)=>{const piece=game.get(square),row=Math.floor(index/8),file=index%8;return <button key={square} className={((row+file)%2?'dark':'light')+(selected===square?' selected':'')+(targets.includes(square)?' target':'')} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;clickSquare(square);}} aria-label={square}>{file===0&&<small>{8-row}</small>}{row===7&&<small>{FILES[file]}</small>}{piece&&<span {...boardDrag.pieceProps(square,piece.color===game.turn()&&!solved)} className={piece.color==='w'?'white-piece':'black-piece'}>{PIECES[piece.color+piece.type]}</span>}</button>;})}</div><aside className="training-puzzle-info"><small>GÖREV 01</small><h3>Şah matı bul</h3><p>Beyazın veziri h5'te. Fil c4'ten hangi kareyi koruyor? Rakip şahın kaçış karelerini hesapla.</p><div className={solved?'training-feedback success':'training-feedback'}>{puzzleNotice}</div><button onClick={resetPuzzle}>{solved?'Yeniden çöz':'Konumu sıfırla'}</button></aside></div><WeeklyTrainingChallenge/><PersonalMistakeTrainer/><div className="training-quiz"><div><p className="eyebrow">BİLGİ KONTROLÜ · {quizIndex+1}/{QUIZ.length}</p><h3>{QUIZ[quizIndex].question}</h3></div><div className="training-answers">{QUIZ[quizIndex].answers.map((answer,index)=><button key={answer} className={quizAnswer===index?(index===QUIZ[quizIndex].correct?'correct':'wrong'):''} disabled={quizAnswer!==null} onClick={()=>answerQuiz(index)}>{String.fromCharCode(65+index)}. {answer}</button>)}</div>{quizAnswer!==null&&<div className="training-quiz-feedback"><b>{quizAnswer===QUIZ[quizIndex].correct?'Doğru cevap!':'Bir daha düşün ve öğren.'}</b><p>{QUIZ[quizIndex].why}</p><button onClick={nextQuiz}>Sonraki soru →</button></div>}<small className="training-score">Doğru cevap: {quizScore}</small></div></section>}
  {tab==='tactics'&&<section className="training-content"><ImportedTacticsLibrary/><Suspense fallback={<div role="status">Günün taktikleri yükleniyor…</div>}><GambitTacticsArena/></Suspense><details className="lesson-details"><summary>Temel taktik laboratuvarı · 5 ek çalışma</summary><TacticalCurriculum/></details></section>}
  {tab==='performance'&&<section className="training-content"><Suspense fallback={<div role="status">Performans laboratuvarı yükleniyor…</div>}><PerformanceLab/></Suspense></section>}
  {tab==='rush'&&<section className="training-content"><PuzzleRushCenter/></section>}
   {tab==='streak'&&<section className="training-content"><PuzzleStreakCenter/></section>}
  {tab==='endgames'&&<section className="training-content"><EndgameLab/></section>}
  {tab==='academy'&&<section className="training-content"><AcademyLibrary/></section>}
  {tab==='duels'&&<section className="training-content"><TacticalDuelCenter/></section>}
  {tab==='insights'&&<section className="training-content"><div className="training-section-head"><div><p className="eyebrow">OYUNLARINDAN ÖĞREN</p><h2>Veyra Insights</h2><p>Aimchess benzeri gelişim özeti: arşivindeki maçlardan ölçülebilen istatistikleri çıkarır.</p></div><span className="training-insights-mark">✦</span></div><div className="training-metrics"><article><small>ARŞİVDEKİ OYUN</small><b>{stats.games}</b><span>İncelenebilir maç</span></article><article><small>GALİBİYET ORANI</small><b>{stats.winRate}%</b><span>{stats.wins} galibiyet</span></article><article><small>ORTALAMA UZUNLUK</small><b>{stats.avgMoves}</b><span>Yarım hamle / oyun</span></article><article><small>BERABERLİK</small><b>{stats.draws}</b><span>{stats.losses} mağlubiyet</span></article></div><div className="training-insights-grid"><article><small>SIK OYNADIĞIN AÇILIŞ</small><h3>{stats.commonOpening}</h3><p>{stats.openingCount?stats.openingCount+' farklı açılış etiketi arşivinde bulunuyor.':'PGN dosyalarında açılış etiketi bulunan oyunlar henüz yok.'}</p></article><article><small>ÖNERİLEN SONRAKİ ADIM</small><h3>{stats.games<3?'Önce oyun örneği biriktir':stats.losses>stats.wins?'Mağlubiyetlerini incele':'İyi oyunlarını karşılaştır'}</h3><p>{stats.games<3?'En az üç tamamlanmış oyundan sonra daha anlamlı bir gelişim özeti oluşur.':stats.losses>stats.wins?'Kaybettiğin oyunlardan birini seç ve kritik hamlelerde başka adayları dene.':'Kazandığın oyunlarda da karar anlarını incele; tekrar edilebilir iyi planları belirle.'}</p><button onClick={()=>onNavigate('records')}>Oyun arşivine git →</button></article></div><section className="training-course-card" style={{marginTop:18}}><div className="training-section-head"><div><p className="eyebrow">STOCKFISH İNCELEMELERİNDEN</p><h2>Tekrarlayan hata örüntülerin</h2><p>Yalnızca tamamlanmış Game Review analizlerinden kaydedilen gerçek motor bulguları.</p></div><button onClick={()=>setMistakeInsights(readMistakeInsights())}>Yenile</button></div>{mistakeInsights.games===0?<p>Henüz tamamlanmış bir Stockfish incelemen kaydedilmedi. Bir oyunu Game Review'de analiz ettiğinde burada hangi hata türlerinin tekrarlandığını göreceksin.</p>:<><div className="training-metrics"><article><small>İNCELENEN OYUN</small><b>{mistakeInsights.games}</b><span>Tekil PGN</span></article><article><small>HATA ÖRNEĞİ</small><b>{mistakeInsights.mistakes}</b><span>60 cp üzeri kayıp</span></article><article><small>ORT. KAYIP</small><b>{mistakeInsights.averageLoss}</b><span>Centipawn · hata örnekleri</span></article><article><small>SON İNCELEME</small><b>{mistakeInsights.lastReviewed||'—'}</b><span>Yerel kayıt</span></article></div><div className="training-insights-grid">{mistakeInsights.categories.map(item=><article key={item.id}><small>{item.label.toUpperCase()}</small><h3>{item.count} kez</h3><p>{item.description}</p><div style={{height:7,background:'var(--surface-2,#263a30)',borderRadius:8,overflow:'hidden'}}><div style={{height:'100%',width:(mistakeInsights.mistakes?Math.round(item.count/mistakeInsights.mistakes*100):0)+'%',background:'#70c9a0'}}/></div></article>)}</div><article className="training-course-card" style={{marginTop:14}}><small>ÖNERİLEN ÇALIŞMA</small><h3>{mistakeInsights.recommendation.title}</h3><p>{mistakeInsights.recommendation.description}</p><button onClick={()=>onNavigate('game-review')}>Game Review'de yeni analiz yap →</button></article></>}</section><div className="training-note">Şeffaflık: Bu örüntüler sadece Game Review'de Stockfish ile tamamlanan analizlerden türetilir. Kategori, motorun önerdiği en iyi hamlenin biçimine göre belirlenir; bu bir insan eğitmeninin kesin taktik teşhisi değildir. Kayıtlar bu tarayıcıda tutulur.</div></section>}
 </main>;
}
