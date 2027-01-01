import test from 'node:test';
import assert from 'node:assert/strict';
import { verificationDepthForLoss } from '../src/moveFeedback.mjs';

test('significant move losses receive a deeper verification search', () => {
  assert.equal(verificationDepthForLoss(79, 12), null);
  assert.equal(verificationDepthForLoss(80, 12), 15);
  assert.equal(verificationDepthForLoss(450, 8), 11);
});
test('verification depth is bounded and invalid inputs are ignored', () => {
  assert.equal(verificationDepthForLoss(300, 18), 20);
  assert.equal(verificationDepthForLoss(300, 20), null);
  assert.equal(verificationDepthForLoss(Number.NaN, 12), null);
  assert.equal(verificationDepthForLoss(300, Number.NaN), null);
});


test('Game Review uses the shared Stockfish Dev-to-Lite worker instead of bypassing engine fallback', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes("new Worker(new URL('./stockfish-engine.worker.ts',import.meta.url),{type:'module'})"));
  assert.ok(source.includes("worker.postMessage('veyra-engine auto');worker.postMessage('uci')"));
  assert.ok(!source.includes("new Worker(ENGINE_URL)"));
  assert.ok(source.includes('Stockfish Dev (geliştirme derlemesi), gerekirse Stockfish 19 Lite'));
});


test('Game Review supports three or five same-depth Stockfish candidate lines', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  const helper = readFileSync(new URL('../src/moveFeedback.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes("worker.postMessage('setoption name MultiPV value '+multiPv)"));
  assert.ok(source.includes('const [multiPv,setMultiPv]=useState(engineResources.defaultMultiPv)'));
  assert.ok(source.includes('getBrowserEngineResourceProfile'));
  assert.ok(source.includes('<option value={5}>5 · Kapsamlı</option>'));
  assert.ok(source.includes('candidateInfo.set(info.rank'));
  assert.ok(source.includes('candidateRecords:MoveCandidate[]'));
  assert.ok(source.includes('Motor varyantları · MultiPV {multiPv}'));
  assert.ok(source.includes('En iyi adaya farkı:'));
  assert.ok(source.includes('game-review-multipv-v6'));
  assert.ok(source.includes('{multiPv} aday aynı konumda aynı arama derinliğinde karşılaştırılır'));
  assert.ok(helper.includes('export function parseUciInfoLine(line)'));
});


test('Game Review critical-moment navigator surfaces the largest verified centipawn losses', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('verifiedReport.filter(entry=>entry.loss>=80)'));
  assert.ok(source.includes('.sort((a,b)=>b.loss-a.loss).slice(0,8)'));
  assert.ok(source.includes('KRİTİK ANLAR · EN BÜYÜK MOTOR KAYIPLARI'));
  assert.ok(source.includes('entry.loss} cp kayıp'));
  assert.ok(source.includes('setActivePly(entry.ply)'));
});


test('Game Review resume state cannot mix candidate counts from different MultiPV runs', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('reportMultiPvRef=useRef(3)'));
  assert.ok(source.includes('reportMultiPvRef.current===multiPv'));
  assert.ok(source.includes('reportMultiPvRef.current=multiPv'));
});


test('changing Game Review MultiPV clears stale candidate reports before reanalysis', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('setMultiPv(next);setReport([]);setProgress(0);setActivePly(null)'));
  assert.ok(source.includes('Tutarlı bir rapor için yeniden analiz başlat.'));
});

