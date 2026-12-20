import { useEffect, useMemo, useState } from 'react';
import { getWeeklyTrainingStats, readTrainingProgress } from './personalTrainingProgress';

const DAY_LABELS=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
const LEVELS=[{name:'Acemi',min:0,icon:'♟'},{name:'Taktikçi',min:100,icon:'⚔'},{name:'Stratejist',min:300,icon:'♞'},{name:'Usta adayı',min:700,icon:'♜'},{name:'Veyra ustası',min:1400,icon:'♛'}];
export default function WeeklyTrainingChallenge(){
 const [progress,setProgress]=useState(()=>readTrainingProgress());
 useEffect(()=>{const refresh=()=>setProgress(readTrainingProgress());window.addEventListener('veyra:training-progress',refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener('veyra:training-progress',refresh);window.removeEventListener('storage',refresh);};},[]);
 const stats=useMemo(()=>getWeeklyTrainingStats(progress),[progress]);
 const level=[...LEVELS].reverse().find(item=>stats.lifetimeXp>=item.min)??LEVELS[0];
 const next=LEVELS.find(item=>item.min>stats.lifetimeXp);
 const percent=Math.min(100,Math.round(stats.completedDays/5*100));
 const xpPercent=Math.min(100,Math.round(stats.xp/150*100));
 return <section className="weekly-challenge">
  <div className="weekly-challenge-top"><div><span className="weekly-kicker">VEYRA ACADEMY · HAFTALIK ETAP</span><h2>Bu haftanın hedefi</h2><p>İstikrarlı çalış, taktiklerini keskinleştir ve XP biriktir.</p></div><div className="weekly-rank"><span>{level.icon}</span><small>{level.name}</small><b>{stats.lifetimeXp} XP</b></div></div>
  <div className="weekly-days" aria-label="Haftalık görev takvimi">{stats.keys.map((key,index)=>{const day=progress.days[key];const done=!!day?.completed;const today=key===stats.todayKey;return <div key={key} className={'weekly-day'+(done?' done':'')+(today?' today':'')}><span>{DAY_LABELS[index]}</span><b>{done?'✓':day?day.solved.length+'/ '+day.goal:'—'}</b></div>;})}</div>
  <div className="weekly-goals"><div><div className="weekly-progress-label"><b>Günlük görevler</b><span>{stats.completedDays}/5 gün</span></div><div className="weekly-progress"><i style={{width:percent+'%'}}/></div></div><div><div className="weekly-progress-label"><b>Haftalık XP</b><span>{stats.xp}/150 XP</span></div><div className="weekly-progress gold"><i style={{width:xpPercent+'%'}}/></div></div></div>
  <div className="weekly-footer"><div><b>{stats.completedDays>=5?'Haftalık hedef tamamlandı!':'5 farklı günde görev tamamla'}</b><small>Her çözülen kişisel bulmaca 10 XP, tamamlanan günlük set +20 XP.</small></div><div className="weekly-next">{next?<>Sonraki seviye <b>{next.min-stats.lifetimeXp} XP</b></>:<><b>En üst seviye</b><span>Veyra ustası</span></>}</div></div>
  <p className="weekly-disclaimer">XP ve seviye yalnızca bu tarayıcıda saklanır. Haftalık ilerleme pazartesi günü yenilenir; toplam seviye geçmiş XP'ni korur.</p>
 </section>;
}
