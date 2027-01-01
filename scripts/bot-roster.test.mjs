import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const start=source.indexOf('const BOT_PROFILES:BotProfile[]=['),end=source.indexOf('];',start);
const profiles=[...source.slice(start,end).matchAll(/\{id:'([^']+)',name:'([^']+)',rating:(\d+),group:'([^']+)',style:'([^']+)',description:'([^']+)',skill:(\d+),depth:(\d+),avatar:'([^']+)'\}/g)].map(m=>({id:m[1],name:m[2],rating:Number(m[3]),style:m[5],skill:Number(m[7]),depth:Number(m[8])}));
test('bot roster contains 50 uniquely identified profiles with varied styles',()=>{
 assert.equal(profiles.length,50);
 assert.equal(new Set(profiles.map(p=>p.id)).size,50);
 assert.ok(new Set(profiles.map(p=>p.style)).size>=30);
 assert.ok(profiles.every(p=>p.rating>0&&p.skill>=0&&p.skill<=20&&p.depth>=7&&p.depth<=16));
});
test('bot worker uses MultiPV and bounded style-aware candidate selection',()=>{
 assert.match(source,/setoption name MultiPV value 3/);
 assert.match(source,/chooseBotStyleMove\(fen,activeOpponent\.style/);
 assert.match(source,/const styleLossWindow=skillLevel<4\?35:skillLevel<8\?45:55/);
});
