import { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { useBoardDrag } from './boardDrag';
import studyJson from './studyData.json';
import { loadSettings } from './settingsStore';
import AcademyLibrary from './AcademyLibrary';
import MasterGamesCenter from './MasterGamesCenter';

type Lesson={id:string;title:string;category:string;minutes:number;summary:string;content:string;task:string};
type Track={id:string;level:string;label:string;description:string;lessons:Lesson[]};
type Opening={id:string;eco:string;name:string;side:string;level:string;moves:string[];idea:string;plan:string;blackPlan:string;mistake:string};
type TopicGroup={category:string;topics:[string,string][]};
type StudyData={tracks:Track[];openings:Opening[];themeGroups:TopicGroup[]};
const DATA=studyJson as unknown as StudyData;
const GLYPHS:Record<string,string>={wk:'♔',wq:'♕',wr:'♖',wb:'♗',wn:'♘',wp:'♙',bk:'♚',bq:'♛',br:'♜',bb:'♝',bn:'♞',bp:'♟'};
const FILES='abcdefgh';
const STORE_KEY='checkmate-arena-study-progress-v1';
const OPENING_FAVORITES_KEY='veyra:academy:opening-favorites:v1';
const OPENING_NOTES_KEY='veyra:academy:opening-notes:v1';
function readStringList(key:string):string[]{try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'):[];}catch{return [];}}
function readStringMap(key:string):Record<string,string>{try{const value=JSON.parse(localStorage.getItem(key)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).filter((entry):entry is [string,string]=>typeof entry[1]==='string')):{};}catch{return {};}}
type Tab='paths'|'library'|'openings'|'coach'|'gambits'|'masters';
type Props={onBack:()=>void;initialTab?:Tab};

function Board({game,onSquare,onMove,selected,targets}:{
 game:Chess;onSquare:(square:Square)=>void;onMove:(from:Square,to:Square)=>void;selected:Square|null;targets:Square[];
}){
 const boardDrag=useBoardDrag<Square>(onMove,from=>{const piece=game.get(from);return Boolean(piece&&piece.color===game.turn());});
 const squares=Array.from({length:64},(_,i)=>(FILES[i%8]+String(8-Math.floor(i/8))) as Square);
 return <div className="study-board" role="grid" aria-label="Eğitim satranç tahtası">
  {squares.map((square,index)=>{
   const piece=game.get(square),row=Math.floor(index/8),file=index%8,light=(row+file)%2===0;
   return <button type="button" role="gridcell" key={square} aria-label={square+(piece?' '+(piece.color==='w'?'beyaz':'siyah')+' '+piece.type:'')} {...boardDrag.squareProps(square)} onClick={()=>{if(boardDrag.shouldIgnoreClick())return;onSquare(square);}} className={'study-square '+(light?'light':'dark')+(selected===square?' selected':'')}>
    {file===0&&<small className="study-coordinate rank">{8-row}</small>}
    {row===7&&<small className="study-coordinate file">{FILES[file]}</small>}
    {piece&&<span {...boardDrag.pieceProps(square,piece.color===game.turn())} className={'study-piece '+(piece.color==='w'?'white':'black')}>{GLYPHS[(piece.color==='w'?'w':'b')+piece.type]}</span>}
    {targets.includes(square)&&<i className={piece?'capture':'dot'}/>}
   </button>;
  })}
 </div>;
}

export default function StudyCenter({onBack,initialTab='paths'}:Props){
 const [tab,setTab]=useState<Tab>(initialTab);
 const [trackId,setTrackId]=useState('new'),[lessonId,setLessonId]=useState('board');
 const [librarySearch,setLibrarySearch]=useState(''),[libraryCategory,setLibraryCategory]=useState('Tümü');
 const [selectedTopic,setSelectedTopic]=useState<{category:string;title:string;detail:string}|null>(null);
 const [completed,setCompleted]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem(STORE_KEY)||'[]');}catch{return [];}});
 const [studySettings,setStudySettings]=useState(()=>loadSettings());
 const [openingSearch,setOpeningSearch]=useState(''),[openingFilter,setOpeningFilter]=useState('Tümü'),[openingId,setOpeningId]=useState('italian');
 const [favoriteOpenings,setFavoriteOpenings]=useState<string[]>(()=>readStringList(OPENING_FAVORITES_KEY));
 const [openingNotes,setOpeningNotes]=useState<Record<string,string>>(()=>readStringMap(OPENING_NOTES_KEY));
 const [openingNote,setOpeningNote]=useState('');
 const [favoritesOnly,setFavoritesOnly]=useState(false);
 const [linePly,setLinePly]=useState(0),[customFen,setCustomFen]=useState<string|null>(null);
 const [selectedSquare,setSelectedSquare]=useState<Square|null>(null),[targets,setTargets]=useState<Square[]>([]);
 const [pendingPromotion,setPendingPromotion]=useState<{from:Square;to:Square;color:'w'|'b'}|null>(null);
 const [openingNotice,setOpeningNotice]=useState('Devam hamlelerini incele veya tahtada yasal hamleler dene.');
 const [coachLevel,setCoachLevel]=useState('Başlangıç'),[coachGoal,setCoachGoal]=useState('Taktik'),[coachMinutes,setCoachMinutes]=useState(20);
 const [coachPlan,setCoachPlan]=useState<Lesson[]>([]),[coachQuestion,setCoachQuestion]=useState('');
 const [coachAnswer,setCoachAnswer]=useState('Önce hedefini seç. Sana kısa ve uygulanabilir bir çalışma planı hazırlayayım.');
 const tracks=DATA.tracks;
 const allLessons=useMemo(()=>tracks.flatMap(track=>track.lessons.map(lesson=>({...lesson,trackId:track.id,level:track.level}))),[tracks]);
 const activeTrack=tracks.find(track=>track.id===trackId)??tracks[0];
 const selectedLesson=activeTrack.lessons.find(lesson=>lesson.id===lessonId)??activeTrack.lessons[0];
 const opening=DATA.openings.find(item=>item.id===openingId)??DATA.openings[0];
 useEffect(()=>{const refresh=()=>setStudySettings(loadSettings());window.addEventListener('checkmate-settings-change',refresh);return()=>window.removeEventListener('checkmate-settings-change',refresh);},[]);
 useEffect(()=>{if(!studySettings.autoSaveStudy)return;try{localStorage.setItem(STORE_KEY,JSON.stringify(completed));}catch{/* Storage may be unavailable. */}},[completed,studySettings.autoSaveStudy]);
 useEffect(()=>{try{localStorage.setItem(OPENING_FAVORITES_KEY,JSON.stringify(favoriteOpenings));}catch{/* Local storage may be unavailable. */}},[favoriteOpenings]);
 useEffect(()=>{try{localStorage.setItem(OPENING_NOTES_KEY,JSON.stringify(openingNotes));}catch{/* Local storage may be unavailable. */}},[openingNotes]);
 useEffect(()=>{if(!studySettings.coachEnabled&&tab==='coach')setTab('paths');},[studySettings.coachEnabled,tab]);
 useEffect(()=>{setLinePly(0);setCustomFen(null);setSelectedSquare(null);setTargets([]);setPendingPromotion(null);setOpeningNotice('Devam hamlelerini incele veya tahtada yasal hamleler dene.');setOpeningNote(openingNotes[openingId]??'');},[openingId]);
 const currentOpeningGame=useMemo(()=>{
  if(customFen){try{return new Chess(customFen);}catch{/* Fall back to the guided line. */}}
  const game=new Chess();
  for(const san of opening.moves.slice(0,linePly)){try{game.move(san);}catch{break;}}
  return game;
 },[opening,linePly,customFen]);
 const openingLegal=useMemo(()=>selectedSquare?currentOpeningGame.moves({square:selectedSquare,verbose:true}).map(move=>move.to as Square):[],[currentOpeningGame,selectedSquare]);
 const categories=['Tümü',...DATA.themeGroups.map(group=>group.category)];
 const allTopics=useMemo(()=>DATA.themeGroups.flatMap(group=>group.topics.map(([title,detail])=>({category:group.category,title,detail}))),[]);
 const filteredTopics=allTopics.filter(topic=>(libraryCategory==='Tümü'||topic.category===libraryCategory)&&(!librarySearch||[topic.title,topic.detail,topic.category].join(' ').toLocaleLowerCase('tr-TR').includes(librarySearch.toLocaleLowerCase('tr-TR'))));
 const filteredOpenings=DATA.openings.filter(item=>(openingFilter==='Tümü'||item.side===openingFilter)&&(!favoritesOnly||favoriteOpenings.includes(item.id))&&(!openingSearch||[item.name,item.eco,item.idea].join(' ').toLocaleLowerCase('tr-TR').includes(openingSearch.toLocaleLowerCase('tr-TR'))));
 const toggleOpeningFavorite=(id:string)=>setFavoriteOpenings(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id]);
 const saveOpeningNote=()=>setOpeningNotes(current=>({...current,[openingId]:openingNote.trim()}));
 const totalLessons=allLessons.length,doneCount=allLessons.filter(lesson=>completed.includes(lesson.id)).length;
 const completeLesson=()=>setCompleted(current=>current.includes(selectedLesson.id)?current.filter(id=>id!==selectedLesson.id):[...current,selectedLesson.id]);
 const goToLesson=(lesson:Lesson,track:string)=>{setTrackId(track);setLessonId(lesson.id);setTab('paths');};
 const switchTab=(next:Tab)=>{setTab(next);setSelectedTopic(null);};
 const clickOpeningSquare=(square:Square)=>{
  if(pendingPromotion)return;
  if(selectedSquare&&openingLegal.includes(square)){
   const next=new Chess(currentOpeningGame.fen()),piece=next.get(selectedSquare);
   if(piece?.type==='p'&&(square.endsWith('8')||square.endsWith('1'))){setPendingPromotion({from:selectedSquare,to:square,color:piece.color});return;}
   try{next.move({from:selectedSquare,to:square});setCustomFen(next.fen());setSelectedSquare(null);setTargets([]);setOpeningNotice('Serbest çalışma hamlesi uygulandı. Ana varyanta dönmek için Çizgiye dön seçeneğini kullan.');}catch{setOpeningNotice('Hamle yasal değil.');}
   return;
  }
  const piece=currentOpeningGame.get(square);
  if(piece&&piece.color===currentOpeningGame.turn()){
   setSelectedSquare(square);setTargets(selectedSquare===square?[]:currentOpeningGame.moves({square,verbose:true}).map(move=>move.to as Square));return;
  }
  setSelectedSquare(null);setTargets([]);
 };
 const dragOpeningMove=(from:Square,to:Square)=>{
  if(pendingPromotion)return;
  const piece=currentOpeningGame.get(from);
  if(!piece||piece.color!==currentOpeningGame.turn())return;
  if(!currentOpeningGame.moves({square:from,verbose:true}).some(move=>move.to===to))return;
  if(piece.type==='p'&&(to.endsWith('8')||to.endsWith('1'))){setPendingPromotion({from,to,color:piece.color});return;}
  const next=new Chess(currentOpeningGame.fen());
  try{next.move({from,to});setCustomFen(next.fen());setSelectedSquare(null);setTargets([]);setOpeningNotice('Sürükle-bırak hamlesi uygulandı. Ana varyanta dönmek için Çizgiye dön seçeneğini kullan.');}catch{setOpeningNotice('Hamle yasal değil.');}
 };
 const choosePromotion=(promotion:'q'|'r'|'b'|'n')=>{
  if(!pendingPromotion)return;
  const next=new Chess(currentOpeningGame.fen());
  try{next.move({...pendingPromotion,promotion});setCustomFen(next.fen());setOpeningNotice('Terfi hamlesi uygulandı.');}catch{setOpeningNotice('Terfi hamlesi yasal değil.');}
  setPendingPromotion(null);setSelectedSquare(null);setTargets([]);
 };
 const nextOpeningMove=()=>{
  if(customFen){setCustomFen(null);setLinePly(0);setOpeningNotice('Ana varyanta geri dönüldü.');return;}
  if(linePly>=opening.moves.length){setOpeningNotice('Ana çizginin sonuna ulaştın. Serbestçe devam edebilirsin.');return;}
  setLinePly(value=>value+1);setSelectedSquare(null);setTargets([]);setOpeningNotice('Ana varyantın sonraki hamlesi gösteriliyor.');
 };
 const previousOpeningMove=()=>{setCustomFen(null);setLinePly(value=>Math.max(0,value-1));setSelectedSquare(null);setTargets([]);setPendingPromotion(null);};
 const createCoachPlan=()=>{
  const chosen=tracks.find(track=>track.level===coachLevel)??tracks[1];
  const goalCategory=coachGoal==='Taktik'?'Taktik':coachGoal==='Açılış'?'Açılış':coachGoal==='Strateji'?'Strateji':'Oyun sonu';
  const lessons=chosen.lessons.filter(lesson=>lesson.category===goalCategory);
  const fallback=chosen.lessons.filter(lesson=>lesson.category!=='Kurallar');
  const selected=(lessons.length?lessons:fallback).slice(0,Math.max(2,Math.min(4,Math.round(coachMinutes/10))));
  setCoachPlan(selected);
  setCoachAnswer(coachMinutes+' dakikalık çalışma planın hazır. Önce '+(selected[0]?.title??'temel tekrar')+' ile başla; her bölümün sonunda kendi cümlenle ana fikri özetle.');
 };
 const askCoach=()=>{
  const topic=selectedLesson,q=coachQuestion.toLocaleLowerCase('tr-TR');
  if(q.includes('açılış'))setCoachAnswer('Açılışta üç kontrol noktası kullan: merkez, taş gelişimi ve şah güvenliği. Her hamlede bu üçünden hangisine katkı yaptığını sor.');
  else if(q.includes('taktik')||q.includes('hesap'))setCoachAnswer('Önce şah çekişleri, taş almaları ve doğrudan tehditleri ara. Sonra rakibinin en kuvvetli cevabını hesapla; yalnızca kendi fikrini doğrulayan devamı seçme.');
  else if(q.includes('oyun sonu')||q.includes('piyon'))setCoachAnswer('Şahını aktif kullan, geçer piyonun kare kuralını kontrol et ve kalelerin varsa onları pasif savunmaya hapsetme. Piyon son oyunlarında tempo çok önemlidir.');
  else if(q.includes('neden')||q.includes('nasıl'))setCoachAnswer(topic.title+' konusunda önce konumun temel özelliğini belirle. '+topic.task+' Ardından en az iki aday hamleyi karşılaştır; hangisinin rakibin planını daha iyi sınırladığını açıkla.');
  else setCoachAnswer('Bugünkü odak: '+topic.title+'. '+topic.content+' Çalışma görevin: '+topic.task+' Bir hamle seçmeden önce rakibinin tehdidini de kontrol et.');
 };
 return <main className="app-shell study-shell">
  <header className="study-topbar">
   <button className="study-back" onClick={onBack}>← Ana sayfa</button>
   <a className="brand" href="#study-home" onClick={event=>{event.preventDefault();switchTab('paths');}}><span className="brand-mark">♞</span><span>VEYRA<span className="brand-accent"> ACADEMY</span></span></a>
   <span className="study-version">57+ DERS · GELİŞİM PROGRAMI</span>
  </header>
  <section className="study-hero">
   <div><p className="eyebrow">KENDİ GELİŞİM YOLCULUĞUN</p><h1>Satranç <em>Akademisi</em></h1><p>Kurallardan ileri taktiklere, açılış repertuvarından oyun sonlarına kadar adım adım öğren.</p></div>
   <div className="study-progress-card"><strong>{doneCount}/{totalLessons}</strong><span>Tamamlanan ders</span><div className="study-progress"><i style={{width:(doneCount/Math.max(1,totalLessons)*100)+'%'}}/></div></div>
  </section>
  <nav className="study-tabs" aria-label="Akademi bölümleri">
   {([{id:'paths',label:'Öğrenme yolu',icon:'◈'},{id:'library',label:'Ders kütüphanesi',icon:'▤'},{id:'openings',label:'25 önemli açılış',icon:'♞'},{id:'gambits',label:'Gambitler & tuzaklar',icon:'♜'},{id:'masters',label:'Büyükusta oyunları',icon:'♛'},...(studySettings.coachEnabled?[{id:'coach' as Tab,label:'Eğitmen',icon:'✦'}]:[])] as {id:Tab;label:string;icon:string}[]).map(item=><button key={item.id} className={tab===item.id?'active':''} onClick={()=>switchTab(item.id)}><span>{item.icon}</span>{item.label}</button>)}
  </nav>
  {tab==='gambits'&&<section className="study-content"><AcademyLibrary/></section>}
  {tab==='masters'&&<section className="study-content"><MasterGamesCenter/></section>}
  {tab==='paths'&&<section className="study-content">
   <div className="study-section-heading"><div><p className="eyebrow">DÖRT KADEMELİ MÜFREDAT</p><h2>Öğrenme yolun</h2><p>Her seviye bir öncekini geliştirir. İstediğin derse doğrudan geçebilirsin.</p></div><span className="study-count">{doneCount} ders tamamlandı</span></div>
   <div className="study-layout">
    <aside className="study-track-list">{tracks.map(track=>{const done=track.lessons.filter(lesson=>completed.includes(lesson.id)).length;return <button key={track.id} className={trackId===track.id?'active':''} onClick={()=>{setTrackId(track.id);setLessonId(track.lessons[0].id);}}><small>{track.level}</small><b>{track.label}</b><span>{done}/{track.lessons.length} ders</span></button>;})}</aside>
    <div className="study-main-panel">
     <div className="study-track-intro"><span className="study-level-tag">{activeTrack.level}</span><h3>{activeTrack.label}</h3><p>{activeTrack.description}</p></div>
     <div className="study-lesson-grid">{activeTrack.lessons.map((lesson,index)=><button key={lesson.id} onClick={()=>setLessonId(lesson.id)} className={'study-lesson-card '+(lessonId===lesson.id?'selected':'')}><span className="study-lesson-number">{completed.includes(lesson.id)?'✓':String(index+1).padStart(2,'0')}</span><span className="study-lesson-copy"><b>{lesson.title}</b><small>{lesson.category} · {lesson.minutes} dk</small><em>{lesson.summary}</em></span><span className="study-lesson-arrow">→</span></button>)}</div>
     <article className="study-lesson-detail"><div className="study-detail-kicker">{selectedLesson.category} · {selectedLesson.minutes} dakika</div><h3>{selectedLesson.title}</h3><p>{selectedLesson.content}</p><div className="study-task-box"><b>ÇALIŞMA GÖREVİ</b><span>{selectedLesson.task}</span></div><div className="study-detail-actions"><button className="study-primary" onClick={completeLesson}>{completed.includes(selectedLesson.id)?'Tamamlandı · Geri al':'Dersi tamamladım'}</button>{studySettings.coachEnabled&&<button className="study-secondary" onClick={()=>{setCoachQuestion('Bu konuyu nasıl çalışmalıyım?');setCoachAnswer('Önce '+selectedLesson.title+' konusunun temel fikrini bul. '+selectedLesson.task);setTab('coach');}}>Eğitmene sor ✦</button>}</div></article>
    </div>
   </div>
  </section>}
  {tab==='library'&&<section className="study-content">
   <div className="study-section-heading"><div><p className="eyebrow">KONU VE TEMA KATALOĞU</p><h2>Ders kütüphanesi</h2><p>Taktik, strateji, saldırı, açılış, oyun sonu ve büyükusta oyunları.</p></div><span className="study-count">{allTopics.length} konu</span></div>
   <div className="study-filter-row"><input value={librarySearch} onChange={event=>setLibrarySearch(event.target.value)} placeholder="Konu ara…"/><select value={libraryCategory} onChange={event=>setLibraryCategory(event.target.value)}>{categories.map(category=><option key={category}>{category}</option>)}</select></div>
   <div className="study-library-grid">{filteredTopics.map(topic=><button key={topic.category+topic.title} className={'study-topic-card '+(selectedTopic?.title===topic.title?'selected':'')} onClick={()=>setSelectedTopic(topic)}><small>{topic.category}</small><b>{topic.title}</b><span>{topic.detail}</span></button>)}</div>
   {selectedTopic&&<article className="study-topic-detail"><div><small>{selectedTopic.category}</small><h3>{selectedTopic.title}</h3><p>{selectedTopic.detail}</p><p>Çalışma yöntemi: Önce bu temanın oluştuğu kareleri bul, sonra rakibin en güçlü savunmasını hesapla. Son olarak fikri kendi cümlenle açıklamayı dene.</p></div><button className="study-secondary" onClick={()=>{setCoachQuestion(selectedTopic.title+' konusunu nasıl hesaplarım?');setCoachAnswer(selectedTopic.title+': '+selectedTopic.detail+' Tahtada önce aday hamleleri belirle, sonra rakibin en güçlü cevabını bul.');setTab('coach');}}>Eğitmenle çalış</button></article>}
  </section>}
  {tab==='openings'&&<section className="study-content">
   <div className="study-section-heading"><div><p className="eyebrow">AÇILIŞ REPERTUVARI</p><h2>25 önemli açılış</h2><p>Ezberden önce planı, piyon yapısını ve tipik taş karelerini öğren.</p></div><span className="study-count">{DATA.openings.length} ana çizgi</span></div>
   <div className="study-opening-layout">
    <aside className="study-opening-list">
     <input value={openingSearch} onChange={event=>setOpeningSearch(event.target.value)} placeholder="Açılış veya ECO ara…"/>
     <div className="study-opening-filters">{['Tümü','Beyaz','Siyah'].map(filter=><button key={filter} className={openingFilter===filter?'active':''} onClick={()=>setOpeningFilter(filter)}>{filter}</button>)}<button className={favoritesOnly?'active':''} onClick={()=>setFavoritesOnly(value=>!value)}>☆ Favoriler ({favoriteOpenings.length})</button></div>
     <div className="study-opening-options">{filteredOpenings.map(item=><button key={item.id} className={item.id===opening.id?'active':''} onClick={()=>setOpeningId(item.id)}><span><b>{item.name}</b><small>{item.eco} · {item.side} · {item.level}</small></span><i>→</i></button>)}</div>
    </aside>
    <div className="study-opening-main">
     <div className="study-opening-heading"><div><span>{opening.eco}</span><h3>{opening.name}</h3><p>{opening.side} repertuvarı · {opening.level}</p></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}><button className="study-secondary" onClick={()=>toggleOpeningFavorite(opening.id)}>{favoriteOpenings.includes(opening.id)?'★ Repertuvarımda':'☆ Repertuvara ekle'}</button><button className="study-secondary" onClick={()=>{setCustomFen(null);setLinePly(0);setSelectedSquare(null);setTargets([]);}}>Çizgiye dön</button></div></div>
     <div className="study-opening-board-wrap">
      <Board game={currentOpeningGame} onSquare={clickOpeningSquare} onMove={dragOpeningMove} selected={selectedSquare} targets={targets}/>
      <div className="study-opening-board-controls"><div className="study-opening-eval"><small>HAMLE</small><b>{currentOpeningGame.history().length?currentOpeningGame.history().length+' yarım hamle':'Başlangıç'}</b></div><div className="study-opening-steps"><button onClick={previousOpeningMove} disabled={linePly===0&&!customFen}>← Önceki</button><button onClick={nextOpeningMove}>{customFen?'Çizgiye dön':'Sonraki →'}</button><button onClick={()=>{setLinePly(0);setCustomFen(null);}}>Baştan</button></div></div>
      <div className="study-opening-moves">{opening.moves.map((move,index)=><button key={index} className={index<linePly&&!customFen?'played':index===linePly&&!customFen?'next':''} onClick={()=>{setCustomFen(null);setLinePly(index+1);}}>{Math.floor(index/2)+1}{index%2===0?'.':'…'} {move}</button>)}</div>
      {pendingPromotion&&<div className="study-promotion"><b>Terfi taşını seç</b>{(['q','r','b','n'] as const).map(type=><button key={type} onClick={()=>choosePromotion(type)}>{GLYPHS[(pendingPromotion.color==='w'?'w':'b')+type]}</button>)}</div>}
      <p className="study-board-note">{openingNotice}</p>
     </div>
     <div className="study-opening-ideas"><article><small>ANA FİKİR</small><p>{opening.idea}</p></article><article><small>BEYAZIN PLANI</small><p>{opening.plan}</p></article><article><small>SİYAHIN PLANI</small><p>{opening.blackPlan}</p></article><article><small>SIK YAPILAN HATA</small><p>{opening.mistake}</p></article></div>
     <article className="study-task-box" style={{marginTop:14}}><b>KİŞİSEL AÇILIŞ NOTUM</b><textarea rows={3} value={openingNote} onChange={event=>setOpeningNote(event.target.value)} maxLength={1200} placeholder="Bu açılışta hatırlamak istediğin planları, varyantları ve rakip hatalarını yaz…"/><button className="study-secondary" onClick={saveOpeningNote}>Notu kaydet</button><small>{openingNotes[opening.id]?'Bu açılış için kayıtlı notun var.':'Notların bu cihazda saklanır.'}</small></article>
     {studySettings.coachEnabled&&<div className="study-coach-inline"><span>✦</span><div><b>Eğitmen notu</b><p>{opening.level==='Başlangıç'?'Bu açılışta hamle ezberi yerine merkez, gelişim ve şah güvenliği üçlüsünü kontrol et.':'Her hamle öncesi rakibin merkez kırışını, taş aktivitesini ve zayıf karelerini değerlendir.'}</p></div><button onClick={()=>{setCoachQuestion(opening.name+' için planım ne olmalı?');setCoachAnswer(opening.name+': '+opening.idea+' Beyaz planı: '+opening.plan+' Siyah planı: '+opening.blackPlan);setTab('coach');}}>Sor</button></div>}
    </div>
   </div>
  </section>}
  {tab==='coach'&&studySettings.coachEnabled&&<section className="study-content">
   <div className="study-section-heading"><div><p className="eyebrow">KİŞİSEL ÇALIŞMA REHBERİ</p><h2>Satranç eğitmenin</h2><p>Seviyene ve hedeflerine göre yerel çalışma planı ve konu açıklamaları.</p></div><span className="study-count">Çevrimdışı çalışır</span></div>
   <div className="study-coach-layout">
    <div className="study-coach-card"><div className="study-coach-avatar">♞</div><div><span className="study-level-tag">CHECKMATE COACH</span><h3>Bugün ne geliştirmek istiyorsun?</h3><p>Bu eğitmen, uygulamanın kendi ders ve açılış içeriğinden rehberlik üretir. Harici bir yapay zekâ servisine oyun verisi göndermez.</p></div>
     <label>Seviyen<select value={coachLevel} onChange={event=>setCoachLevel(event.target.value)}>{tracks.map(track=><option key={track.id} value={track.level}>{track.level}</option>)}</select></label>
     <label>Çalışma hedefin<select value={coachGoal} onChange={event=>setCoachGoal(event.target.value)}>{['Taktik','Açılış','Strateji','Oyun sonu'].map(goal=><option key={goal}>{goal}</option>)}</select></label>
     <label>Bugün ayıracağın süre <select value={coachMinutes} onChange={event=>setCoachMinutes(Number(event.target.value))}><option value={10}>10 dakika</option><option value={20}>20 dakika</option><option value={30}>30 dakika</option><option value={40}>40 dakika</option></select></label>
     <button className="study-primary" onClick={createCoachPlan}>Çalışma planı oluştur</button>
    </div>
    <div className="study-coach-response"><div className="study-coach-response-head"><span>✦</span><div><b>Öğretmeninin önerisi</b><small>Seviyene göre hazırlanmış yerel rehber</small></div></div><p>{coachAnswer}</p>
     {coachPlan.length>0&&<div className="study-plan-list"><b>BUGÜNÜN PLANI</b>{coachPlan.map((lesson,index)=><button key={lesson.id} onClick={()=>goToLesson(lesson,tracks.find(track=>track.lessons.some(item=>item.id===lesson.id))?.id??'new')}><span>{index+1}. {lesson.title}</span><small>{lesson.minutes} dk · {lesson.category}</small></button>)}</div>}
     <div className="study-coach-ask"><label htmlFor="coach-question">Eğitmene bir soru sor</label><textarea id="coach-question" value={coachQuestion} onChange={event=>setCoachQuestion(event.target.value)} placeholder="Örnek: Açılışta hangi üç şeyi kontrol etmeliyim?"/><button className="study-secondary" onClick={askCoach} disabled={!coachQuestion.trim()}>Yanıtla</button></div>
     <div className="study-coach-disclaimer">Not: Bu sürümdeki eğitmen, uygulama içinde hazırlanmış kurallı içerik ve çalışma önerileri sunar; canlı bir insan eğitmen veya genel amaçlı yapay zekâ değildir.</div>
    </div>
   </div>
  </section>}
  <footer className="study-footer"><span>VEYRA ACADEMY · 1.0</span><span>Özgün Türkçe eğitim içeriği · Yerel ilerleme kaydı</span></footer>
 </main>;
}
