export type AppSettings={
 fontScale:number;
 fontFamily:'inter'|'system';
 compactMode:boolean;
 reducedMotion:boolean;
 highContrast:boolean;
 focusIndicators:boolean;
 boardTheme:'forest'|'classic'|'blue'|'walnut'|'marble'|'royal'|'dusk'|'tournament'|'carbon'|'ice'|'rose';
 backgroundTheme:'forest'|'midnight'|'graphite'|'ocean'|'warm'|'aurora'|'violet'|'ember'|'sandstone';
 pieceStyle:'classic'|'minimal'|'neo'|'merida'|'pixel'|'alpha';
 showCoordinates:boolean;
 showLegalMoves:boolean;
 showLastMove:boolean;
 movement:'click'|'drag'|'both';
 premoves:boolean;
 autoQueen:'never'|'when-premove'|'always';
 soundTheme:'default'|'wood'|'classic'|'soft';
 moveSounds:boolean;
 captureSounds:boolean;
 soundVolume:number;
 animations:boolean;
 resultAnimations:boolean;
 confirmNewGame:boolean;
 confirmModeChanges:boolean;
 defaultClock:number;
 defaultColor:'w'|'b';
 analysisDepth:number;
 analysisSeconds:number;
 multiPv:number;
 showEvaluationBar:boolean;
 showEngineArrows:boolean;
 showThreatArrows:boolean;
 coachEnabled:boolean;
 coachHints:boolean;
 coachFeedback:boolean;
 autoSaveStudy:boolean;
}
export const SETTINGS_KEY='checkmate-arena-user-settings-v1';
export const DEFAULT_SETTINGS:AppSettings={
 fontScale:1,fontFamily:'inter',compactMode:false,reducedMotion:false,highContrast:false,focusIndicators:true,
 boardTheme:'forest',backgroundTheme:'forest',pieceStyle:'classic',showCoordinates:true,showLegalMoves:true,showLastMove:true,
 movement:'both',premoves:true,autoQueen:'when-premove',soundTheme:'default',moveSounds:true,captureSounds:true,soundVolume:70,animations:true,resultAnimations:true,confirmNewGame:true,confirmModeChanges:true,
 defaultClock:0,defaultColor:'w',analysisDepth:16,analysisSeconds:8,multiPv:3,
 showEvaluationBar:true,showEngineArrows:false,showThreatArrows:false,coachEnabled:true,coachHints:true,coachFeedback:true,autoSaveStudy:true
};
export function normalizeSettings(value:unknown):AppSettings{
 const saved=(value&&typeof value==='object'?value:{}) as Partial<AppSettings>;
 return {...DEFAULT_SETTINGS,...saved,
  fontScale:Math.min(1.3,Math.max(.85,Number(saved.fontScale)||1)),
  soundVolume:Math.min(100,Math.max(0,Number.isFinite(Number(saved.soundVolume))?Number(saved.soundVolume):70)),
  boardTheme:['forest','classic','blue','walnut','marble','royal','dusk','tournament','carbon','ice','rose'].includes(String(saved.boardTheme))?saved.boardTheme as AppSettings['boardTheme']:'forest',
  backgroundTheme:['forest','midnight','graphite','ocean','warm','aurora','violet','ember','sandstone'].includes(String(saved.backgroundTheme))?saved.backgroundTheme as AppSettings['backgroundTheme']:'forest',
  fontFamily:saved.fontFamily==='system'?'system':'inter',
  pieceStyle:['classic','minimal','neo','merida','pixel','alpha'].includes(String(saved.pieceStyle))?saved.pieceStyle as AppSettings['pieceStyle']:'classic',
  movement:['click','drag','both'].includes(String(saved.movement))?saved.movement as AppSettings['movement']:'both',
  premoves:saved.premoves!==false,
  autoQueen:['never','when-premove','always'].includes(String(saved.autoQueen))?saved.autoQueen as AppSettings['autoQueen']:'when-premove',
  soundTheme:['default','wood','classic','soft'].includes(String(saved.soundTheme))?saved.soundTheme as AppSettings['soundTheme']:'default',
  defaultClock:[0,1,2,3,4,5].includes(Number(saved.defaultClock))?Number(saved.defaultClock):0,
  defaultColor:saved.defaultColor==='b'?'b':'w',
  analysisDepth:[8,10,12,14,16,18,20,22,24].includes(Number(saved.analysisDepth))?Number(saved.analysisDepth):16,
  analysisSeconds:[2,4,8,12,20,30].includes(Number(saved.analysisSeconds))?Number(saved.analysisSeconds):8,
  multiPv:[1,2,3,4,5].includes(Number(saved.multiPv))?Number(saved.multiPv):3,
  highContrast:Boolean(saved.highContrast),focusIndicators:saved.focusIndicators!==false,
  compactMode:Boolean(saved.compactMode),reducedMotion:Boolean(saved.reducedMotion),
  showCoordinates:saved.showCoordinates!==false,showLegalMoves:saved.showLegalMoves!==false,showLastMove:saved.showLastMove!==false,
  moveSounds:saved.moveSounds!==false,captureSounds:saved.captureSounds!==false,animations:saved.animations!==false,resultAnimations:saved.resultAnimations!==false,
  confirmNewGame:saved.confirmNewGame!==false,confirmModeChanges:saved.confirmModeChanges!==false,
  showEvaluationBar:saved.showEvaluationBar!==false,showEngineArrows:saved.showEngineArrows===true,showThreatArrows:saved.showThreatArrows===true,
  coachEnabled:saved.coachEnabled!==false,coachHints:saved.coachHints!==false,coachFeedback:saved.coachFeedback!==false,autoSaveStudy:saved.autoSaveStudy!==false
 };
}
export function loadSettings():AppSettings{
 try{return normalizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}'));}
 catch{return DEFAULT_SETTINGS;}
}
export function applySettings(settings:AppSettings){
 const root=document.documentElement;
 root.style.setProperty('--app-font-scale',String(settings.fontScale));
 root.style.setProperty('--app-sound-volume',String(settings.soundVolume/100));
 root.dataset.fontFamily=settings.fontFamily;
 root.dataset.compact=settings.compactMode?'true':'false';
 root.dataset.reducedMotion=settings.reducedMotion||!settings.animations?'true':'false';
 root.dataset.coordinates=settings.showCoordinates?'true':'false';
 root.dataset.legalMoves=settings.showLegalMoves?'true':'false';
 root.dataset.lastMove=settings.showLastMove?'true':'false';
 root.dataset.pieceStyle=settings.pieceStyle;
 root.dataset.boardTheme=settings.boardTheme;
 root.dataset.backgroundTheme=settings.backgroundTheme;
 root.dataset.moveInput=settings.movement;
 root.dataset.premoves=settings.premoves?'true':'false';
 root.dataset.autoQueen=settings.autoQueen;
 root.dataset.soundTheme=settings.soundTheme;
 root.dataset.highContrast=settings.highContrast?'true':'false';
 root.dataset.resultAnimations=settings.resultAnimations?'true':'false';
 root.dataset.focusIndicators=settings.focusIndicators?'true':'false';
}
export function saveSettings(settings:AppSettings){
 const normalized=normalizeSettings(settings);
 try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(normalized));}catch{/* Keep preferences in memory if storage is unavailable. */}
 applySettings(normalized);
 window.dispatchEvent(new CustomEvent('checkmate-settings-change',{detail:normalized}));
}
