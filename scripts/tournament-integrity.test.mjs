import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { auditTournamentSnapshot } from '../src/tournamentIntegrity.mjs';

const players = ids => ids.map(user_id => ({ user_id }));
const game = (id, round, white, black, result) => ({ id, round_number: round, white_player_id: white, black_player_id: black, game_id: 'g-' + id, result: null, game_status: 'completed', game_result: result });

test('valid Swiss rounds preserve one appearance per player and no repeated opponents', () => {
  const roster = players(['a','b','c','d']);
  const matches = [
    game('1',1,'a','b','1-0'), game('2',1,'c','d','0-1'),
    game('3',2,'a','c','1/2-1/2'), game('4',2,'d','b','0-1')
  ];
  const audited = auditTournamentSnapshot({ tournament:{status:'active',current_round:2,rounds_total:3}, players:roster, matches });
  assert.equal(audited.valid, true);
  assert.equal(audited.issues.length, 0);
});

test('duplicate player in one round and repeated opponents are detected', () => {
  const roster = players(['a','b','c','d']);
  const matches = [
    game('1',1,'a','b','1-0'), game('2',1,'a','c','0-1'),
    game('3',2,'b','a','1-0')
  ];
  const audited = auditTournamentSnapshot({ tournament:{status:'active',current_round:2,rounds_total:4}, players:roster, matches });
  assert.equal(audited.valid, false);
  assert.ok(audited.issues.some(issue => issue.includes('aynı turda')));
  assert.ok(audited.issues.some(issue => issue.includes('tekrar karşılaşmış')));
});

test('BYE awards one point once and never creates a fictitious opponent', () => {
  const roster = players(['a','b','c','d','e']);
  const matches = [
    { id:'bye',round_number:1,white_player_id:'e',black_player_id:null,game_id:null,result:'bye' },
    game('1',1,'a','b','1-0'), game('2',1,'c','d','1/2-1/2')
  ];
  const audited = auditTournamentSnapshot({ tournament:{status:'active',current_round:1,rounds_total:3}, players:roster, matches });
  assert.equal(audited.valid, true);
  assert.equal(audited.standings.find(row=>row.user_id==='e')?.score,1);
  assert.equal(audited.standings.find(row=>row.user_id==='e')?.byes,1);
  assert.equal(audited.standings.find(row=>row.user_id==='e')?.buchholz,0);
});

test('completed game with a missing result cannot be treated as complete', () => {
  const roster = players(['a','b']);
  const audited = auditTournamentSnapshot({
    tournament:{status:'completed',current_round:1,rounds_total:1},
    players:roster,
    matches:[{id:'1',round_number:1,white_player_id:'a',black_player_id:'b',game_id:'g1',result:null,game_status:'completed',game_result:null}]
  });
  assert.equal(audited.valid,false);
  assert.ok(audited.issues.some(issue=>issue.includes('geçerli bir sonucu yok')));
  assert.ok(audited.issues.some(issue=>issue.includes('sonuçlanmamış')));
});

test('server standings are checked against score and tie-break calculations', () => {
  const roster = players(['a','b']);
  roster[0].score=1;roster[0].wins=1;roster[0].color_balance=1;
  roster[1].score=0;roster[1].losses=1;roster[1].color_balance=-1;
  const audited = auditTournamentSnapshot({ tournament:{status:'active',current_round:1,rounds_total:1}, players:roster, matches:[game('1',1,'a','b','1-0')] });
  assert.equal(audited.valid,true);
  assert.equal(audited.standings.find(row=>row.user_id==='a')?.buchholz,0);
  roster[0].score=0.5;
  const mismatch = auditTournamentSnapshot({ tournament:{status:'active',current_round:1,rounds_total:1}, players:roster, matches:[game('1',1,'a','b','1-0')] });
  assert.equal(mismatch.valid,false);
  assert.ok(mismatch.issues.some(issue=>issue.includes('score')));
});

test('progressive score and Sonneborn-Berger are accumulated round by round', () => {
  const audited = auditTournamentSnapshot({
    tournament:{status:'active',current_round:2,rounds_total:3},
    players:players(['a','b','c']),
    matches:[
      game('1',1,'a','b','1-0'),
      game('2',2,'a','c','1/2-1/2')
    ]
  });
  const a=audited.standings.find(row=>row.user_id==='a');
  const c=audited.standings.find(row=>row.user_id==='c');
  assert.equal(a?.score,1.5);
  assert.equal(a?.progressive_score,2.5);
  assert.equal(a?.buchholz,0.5);
  assert.equal(a?.sonneborn_berger,0.25);
  assert.equal(c?.progressive_score,0.5);
  assert.equal(c?.sonneborn_berger,0.75);
});

