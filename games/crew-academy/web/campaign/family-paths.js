import {wireLayout,wire,power} from '../playground/wire.js';
import {contactComplete,ductsReady,relayAction,restoreRelay} from './family-relay.js';
import {habitatAction,restoreHabitat} from './habitat.js';
import {finished,riverState} from './river-progress.js';

export const pathAwards = {
  call:{name:'Позывной Лиры',detail:'Контрольная последовательность для связи со станцией.'},
  drive:{name:'Модуль тяги Яна',detail:'Питание малых импульсов для подхода к станции.'},
  badge:{name:'Знак экипажа 2025',detail:'Лира и Ян завершили свою первую совместную стыковку.'}
};

export const calls = [
  {sample:[1,3,2,3],channels:[[1,2,3,3],[1,3,2,3],[3,1,3,2]]},
  {sample:[2,1,3,1],channels:[[2,1,1,3],[1,3,1,2],[2,1,3,1]]}
];

export const engine = wireLayout(5,3,[5,6,1,2,7,8,9]);
for (const [cell,turn] of [[6,3],[2,3],[8,1]]) engine.turns[cell] = turn;

const initialDock = {distance:6,drift:2,speed:2,result:'flying'};
const isInt = (value,low,high)=>Number.isInteger(value)&&value>=low&&value<=high;
const sameCall = (sample,signal)=>signal?.every((level,i)=>level===sample[i])===true;

function restoreDock(raw) {
  const {distance,drift,speed,result} = raw??{};
  if (distance===0 && drift===0 && speed===1 && result==='landed') return {distance,drift,speed,result};
  if (!isInt(distance,1,6)||!isInt(drift,-2,2)||!isInt(speed,1,2)||!['flying','retry'].includes(result)) {
    return {...initialDock};
  }
  return {distance,drift,speed,result};
}

export function familyPaths(raw) {
  const saved = raw?.v===1 && raw.opened===true ? raw : null;
  const opened = Boolean(saved);
  const call = isInt(saved?.call,0,calls.length) ? saved.call : 0;
  const turns = engine.turns.map((initial,i)=>engine.modules[i]&&isInt(saved?.turns?.[i],0,3)?saved.turns[i]:initial);
  const powered = power(engine,turns).won;
  const callReady = call===calls.length;
  const dock = restoreDock(callReady&&powered ? saved?.dock : null);
  const relay = restoreRelay(saved?.relay,{opened,callReady,driveReady:powered,landed:dock.result==='landed'});
  const habitat = restoreHabitat(saved?.habitat,contactComplete(relay));
  return {v:1,opened,call,turns,powered,dock,relay,habitat};
}

export const canOpenFamily = profile=>finished(riverState(profile.riverChronicle));
export const canLaunch = run=>run.call===calls.length && run.powered;

export function familySceneStatus(run, scene) {
  const {homes,fix,plane} = run.relay;
  const status = (open,done)=>done?'done':open?'ready':'locked';
  switch (scene) {
    case 'family':
    case 'separation': return status(true,run.opened);
    case 'selena-home': return status(run.opened,homes.selena);
    case 'orian-home': return status(run.opened,homes.orian);
    case 'lira': return status(run.opened,run.call===calls.length);
    case 'yan': return status(run.opened,run.powered);
    case 'program': return status(canLaunch(run),run.dock.result==='landed');
    case 'lira-relay': return status(homes.selena && run.call===calls.length,fix);
    case 'yan-duct': return status(homes.orian && run.powered,ductsReady(plane));
    case 'relay-2025': return status(run.dock.result==='landed' && fix && ductsReady(plane),contactComplete(run.relay));
    case 'habitat-2025': return status(contactComplete(run.relay),run.habitat.wins.length>0);
    default: return 'locked';
  }
}

export function pathAction(profile, action) {
  const run = familyPaths(profile.familyPaths);
  const reply = message=>({run,message});
  function keep(next, message, entry) {
    profile.familyPaths = next;
    return {run:next,message,entry};
  }
  if (!canOpenFamily(profile)||!action) return reply('');
  if (action.type==='read' && !run.opened) {
    return keep({...run,opened:true},'Два пути открылись на карте. Можно начать с любого.',
      'Два дома · пути Лиры и Яна открыты.');
  }
  if (!run.opened) return reply('');
  if (action.type==='relay' && familySceneStatus(run,action.scene)==='ready') {
    const change = relayAction(run.relay,action.scene,action.input);
    if (change.relay===run.relay) return reply(change.message);
    return {...keep({...run,relay:change.relay},change.message,change.entry),motion:change.motion};
  }
  if (action.type==='habitat' && contactComplete(run.relay)) {
    const change = habitatAction(run.habitat,action.input);
    if (change.habitat===run.habitat) return reply(change.message);
    return {...keep({...run,habitat:change.habitat},change.message,change.entry),motion:change.motion};
  }
  if (action.type==='call' && run.call<calls.length && action.round===run.call) {
    const {sample,channels} = calls[run.call];
    if (!sameCall(sample,channels[action.channel])) return reply('В одном из импульсов высота отличается. Сверь их слева направо.');
    const call = run.call+1;
    return call===calls.length ? keep({...run,call},'Станция узнала позывной. Он будет нужен при стыковке.',
      'Лира восстановила позывной станции.') : keep({...run,call},'Первый фрагмент совпал. Проверь второй.');
  }
  if (action.type==='turn' && !run.powered) {
    const changed = wire.move(engine,{rotations:run.turns},action.cell);
    if (!changed) return reply('');
    const next = {...run,turns:changed.state.rotations,powered:changed.won};
    return changed.won ? keep(next,'Двигатель принимает питание. Модуль готов к полёту.',
      'Ян собрал модуль тяги.') : keep(next,changed.message);
  }
  if (action.type!=='dock'||!canLaunch(run)||run.dock.result==='landed') return reply('');
  const {dock} = run;
  if (action.input==='reset') return keep({...run,dock:{...initialDock}},'Начинаем новый заход.');
  if (dock.result!=='flying') return reply('');
  if (action.input==='up' || action.input==='down') {
    const drift = Math.min(2,Math.max(-2,dock.drift+(action.input==='up'?-1:1)));
    return keep({...run,dock:{...dock,drift}},drift===0?'Теперь капсула на линии стыковки.':'');
  }
  if (action.input==='brake') return keep({...run,dock:{...dock,speed:1}},'Скорость снижена до стыковочной.');
  if (action.input!=='ahead') return reply('');
  if (dock.distance>dock.speed) return keep({...run,dock:{...dock,distance:dock.distance-dock.speed}},'');
  if (dock.drift!==0 || dock.speed!==1) {
    return keep({...run,dock:{...dock,result:'retry'}},dock.drift!==0?
      'Капсула прошла мимо кольца. На новом заходе совмести её с линией.':'Скорость высока. Сбавь ход на новом заходе.');
  }
  return keep({...run,dock:{...dock,distance:0,result:'landed'}},
    'Знак экипажа в рюкзаке. Проверь связь на станции.','Космическая программа 2025 · первая совместная стыковка.');
}
