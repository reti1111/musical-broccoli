import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeOpeningRepertoire } from '../src/repertoireInsights.mjs';

const openings=[
 {id:'italian',name:'İtalyan Açılışı',eco:'C50',moves:['e4','e5','Nf3','Nc6','Bc4','Bc5']},
 {id:'ruy',name:'İspanyol Açılışı',eco:'C60',moves:['e4','e5','Nf3','Nc6','Bb5','a6']}
];

test('personal repertoire groups archived games by longest opening prefix',()=>{
 const result=analyzeOpeningRepertoire([
  {pgn:'1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 *'},
  {pgn:'1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 *'},
  {pgn:'1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *'}
 ],openings);
 assert.equal(result.analyzed,3);
 assert.equal(result.matchedGames,3);
 assert.equal(result.repertoire[0].id,'italian');
 assert.equal(result.repertoire[0].games,2);
 assert.equal(result.repertoire[0].completeLines,1);
 assert.equal(result.repertoire[0].deviations,1);
 assert.equal(result.repertoire[0].expectedNextMove,'Bc5');
 assert.equal(result.repertoire[0].playedNextMove,'Nf6');
});

test('unmatched and invalid PGNs do not create false opening matches',()=>{
 const result=analyzeOpeningRepertoire([{pgn:'1. a3 a6 *'},{pgn:'not a pgn'}],openings);
 assert.equal(result.analyzed,1);
 assert.equal(result.unmatched,1);
 assert.equal(result.matchedGames,0);
 assert.equal(result.mostPlayed,null);
});