test('a player cannot receive a second bye', () => {
  const audited = auditTournamentSnapshot({
    tournament:{status:'active',current_round:2,rounds_total:3},
    players:players(['a','b','c']),
    matches:[
      {id:'bye-1',round_number:1,white_player_id:'a',black_player_id:null,game_id:null,result:'bye'},
      {id:'bye-2',round_number:2,white_player_id:'a',black_player_id:null,game_id:null,result:'bye'}
    ]
  });
  assert.equal(audited.valid,false);
  assert.ok(audited.issues.some(issue=>issue.includes('birden fazla BYE')));
});

test('server tournament completion requires a valid completed result', async () => {
  const source = await readFile(new URL('../supabase/functions/veyra-game-api/index.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('const validResult=game?.result==="1-0"||game?.result==="0-1"||game?.result==="1/2-1/2"'));
  assert.ok(source.includes('const hasTournamentMatches=(allMatches??[]).length>0'));
  assert.ok(source.includes('if(m.result==="bye") return !!m.white_player_id&&!m.black_player_id&&!m.game_id'));
  assert.ok(source.includes('const validPairings=(allMatches??[]).every'));
  assert.ok(source.includes('&& validPairings && gamesFinished===(allMatches??[]).length'));
  assert.ok(source.includes('const roundPlayers=new Set<string>(), opponentPairs=new Set<string>(), byeRounds=new Set<number>()'));
});

test('final placement ordering uses the same deterministic rating and join-time tie breaks', async () => {
  const source = await readFile(new URL('../supabase/functions/veyra-game-api/index.ts', import.meta.url), 'utf8');
  assert.ok(source.includes('.order("rating_snapshot",{ascending:false,nullsFirst:false}).order("joined_at",{ascending:true})'));
  assert.ok(source.includes('String(a.joined_at??\'\').localeCompare(String(b.joined_at??\'\'))'));
});

test('Swiss round count warns when it exceeds the unique-opponent capacity', () => {
  const four = auditTournamentSnapshot({ tournament:{status:'registration',current_round:0,rounds_total:4}, players:players(['a','b','c','d']), matches:[] });
  assert.equal(four.valid,true);
  assert.equal(four.warnings.length,1);
  const five = auditTournamentSnapshot({ tournament:{status:'registration',current_round:0,rounds_total:5}, players:players(['a','b','c','d','e']), matches:[] });
  assert.equal(five.warnings.length,0);
});

test('a Swiss round cannot award multiple byes', () => {
  const audited = auditTournamentSnapshot({
    tournament:{status:'active',current_round:1,rounds_total:3},
    players:players(['a','b','c','d','e','f']),
    matches:[
      {id:'bye-a',round_number:1,white_player_id:'a',black_player_id:null,game_id:null,result:'bye'},
      {id:'bye-b',round_number:1,white_player_id:'b',black_player_id:null,game_id:null,result:'bye'}
    ]
  });
  assert.equal(audited.valid,false);
  assert.ok(audited.issues.some(issue=>issue.includes('birden fazla BYE kaydı')));
});

test('match result cannot disagree with the authoritative game result', () => {
  const audited = auditTournamentSnapshot({
    tournament:{status:'completed',current_round:1,rounds_total:1},
    players:players(['a','b']),
    matches:[{...game('1',1,'a','b','1-0'),result:'0-1'}]
  });
  assert.equal(audited.valid,false);
  assert.ok(audited.issues.some(issue=>issue.includes('sonucu ile sunucu oyun sonucu çelişiyor')));
  assert.equal(audited.standings.find(row=>row.user_id==='a')?.score,0);
});

test('a tournament with completed status must contain match records', () => {
  const audited = auditTournamentSnapshot({ tournament:{status:'completed',current_round:3,rounds_total:3}, players:players(['a','b','c','d']), matches:[] });
  assert.equal(audited.valid,false);
  assert.ok(audited.issues.some(issue=>issue.includes('hiçbir eşleşme kaydı')));
});
