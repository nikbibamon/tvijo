import {directions,neighbor} from '../playground/grid.js';

function arena(name,seconds,rows) {
  const field = rows.join('');
  const tiles = [...field];
  return {name,limit:seconds*1000,width:rows[0].length,height:rows.length,tiles,
    start:field.indexOf('R'),exit:field.indexOf('G'),
    pickups:tiles.flatMap((tile,i)=>tile==='C'||tile==='K'?[i]:[])};
}

export const pulseArenas = [
  arena('Грузовой док',45,[
    '#########',
    '#R.K..+.#',
    '#.#.#.#.#',
    '#..+.K..#',
    '#.#.#.#.#',
    '#C..+..G#',
    '#########'
  ]),
  arena('Резервный шлюз',35,[
    '#########',
    '#R.+...G#',
    '#.#K#.#.#',
    '#...+..K#',
    '#.#.#.#.#',
    '#K..+..C#',
    '#########'
  ])
];

export const pulseAward = {name:'Знак быстрого реагирования',detail:'Робот выполнил норматив в Импульсном отсеке Академии.'};

export const pulseFuse = 1000, pulseGlow = 340;
const radius = 2, penalty = 4000, cooldown = 850;
const soft = tile=>tile==='+' || tile==='K';
const neighborOf = (room,index,delta)=>neighbor(room.width,room.height,index,delta);
const cells = such => Array.isArray(such)?such:[];

export function newPulseRound(room) {
  return {phase:'ready',pos:room.start,left:room.limit,age:0,cleared:[],collected:[],beacons:[],wave:[],glowUntil:0,immune:0,strikes:0};
}

export function pulseBests(raw) {
  return pulseArenas.map((room,i)=>{
    const time = raw?.v===1?raw.best?.[i]:null;
    return Number.isFinite(time) && time>=0 && time<=room.limit?time:null;
  });
}

export function pulseElapsed(room,round) {
  return Math.round(room.limit-round.left);
}

export const pulseExitOpen = (room,round)=>round.collected.length===room.pickups.length;

function walkable(room,round,pos) {
  const tile = room.tiles[pos];
  if (!tile || tile==='#') return false;
  if (tile==='G') return pulseExitOpen(room,round);
  return !soft(tile) || round.cleared.includes(pos);
}

export function restorePulse(raw) {
  const best = pulseBests(raw);
  const index = raw?.v===1 && raw.index===1 && best[0]!==null?1:0;
  const room = pulseArenas[index];
  const start = newPulseRound(room);
  const data = raw?.v===1?raw.round:null;
  if (!data || !['play','won','lost'].includes(data.phase) ||
      !Number.isFinite(data.age) || data.age<0 || data.age>room.limit ||
      !Number.isFinite(data.left) || data.left<0 || data.left>room.limit) return {index,best,round:start};
  const validPositions = list=>[...new Set(cells(list))].filter(i=>Number.isInteger(i)&&room.tiles[i]&&room.tiles[i]!=='#');
  const cleared = validPositions(data.cleared).filter(i=>soft(room.tiles[i]));
  const collected = room.pickups.filter(i=>cells(data.collected).includes(i)&&(!soft(room.tiles[i])||cleared.includes(i)));
  const base = {...start,age:data.age,left:data.left,cleared,collected};
  if (!Number.isInteger(data.pos) || !walkable(room,base,data.pos)) return {index,best,round:start};
  const age = data.age;
  const future = (time,max)=>Number.isFinite(time)&&time>age&&time<=age+max?time:0;
  const phase = data.left===0?'lost':data.phase==='won'&&data.pos===room.exit?'won':'play';
  const beacons = cells(data.beacons).filter(b=>Number.isInteger(b?.pos) && room.tiles[b.pos] && room.tiles[b.pos]!=='#' &&
    (!soft(room.tiles[b.pos])||cleared.includes(b.pos)) && future(b.at,pulseFuse)).slice(0,2);
  const glowUntil = future(data.glowUntil,pulseGlow);
  const strikes = Number.isInteger(data.strikes)&&data.strikes>=0&&data.strikes<=20?data.strikes:0;
  return {index,best,round:{...base,phase,pos:data.pos,beacons,glowUntil,
    wave:glowUntil?validPositions(data.wave):[],immune:future(data.immune,cooldown),strikes}};
}

function hit(round) {
  if (round.age<round.immune || !round.wave.includes(round.pos)) return false;
  round.left = Math.max(0,round.left-penalty);
  round.immune = round.age+cooldown;
  round.strikes++;
  if (!round.left) round.phase = 'lost';
  return true;
}

export function pulseMove(room,round,dir) {
  if (round.phase!=='play' || !Object.hasOwn(directions,dir)) return false;
  const pos = neighborOf(room,round.pos,directions[dir]);
  if (!walkable(room,round,pos)) return false;
  round.pos = pos;
  if (hit(round) && round.phase==='lost') return true;
  if (room.pickups.includes(pos)&&!round.collected.includes(pos)) round.collected.push(pos);
  if (pos===room.exit) round.phase = 'won';
  return true;
}

export function pulsePlace(round) {
  if (round.phase!=='play'||round.beacons.length===2||round.beacons.some(b=>b.pos===round.pos)) return false;
  round.beacons.push({pos:round.pos,at:round.age+pulseFuse});
  return true;
}

function spread(room,round,source,range,affected,broken) {
  affected.add(source);
  for (const delta of Object.values(directions)) {
    let pos = source;
    for (let step=0;step<range;step++) {
      pos = neighborOf(room,pos,delta);
      const tile = room.tiles[pos];
      if (!tile||tile==='#') break;
      affected.add(pos);
      if (soft(tile)&&!round.cleared.includes(pos)) {
        broken.add(pos);
        break;
      }
    }
  }
}

export function pulseBlast(room,round,range) {
  const faded = round.wave.length>0&&round.age>=round.glowUntil;
  if (faded) {
    round.wave = [];
    round.glowUntil = 0;
  }
  if (!round.beacons.some(b=>b.at<=round.age)) return faded;
  const affected = new Set();
  const broken = new Set();
  const pending = round.beacons.slice();
  let at = pending.findIndex(beacon=>beacon.at<=round.age || affected.has(beacon.pos));
  while (at>=0) {
    spread(room,round,pending[at].pos,range,affected,broken);
    pending.splice(at,1);
    at = pending.findIndex(beacon=>beacon.at<=round.age || affected.has(beacon.pos));
  }
  round.cleared.push(...broken);
  round.beacons = pending;
  round.wave = [...new Set([...round.wave,...affected])];
  round.glowUntil = round.age+pulseGlow;
  return true;
}

export function pulseTick(room,round,dt) {
  if (round.phase!=='play'||!Number.isFinite(dt)||dt<=0) return false;
  const elapsed = Math.min(round.left,dt);
  round.age += elapsed;
  round.left -= elapsed;
  if (!round.left) {
    round.phase = 'lost';
    return true;
  }
  const changed = pulseBlast(room,round,radius);
  if (changed) hit(round);
  return changed;
}
