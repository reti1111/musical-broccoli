export type TrainingDayProgress={solved:string[];goal:number;completed:boolean};
export type TrainingProgress={days:Record<string,TrainingDayProgress>};
const STORAGE_KEY='veyra:personal-training-progress:v1';
export function localDayKey(date=new Date()){
 const year=date.getFullYear(),month=String(date.getMonth()+1).padStart(2,'0'),day=String(date.getDate()).padStart(2,'0');
 return year+'-'+month+'-'+day;
}
export function readTrainingProgress():TrainingProgress{
 if(typeof window==='undefined')return {days:{}};
 try{
  const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');
  if(!value||typeof value!=='object'||!value.days||typeof value.days!=='object')return {days:{}};
  const days:TrainingProgress['days']={};
  for(const [key,item] of Object.entries(value.days)){
   const row=item as Partial<TrainingDayProgress>;
   if(/^\d{4}-\d{2}-\d{2}$/.test(key)&&Array.isArray(row.solved)&&typeof row.goal==='number'){
    const solved=[...new Set(row.solved.filter((id):id is string=>typeof id==='string'))];
    days[key]={solved,goal:Math.max(1,Math.min(3,Math.floor(row.goal))),completed:solved.length>=Math.max(1,Math.min(3,Math.floor(row.goal)))};
   }
  }
  return {days};
 }catch{return {days:{}};}
}
export function recordDailySolve(day:string,puzzleKey:string,goal:number):TrainingProgress{
 const progress=readTrainingProgress();
 const current=progress.days[day]??{solved:[],goal:Math.max(1,Math.min(3,Math.floor(goal))),completed:false};
 const solved=[...new Set([...current.solved,puzzleKey])];
 const safeGoal=Math.max(1,Math.min(3,Math.floor(goal)));
 progress.days[day]={solved,goal:safeGoal,completed:solved.length>=safeGoal};
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(progress));}catch{/* Keep training usable when storage is unavailable. */}
 if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('veyra:training-progress'));
 return progress;
}
export function getTrainingStats(progress:TrainingProgress,today=localDayKey()){
 const days=progress.days;
 const totalSolved=Object.values(days).reduce((sum,day)=>sum+day.solved.length,0);
 const completedDays=Object.keys(days).filter(day=>days[day].completed).sort();
 let cursor=today;
 if(!days[cursor]?.completed){const yesterday=new Date(cursor+'T12:00:00');yesterday.setDate(yesterday.getDate()-1);cursor=localDayKey(yesterday);}
 let streak=0;
 while(days[cursor]?.completed){
  streak++;
  const previous=new Date(cursor+'T12:00:00');previous.setDate(previous.getDate()-1);cursor=localDayKey(previous);
 }
 return {totalSolved,completedDays:completedDays.length,streak,today:days[today]??{solved:[],goal:0,completed:false}};
}

export function getWeeklyTrainingStats(progress:TrainingProgress,date=new Date()){
 const monday=new Date(date.getFullYear(),date.getMonth(),date.getDate());
 const weekday=(monday.getDay()+6)%7;
 monday.setDate(monday.getDate()-weekday);
 const keys=Array.from({length:7},(_,index)=>{const day=new Date(monday);day.setDate(monday.getDate()+index);return localDayKey(day);});
 const completedDays=keys.filter(key=>progress.days[key]?.completed).length;
 const solved=keys.reduce((sum,key)=>sum+(progress.days[key]?.solved.length??0),0);
 const xp=keys.reduce((sum,key)=>{const day=progress.days[key];return sum+(day?day.solved.length*10+(day.completed?20:0):0);},0);
 const lifetimeXp=Object.values(progress.days).reduce((sum,day)=>sum+day.solved.length*10+(day.completed?20:0),0);
 return {keys,completedDays,solved,xp,lifetimeXp,dayIndex:weekday,todayKey:localDayKey(date)};
}
