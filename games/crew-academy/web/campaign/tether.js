import {traceStoryStatus} from './light-trace.js';

export const tetherField = {width:480,height:268,anchor:{x:218,y:57},radius:100};
export const tetherGates = {
  practice:{id:'practice',name:'Учебный шлюз',x:384,top:72,bottom:192},
  upper:{id:'upper',name:'Верхний шлюз',x:384,top:69,bottom:169},
  lower:{id:'lower',name:'Нижний шлюз',x:384,top:121,bottom:220}
};
export const tetherAward = {
  name:'Опора внешней антенны',
  detail:'Лира нашла открытый шлюз на схеме, Ян добрался до фермы и закрепил опору.'
};

export const tetherSwing = 1.65;
const arc = 1.1, gravity = 84, catchTime = 1.65;

export function tetherMotion(held) {
  const turn = Math.PI * held / tetherSwing;
  const angle = -arc * Math.cos(turn);
  const angularSpeed = arc * Math.PI / tetherSwing * Math.sin(turn);
  const {anchor,radius} = tetherField;
  return {
    x:anchor.x + radius * Math.sin(angle), y:anchor.y + radius * Math.cos(angle),
    vx:radius * Math.cos(angle) * angularSpeed, vy:-radius * Math.sin(angle) * angularSpeed
  };
}

export function tetherFlight(gate, held) {
  const start = tetherMotion(held);
  const crossing = start.vx > 0 ? (gate.x - start.x) / start.vx : Infinity;
  const duration = Math.min(crossing,catchTime);
  const y = start.y + start.vy * duration + gravity * duration ** 2 / 2;
  return {start,duration,docked:crossing <= catchTime && y >= gate.top+7 && y <= gate.bottom-7};
}

export function tetherPosition(flight, time) {
  const {x,y,vx,vy} = flight.start;
  const at = Math.min(flight.duration,time);
  return {x:x + vx * at,y:y + vy * at + gravity * at ** 2 / 2};
}

export function tetherGate(profile, story) {
  if (!story) return tetherGates.practice;
  // The longer viable light route visits the lower return channel.
  return profile.lightTrace?.route?.includes?.(28) ? tetherGates.lower : tetherGates.upper;
}

export function tetherStoryStatus(profile) {
  if (traceStoryStatus(profile)!=='done') return 'locked';
  return profile.tetherRun?.v===1 && profile.tetherRun.orbit===true?'done':'ready';
}

export function tetherBest(profile, id) {
  const time = profile.tetherRun?.v===1 && profile.tetherRun.best?.[id];
  return Number.isSafeInteger(time) && time > 0 ? time : null;
}

export function tetherSignalReady(profile) {
  return tetherStoryStatus(profile)==='done' && profile.tetherRun.signal===true;
}

export function confirmTetherSignal(profile) {
  if (tetherStoryStatus(profile)!=='done' || tetherSignalReady(profile)) return false;
  profile.tetherRun = {...profile.tetherRun,signal:true};
  return true;
}

export function recordTether(profile, story, gate, held) {
  if (story && tetherStoryStatus(profile)==='locked') return false;
  if (tetherGate(profile,story)!==gate || !Number.isFinite(held) || held<=0) return false;
  const flight = tetherFlight(gate,held);
  if (!flight.docked) return false;
  const time = Math.round((held+flight.duration)*1000);
  const saved = profile.tetherRun?.v===1 ? profile.tetherRun : {};
  const orbit = saved.orbit===true;
  const best = Object.fromEntries(Object.keys(tetherGates).map(id=>[id,tetherBest(profile,id)]));
  best[gate.id] = Math.min(best[gate.id]??Infinity,time);
  profile.tetherRun = {...saved,v:1,orbit:orbit||story,best};
  return story && !orbit;
}
