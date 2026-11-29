import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {pulseFuse,pulsePlace} from '../web/campaign/pulse-run.js';
import {newPulseWaves,pulseAwardEarned,pulseWaveMove,pulseWaveTick,restorePulseWaves,waveGoal,waveInterval,waveRange,waveRoom} from '../web/campaign/pulse-waves.js';

const cell = (x,y)=>y*waveRoom.width+x;

function start() {
  return {...newPulseWaves(),phase:'play'};
}

test('the starting patrol walks into a bomb while the Robot can escape around a corner',()=>{
  const round = start();
  assert.equal(round.drones.length,2);
  assert.equal(pulsePlace(round),true);
  assert.equal(pulseWaveMove(round,'down'),true);
  assert.equal(pulseWaveMove(round,'up'),false);
  assert.equal(pulseWaveMove(round,'right'),true);
  pulseWaveTick(round,pulseFuse);
  assert.equal(round.kills,1);
  assert.equal(round.score,100);
  assert.equal(round.lives,3);
  assert.ok(round.wave.includes(cell(3,1)));
  assert.equal(round.drones.length,1);
});

test('reinforcements arrive over time and bring more drones, hunters and a longer blast',()=>{
  const round = start();
  round.immune = 4*waveInterval;
  const counts = [round.drones.length], lengths = [waveRange(round)];
  for (let wave=2;wave<=5;wave++) {
    pulseWaveTick(round,waveInterval);
    assert.equal(round.number,wave);
    counts.push(round.drones.length);
    lengths.push(waveRange(round));
  }
  assert.deepEqual(counts,[2,5,9,14,14]);
  assert.deepEqual(lengths,[2,3,4,5,5]);
  assert.ok(round.drones.some(drone=>drone.kind==='hunter'));
});

test('later bombs reach farther along the lane and still stop at the first intact panel',()=>{
  for (const number of [1,4]) {
    const round = start();
    round.number = number;
    round.pos = cell(5,7);
    assert.equal(pulsePlace(round),true);
    assert.equal(pulseWaveMove(round,'up'),true);
    assert.equal(pulseWaveMove(round,'right'),true);
    pulseWaveTick(round,pulseFuse);
    assert.equal(round.wave.includes(cell(1,7)),number===4);
    assert.ok(round.cleared.includes(cell(7,7)));
    assert.ok(!round.wave.includes(cell(8,7)));
    assert.equal(round.lives,3);
  }
});

test('clearing the arena brings the next wave forward and scores different drones',()=>{
  const round = start();
  round.drones = [
    {pos:cell(3,1),dir:3,kind:'patrol'},
    {pos:cell(1,3),dir:0,kind:'hunter'}
  ];
  pulsePlace(round);
  pulseWaveMove(round,'down');
  pulseWaveMove(round,'right');
  pulseWaveTick(round,pulseFuse);
  assert.equal(round.kills,2);
  assert.equal(round.score,250);
  assert.equal(round.nextWaveAt,2800);
  pulseWaveTick(round,1800);
  assert.equal(round.number,2);
  assert.equal(round.drones.length,3);
  assert.ok(round.drones.every(drone=>drone.pos!==round.pos));
});

test('contact and friendly blast share lives, a respawn shield and a retry boundary',()=>{
  const round = start();
  round.drones = [{pos:cell(2,1),dir:3,kind:'patrol'}];
  pulseWaveMove(round,'right');
  assert.equal(round.pos,waveRoom.start);
  assert.equal(round.lives,2);
  pulseWaveMove(round,'right');
  assert.equal(round.lives,2);
  round.drones = [];
  pulseWaveMove(round,'down');
  pulseWaveTick(round,1800);
  pulsePlace(round);
  pulseWaveTick(round,pulseFuse);
  assert.equal(round.lives,1);
  assert.equal(round.pos,waveRoom.start);
  pulseWaveTick(round,1800);
  pulsePlace(round);
  pulseWaveTick(round,pulseFuse);
  assert.equal(round.lives,0);
  assert.equal(round.phase,'lost');
  assert.equal(pulsePlace(round),false);
  assert.equal(pulseWaveMove(round,'right'),false);
  assert.equal(newPulseWaves().lives,3);
});

test('fuses and drone footsteps stay in order across a slow frame or a reload',()=>{
  const round = start();
  pulsePlace(round);
  pulseWaveMove(round,'down');
  pulseWaveMove(round,'right');
  pulseWaveTick(round,270);
  const raw = JSON.parse(JSON.stringify({v:1,best:{score:250,kills:2,wave:3},round}));
  const resumed = restorePulseWaves(raw);
  assert.deepEqual(resumed.round,round);
  assert.deepEqual(resumed.best,{score:250,kills:2,wave:3});
  pulseWaveTick(round,1700);
  for (let i=0;i<17;i++) pulseWaveTick(resumed.round,100);
  assert.deepEqual(resumed.round,round);
  assert.equal(raw.round.age,270);

  const corrupt = restorePulseWaves({...raw,round:{...raw.round,wave:[0],glowUntil:300}}).round;
  assert.equal(corrupt.glowUntil,0);
  pulseWaveTick(corrupt,500);
  assert.equal(corrupt.age,770);
});

test('a wave record or a previous training result grants the same campaign badge',()=>{
  assert.equal(pulseAwardEarned({}),false);
  assert.equal(pulseAwardEarned({pulseWaves:{v:1,best:{kills:waveGoal-1}}}),false);
  assert.equal(pulseAwardEarned({pulseWaves:{v:1,best:{kills:waveGoal}}}),true);
  assert.equal(pulseAwardEarned({pulseRun:{v:1,best:[7500,null]}}),true);
});
