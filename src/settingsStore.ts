export type AppSettings={
 fontScale:number;
 fontFamily:'inter'|'system';
 compactMode:boolean;
 reducedMotion:boolean;
 boardTheme:'forest'|'classic'|'blue';
 pieceStyle:'classic'|'minimal';
 showCoordinates:boolean;
 showLegalMoves:boolean;
 showLastMove:boolean;
 movement:'click'|'drag'|'both';
 moveSounds:boolean;
 captureSounds:boolean;
 animations:boolean;
 confirmNewGame:boolean;
 confirmModeChanges:boolean;
 defaultClock:number;
 defaultColor:'w'|'b';
 analysisDepth:number;
 analysisSeconds:number;
 multiPv:number;
 showEvaluationBar:boolean;
 showEngineArrows:boolean;
 coachEnabled:boolean;
 coachHints:boolean;
 coachFeedback:boolean;
 autoSaveStudy:boolean;
}
export const SETTINGS_KEY='checkmate-arena-user-settings-v1';
export const DEFAULT_SETTINGS:AppSettings={
 fontScale:1,fontFamily:'inter',compactMode:false,reducedMotion:false,
 boardTheme:'forest',pieceStyle:'classic',showCoordinates:true,showLegalMoves:true,showLastMove:true,
 movement:'both',moveSounds:true,captureSounds:true,animations:true,confirmNewGame:true,confirmModeChanges:true,
 defaultClock:0,defaultColor:'w',analysisDepth:16,analysisSeconds:8,multiPv:3,
 showEvaluationBar:true,showEngineArrows:true,coachEnabled:true,coachHints:true,coachFeedback:true,autoSaveStudy:true
};
export function loadSettings():AppSettings{
 try{
  const raw=localStorage.getItem(SETTINGS_KEY);
  if(!raw)return DEFAULT_SETTINGS;
  const saved=JSON.parse(raw) as Partial<AppSettings>;
  return {...DEFAULT_SETTINGS,...saved,
   fontScale:Math.min(1.2,Math.max(.9,Number(saved.fontScale)||1)),
   boardTheme:['forest','classic','blue'].includes(String(saved.boardTheme))?saved.boardTheme as AppSettings['boardTheme']:'forest',
   fontFamily:saved.fontFamily==='system'?'system':'inter',
   pieceStyle:saved.pieceStyle==='minimal'?'minimal':'classic',
   movement:['click','drag','both'].includes(String(saved.movement))?saved.movement as AppSettings['movement']:'both',
   defaultClock:[0,1,2,3,4,5].includes(Number(saved.defaultClock))?Number(saved.defaultClock):0,
   defaultColor:saved.defaultColor==='b'?'b':'w',
   analysisDepth:[8,10,12,14,16,18,20].includes(Number(saved.analysisDepth))?Number(saved.analysisDepth):16,
   analysisSeconds:[2,4,8,12,20].includes(Number(saved.analysisSeconds))?Number(saved.analysisSeconds):8,
   multiPv:[1,2,3,4,5].includes(Number(saved.multiPv))?Number(saved.multiPv):3
  };
 }catch{return DEFAULT_SETTINGS;}
}
export function applySettings(settings:AppSettings){
 const root=document.documentElement;
 root.style.setProperty('--app-font-scale',String(settings.fontScale));
 root.dataset.fontFamily=settings.fontFamily;
 root.dataset.compact=settings.compactMode?'true':'false';
 root.dataset.reducedMotion=settings.reducedMotion||!settings.animations?'true':'false';
 root.dataset.coordinates=settings.showCoordinates?'true':'false';
 root.dataset.legalMoves=settings.showLegalMoves?'true':'false';
 root.dataset.lastMove=settings.showLastMove?'true':'false';
 root.dataset.pieceStyle=settings.pieceStyle;
 root.dataset.moveInput=settings.movement;
}
export function saveSettings(settings:AppSettings){
 try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));}catch{/* Keep preferences in memory if storage is unavailable. */}
 applySettings(settings);
 window.dispatchEvent(new CustomEvent('checkmate-settings-change',{detail:settings}));
}
