import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const settings=readFileSync(new URL('../src/settingsStore.ts',import.meta.url),'utf8');

test('bot and coach matches expose both optional arrow assists',()=>{
  assert.match(app,/showEngineArrows/);
  assert.match(app,/showThreatArrows/);
  assert.match(app,/Motorun en iyi hamle tavsiye oku/);
  assert.match(app,/Rakibin tehdit okları/);
  assert.match(app,/collectThreatArrows/);
  assert.match(app,/engineSuggestionArrow/);
});
test('enabling either arrow assist removes all three crown rewards for that match',()=>{
  assert.match(app,/selectedBotCrowns=assistedGame\|\|userSettings\.showEngineArrows\|\|userSettings\.showThreatArrows\?0/);
  assert.match(app,/assisted:vsComputer&&\(assistedGame\|\|userSettings\.showEngineArrows\|\|userSettings\.showThreatArrows\)/);
  assert.match(app,/!item\.assisted/);
});
test('the redundant position analysis button is hidden in bot and coach matches',()=>{
  assert.match(app,/\{!vsComputer&&<div className="control-row"><button className="analysis-trigger" onClick=\{analyzePosition\}/);
});
test('arrow assistance is opt-in by default so unassisted matches can earn crowns',()=>{
  assert.match(settings,/showEvaluationBar:true,showEngineArrows:false,showThreatArrows:false/);
});
