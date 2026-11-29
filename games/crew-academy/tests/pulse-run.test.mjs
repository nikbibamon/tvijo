import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import {newPulseRound,pulseArenas,pulseExitOpen,pulseMove,pulsePlace,pulseTick,restorePulse} from '../web/campaign/pulse-run.js';

const [dock,reserve] = pulseArenas;
const dirs = {u:'up',d:'down',l:'left',r:'right'};

function start(room) {
  return {...newPulseRound(room),phase:'play'};
}

function walk(room,round,steps) {
  for (const dir of steps) {
    assert.equal(pulseMove(room,round,dirs[dir]),true,
      'Blocked at '+round.pos+' moving '+dirs[dir]+' in '+room.name);
    pulseTick(room,round,135);
  }
}

function pulse(room,round,escape) {
  assert.equal(pulsePlace(round),true);
  walk(room,round,escape);
  pulseTick(room,round,1000-escape.length*135);
  pulseTick(room,round,340);
}

test('both original arenas have a winning route within their live time limit',()=>{
  const first = start(dock);
  assert.equal(pulseExitOpen(dock,first),false);
  pulse(dock,first,'ddr');
  walk(dock,first,'luurrrr');
  pulse(dock,first,'lld');
  walk(dock,first,'urrdddd');
  pulse(dock,first,'uur');
  walk(dock,first,'lddllllrrrrrr');
  assert.equal(first.phase,'won');
  assert.equal(first.strikes,0);
  assert.equal(first.collected.length,3);
  assert.ok(first.left>0);

  const second = start(reserve);
  walk(reserve,second,'ddd');
  pulse(reserve,second,'uuu');
  walk(reserve,second,'ddddrruu');
  pulse(reserve,second,'llu');
  walk(reserve,second,'drrudrrr');
  pulse(reserve,second,'lu');
  walk(reserve,second,'drrdduuuu');
  assert.equal(second.phase,'won');
  assert.equal(second.strikes,0);
  assert.equal(second.collected.length,4);
  assert.ok(second.left>0);
});

test('the first wave breaks a panel and chains a beacon whose fuse is still running',()=>{
  const round = start(dock);
  assert.ok(pulsePlace(round));
  assert.equal(pulsePlace(round),false);
  walk(dock,round,'d');
  pulseTick(dock,round,250);
  assert.ok(pulsePlace(round));
  const lateFuse = round.beacons[1].at;
  walk(dock,round,'dr');
  pulseTick(dock,round,1000-round.age);
  assert.ok(round.age<lateFuse);
  assert.equal(round.beacons.length,0);
  assert.ok(round.cleared.includes(dock.pickups[0]));
  assert.ok(round.wave.includes(4*dock.width+1));
  assert.equal(round.strikes,0);
});

test('standing in a wave costs four seconds once and the clock closes the exit',()=>{
  const round = start(dock);
  pulsePlace(round);
  pulseTick(dock,round,1000);
  assert.equal(round.left,40000);
  assert.equal(round.strikes,1);
  pulseTick(dock,round,100);
  assert.equal(round.strikes,1);
  pulseTick(dock,round,39900);
  assert.equal(round.phase,'lost');
  assert.equal(round.left,0);
  assert.equal(pulseMove(dock,round,'down'),false);
});

test('a checkpoint restores position, clock and active fuse while second sector requires the first result',()=>{
  const round = start(dock);
  pulsePlace(round);
  walk(dock,round,'dd');
  const {round:saved} = restorePulse(JSON.parse(JSON.stringify({v:1,index:0,best:[null,null],round})));
  assert.deepEqual(saved,round);
  pulseTick(dock,saved,730);
  assert.equal(saved.beacons.length,0);
  assert.equal(saved.strikes,1);
  assert.equal(restorePulse({v:1,index:1,best:[null,null]}).index,0);
  assert.equal(restorePulse({v:1,index:1,best:[7500,null]}).index,1);
});
