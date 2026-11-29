import {directions,neighbor} from '../playground/grid.js';
import {pulseBests,pulseBlast,pulseFuse,pulseGlow} from './pulse-run.js';

const rows = [
  '#############',
  '#R..S.+..+S.#',
  '#..#.#.#.#..#',
  '#.S...+....S#',
  '#S#.#...#.#.#',
  '#..+..#..+..#',
  '#.#.#...#.#S#',
  '#S...S.+.S.S#',
  '#############'
];
const tiles = [...rows.join('')];
const ports = tiles.flatMap((tile,index)=>tile==='S'?[index]:[]);
export const waveRoom = {name:'Арена дронов',width:rows[0].length,height:rows.length,tiles,
  start:tiles.indexOf('R'),pickups:[]};

export const waveGoal = 12;
export const waveInterval = 20000;
const earlyWave = 1800, shield = 1800, maxDrones = 14;
const steps = Object.values(directions);
const adjacent = (pos,dir)=>neighbor(waveRoom.width,waveRoom.height,pos,dir);
const integer = (n,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const list = value=>Array.isArray(value)?value:[];
const movePeriod = number=>Math.max(310,590-(number-1)*46);
export const waveRange = round=>Math.min(5,round.number+1);

function passable(round,pos) {
  const tile = tiles[pos];
  return !!tile && tile!=='#' && (tile!=='+' || round.cleared.includes(pos));
}

function distance(a,b) {
  const width = waveRoom.width;
  return Math.abs(a%width-b%width)+Math.abs(Math.floor(a/width)-Math.floor(b/width));
}

function addWave(round) {
  const number = ++round.number;
  const amount = Math.min(number+1,8,maxDrones-round.drones.length);
  const offset = ((number-1)*3)%ports.length;
  const rotated = [...ports.slice(offset),...ports.slice(0,offset)];
  const allowed = rotated.filter(pos=>distance(pos,round.pos)>=3 && !round.wave.includes(pos) &&
    !round.drones.some(drone=>drone.pos===pos) && !round.beacons.some(bomb=>bomb.pos===pos));
  const chosen = number===1?[ports[0],ports.at(-1)]:allowed.slice(0,amount);
  chosen.forEach((pos,i)=>{
    const kind = number>=2 && i%3===0?'hunter':'patrol';
    round.drones.push({pos,dir:number===1?3:(i+number)%4,kind});
  });
  round.nextWaveAt = round.age+waveInterval;
}

export function newPulseWaves() {
  const round = {phase:'ready',pos:waveRoom.start,age:0,number:0,lives:3,score:0,kills:0,cleared:[],
    beacons:[],wave:[],glowUntil:0,immune:0,drones:[],enemyAt:movePeriod(1),nextWaveAt:0};
  addWave(round);
  return round;
}

export function pulseWaveRecord(raw) {
  const best = raw?.v===1?raw.best:null;
  return {score:integer(best?.score,0)?best.score:0,kills:integer(best?.kills,0)?best.kills:0,
    wave:integer(best?.wave,0)?best.wave:0};
}

export function pulseAwardEarned(profile) {
  return pulseWaveRecord(profile.pulseWaves).kills>=waveGoal || pulseBests(profile.pulseRun)[0]!==null;
}

export function restorePulseWaves(raw) {
  const best = pulseWaveRecord(raw);
  const start = newPulseWaves();
  const data = raw?.v===1?raw.round:null;
  const fallback = {best,round:start};
  if (!data || !['play','lost'].includes(data.phase) || !Number.isFinite(data.age) ||
      data.age<0 || data.age>Number.MAX_SAFE_INTEGER-waveInterval || !integer(data.number,1) ||
      !integer(data.lives,0,3) || !integer(data.score,0) || !integer(data.kills,0)) return fallback;
  const age = data.age;
  const future = (time,limit)=>Number.isFinite(time)&&time>age&&time<=age+limit?time:0;
  const cleared = [...new Set(list(data.cleared))].filter(pos=>integer(pos,0,tiles.length-1)&&tiles[pos]==='+');
  const round = {...start,age,cleared};
  const valid = pos=>integer(pos,0,tiles.length-1)&&passable(round,pos);
  if (!valid(data.pos)) return fallback;
  const bombs = new Set();
  const beacons = list(data.beacons).filter(bomb=>{
    if (!valid(bomb?.pos)||bombs.has(bomb.pos)||!future(bomb.at,pulseFuse)) return false;
    bombs.add(bomb.pos);
    return true;
  }).slice(0,2).map(({pos,at})=>({pos,at}));
  const occupied = new Set();
  const drones = list(data.drones).filter(drone=>{
    if (!valid(drone?.pos)||occupied.has(drone.pos)||!integer(drone.dir,0,3)||
        !['patrol','hunter'].includes(drone.kind)) return false;
    occupied.add(drone.pos);
    return true;
  }).slice(0,maxDrones).map(({pos,dir,kind})=>({pos,dir,kind}));
  const wave = future(data.glowUntil,pulseGlow)?[...new Set(list(data.wave))].filter(valid):[];
  return {best,round:{...round,phase:data.lives?'play':'lost',pos:data.pos,number:data.number,lives:data.lives,
    score:data.score,kills:data.kills,beacons,drones,wave,glowUntil:wave.length?data.glowUntil:0,
    immune:future(data.immune,shield),
    enemyAt:future(data.enemyAt,movePeriod(1))||age+movePeriod(data.number),
    nextWaveAt:future(data.nextWaveAt,waveInterval)||age+earlyWave}};
}

function hitRobot(round) {
  if (round.age<round.immune || (!round.wave.includes(round.pos)&&
      !round.drones.some(drone=>drone.pos===round.pos))) return;
  round.lives--;
  if (!round.lives) {
    round.phase = 'lost';
    return;
  }
  round.pos = waveRoom.start;
  round.immune = round.age+shield;
}

function settle(round) {
  round.drones = round.drones.filter(drone=>{
    if (!round.wave.includes(drone.pos)) return true;
    round.score += drone.kind==='hunter'?150:100;
    round.kills++;
    return false;
  });
  if (!round.drones.length) round.nextWaveAt = Math.min(round.nextWaveAt,round.age+earlyWave);
  hitRobot(round);
}

export function pulseWaveMove(round,dir) {
  if (round.phase!=='play'||!Object.hasOwn(directions,dir)) return false;
  const pos = adjacent(round.pos,directions[dir]);
  if (!passable(round,pos)||round.beacons.some(bomb=>bomb.pos===pos)) return false;
  round.pos = pos;
  hitRobot(round);
  return true;
}

function distances(round,bombs) {
  const reached = new Map([[round.pos,0]]);
  const pending = [round.pos];
  for (const pos of pending) {
    for (const direction of steps) {
      const next = adjacent(pos,direction);
      if (reached.has(next)||bombs.has(next)||!passable(round,next)) continue;
      reached.set(next,reached.get(pos)+1);
      pending.push(next);
    }
  }
  return reached;
}

function moveDrones(round) {
  const bombs = new Set(round.beacons.map(bomb=>bomb.pos));
  const occupied = new Set(round.drones.map(drone=>drone.pos));
  const route = round.drones.some(drone=>drone.kind==='hunter')?distances(round,bombs):null;
  for (const drone of round.drones) {
    occupied.delete(drone.pos);
    const moves = [0,1,3,2].map(turn=>{
      const dir = (drone.dir+turn)%4;
      return {dir,pos:adjacent(drone.pos,steps[dir])};
    }).filter(move=>passable(round,move.pos)&&!bombs.has(move.pos)&&!occupied.has(move.pos));
    if (drone.kind==='hunter') moves.sort((a,b)=>(route.get(a.pos)??tiles.length)-(route.get(b.pos)??tiles.length));
    if (moves.length) Object.assign(drone,moves[0]);
    occupied.add(drone.pos);
  }
  round.enemyAt = round.age+movePeriod(round.number);
}

function nextEvent(round) {
  return Math.min(round.nextWaveAt,round.enemyAt,round.glowUntil||Infinity,round.immune||Infinity,
    ...round.beacons.map(bomb=>bomb.at));
}

export function pulseWaveTick(round,dt) {
  if (round.phase!=='play'||!Number.isFinite(dt)||dt<=0) return false;
  const until = round.age+dt;
  let changed = false;
  // Resolve fuses and footsteps at their own times, even if one frame was delayed.
  for (let at=nextEvent(round);at<=until;at=nextEvent(round)) {
    round.age = at;
    if (round.immune===at) round.immune = 0;
    pulseBlast(waveRoom,round,waveRange(round));
    if (round.nextWaveAt===at) addWave(round);
    settle(round);
    if (round.phase==='lost') return true;
    if (round.enemyAt===at) {
      moveDrones(round);
      settle(round);
      if (round.phase==='lost') return true;
    }
    changed = true;
  }
  round.age = until;
  return changed;
}