test('Game Review provides guided autoplay with pause, restart and selectable playback speed', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('const [isPlaying,setIsPlaying]=useState(false)'));
  assert.ok(source.includes('const [playbackDelay,setPlaybackDelay]=useState(1200)'));
  assert.ok(source.includes('if(!isPlaying||!report.length)return'));
  assert.ok(source.includes('return()=>window.clearTimeout(timer)'));
  assert.ok(source.includes("isPlaying?'Ⅱ Duraklat':'▶ Otomatik oynat'"));
  assert.ok(source.includes('if(isPlaying){setIsPlaying(false);return;}'));
  assert.ok(source.includes('const beginRetry=()=>{if(!selectedEntry)return;setIsPlaying(false);setRetryGame'));
  assert.ok(source.includes("setIsPlaying(false);setActivePly(1);"));
  assert.ok(source.includes('<option value={600}>Hızlı</option>'));
  assert.ok(source.includes('<option value={1200}>Normal</option>'));
  assert.ok(source.includes('<option value={2000}>Yavaş</option>'));
});

test('Game Review retry supports all four promotion choices for both tap and drag input', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes("const [retryPromotion,setRetryPromotion]=useState<{from:Square;to:Square}|null>(null)"));
  assert.ok(source.includes("setRetryPromotion({from:retryFrom,to:square})"));
  assert.ok(source.includes("setRetryPromotion({from,to})"));
  assert.ok(source.includes("commitRetryMove(retryPromotion.from,retryPromotion.to,choice.key)"));
  for (const choice of ["key:'q'","key:'r'","key:'b'","key:'n'"]) assert.ok(source.includes(choice));
});


test('Game Review retains mate distance for move and candidate scores', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('evalMateIn?:number|null'));
  assert.ok(source.includes('evalWhiteMateIn?:number|null'));
  assert.ok(source.includes('mateIn:candidate.mateIn'));
  assert.ok(source.includes('evalMateIn:lastMateIn===null?null:-lastMateIn'));
  assert.ok(source.includes('scoreText(selectedEntry.evalCp,selectedEntry.evalMateIn)'));
  assert.ok(source.includes('scoreText(candidate.scoreCp,candidate.mateIn)'));
  assert.ok(source.includes('Mat varyantı'));
  assert.ok(!source.includes('Stockfish 20 Dev'));
});


test('Game Review cache and partial resume are bound to the actual engine identity', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  const ready = source.indexOf("if(line==='readyok')");
  const cacheRead = source.indexOf('readEngineAnalysisCache<MoveRecord[]>');
  assert.ok(source.includes("reportEngineRef=useRef('')"));
  assert.ok(source.includes("status.includes('Stockfish Dev')?'sf-dev-20261121-1c6f497a'"));
  assert.ok(source.includes("status.includes('Lite')?'sf19-lite-19.0.2'"));
  assert.ok(ready >= 0 && cacheRead > ready);
  assert.ok(source.includes('reportEngineRef.current!==engineIdentity'));
  assert.ok(source.includes('entries.splice(0,entries.length);index=0'));
  assert.ok(source.includes('writeEngineAnalysisCache(cacheKeyFor(engineIdentity),entries)'));
  assert.ok(source.includes('game-review-multipv-v6|'));
});


test('Game Review records and displays before-versus-after evaluations from the mover perspective', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('evalBeforeCp?:number'));
  assert.ok(source.includes('evalBeforeMateIn?:number|null'));
  assert.ok(source.includes('beforeMateIn=lastMateIn'));
  assert.ok(source.includes('evalBeforeCp:beforeCp,evalBeforeMateIn:beforeMateIn'));
  assert.ok(source.includes('Hamle öncesi en iyi oyun değerlendirmesi (oynayan taraf)'));
  assert.ok(source.includes('Oynanan hamle sonrası değerlendirme (aynı tarafın bakış açısından)'));
  assert.ok(source.includes('İki konum arasındaki motor farkı'));
});

test('Game Review rejects MultiPV ranks outside the selected candidate count', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('if(!info||info.rank>multiPv)return'));
});

test('Game Review board derives the reviewed pre-move FEN from the canonical session', async () => {
  const { readFileSync } = await import('node:fs');
  const source = readFileSync(new URL('../src/GameReview.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('analysisSession.moves[selectedEntry.ply-1]??null'));
  assert.ok(source.includes('buildAnalysisSession(parsed,{selectedPly:activePly??1,report})'));
});
