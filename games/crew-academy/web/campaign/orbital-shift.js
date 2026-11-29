import {tetherSignalReady} from './tether.js';

export const gardenRoute = '#greenhouse-2025';
export const benchRoute = gardenRoute+'/workshop';
export const gardenModules = {
  courier:{name:'Робот-курьер',detail:'Сам везёт кассету с ростками к мяте в начале смены.',socket:'rail'},
  filter:{name:'Фильтр рециркуляции',detail:'Возвращает воду в верхний отвод и сам поливает фиалки.',socket:'pipe'}
};
export const gardenBadge = {name:'Знак орбитальной смены',detail:'Два лотка получили помощь, а собранный модуль уже работает на станции.'};
const phases = ['scan','supply','carry','valve','orders','bench','installed','service','help','done'];
const completedOrders = new Set(['orders','bench','installed','service','help','done']);
const installed = new Set(['installed','service','help','done']);
const emptyRun = ()=>({phase:'scan',valve:'lower',module:null,help:null});

export function gardenRun(profile,story) {
  const saved = profile.orbitGarden;
  const raw = saved?.v===1 ? saved[story?'story':'practice'] : null;
  if (!raw || !phases.includes(raw.phase)) return emptyRun();
  const module = Object.hasOwn(gardenModules,raw.module) ? raw.module : null;
  let phase = raw.phase;
  if (installed.has(phase) && !module) phase = 'bench';
  const help = ['mint','violet'].includes(raw.help) ? raw.help : null;
  if (phase==='done' && !help) phase = 'help';
  return {phase,valve:raw.valve==='upper'?'upper':'lower',
    module:phase==='bench'||installed.has(phase)?module:null,help:phase==='done'?help:null};
}

export function gardenStatus(profile,workshop=false) {
  if (!tetherSignalReady(profile)) return 'locked';
  const {phase} = gardenRun(profile,true);
  if (workshop) return !completedOrders.has(phase)?'locked':phase==='done'?'done':'ready';
  return completedOrders.has(phase)?'done':'ready';
}

export function gardenInventory(profile) {
  if (!tetherSignalReady(profile)) return [];
  const run = gardenRun(profile,true);
  if (!installed.has(run.phase)) return [];
  const module = gardenModules[run.module];
  return run.phase==='done'?[module,gardenBadge]:[module];
}

export function gardenAction(profile,story,expected,action) {
  const run = gardenRun(profile,story);
  if (story && !tetherSignalReady(profile) || run.phase!==expected) return {};
  function save(phase,patch={},entry) {
    const previous = profile.orbitGarden?.v===1 ? profile.orbitGarden : {v:1};
    profile.orbitGarden = {...previous,[story?'story':'practice']:{...run,...patch,phase}};
    return {changed:true,entry:story?entry:undefined};
  }
  switch (run.phase) {
    case 'scan':
      if (action==='mint') return save('supply');
      if (action==='violet') return {hint:'У фиалок лампа горит ровно. Ищи лоток, где свет прерывается, а воды хватает.'};
      break;
    case 'supply':
      if (action==='take') return save('carry');
      break;
    case 'carry':
      if (action==='mint') return save('valve',{},'Робот доставил кассету к мяте. Лире пришлось вести его вручную.');
      if (action==='violet') return {hint:'У фиалок гнездо занято. Кассета осталась у Робота. Свободное гнездо рядом с мятой.'};
      break;
    case 'valve':
      if (action==='turn') return save('valve',{valve:run.valve==='upper'?'lower':'upper'});
      if (action==='water') return run.valve==='upper'
        ? save('orders',{},'Вода дошла до фиалок. Оба заказа закрыты, мастерская открыта.')
        : {hint:'Вода упёрлась в заглушку нижней трубы. Поверни отвод к верхней и снова пусти воду.'};
      break;
    case 'orders':
      if (action==='bench') return save('bench');
      break;
    case 'bench':
      if (Object.hasOwn(gardenModules,action) && action!==run.module) return save('bench',{module:action});
      if (['rail','pipe'].includes(action) && run.module) {
        if (action===gardenModules[run.module].socket) return save('installed',{},
          'Ян установил модуль «'+gardenModules[run.module].name+'». '+gardenModules[run.module].detail);
        return {hint:run.module==='courier'?'У курьера два колеса. Ему нужна направляющая рельса.':'У фильтра круглая муфта. Приложи её к патрубку бака.'};
      }
      break;
    case 'installed':
      if (action==='start') return save('service');
      break;
    case 'service':
      if (action===(run.module==='courier'?'water':'deliver')) return save('help');
      break;
    case 'help':
      if (action==='mint'||action==='violet') return save('done',{help:action},
        'Знак орбитальной смены получен. '+(action==='mint'?'Ян собрал мяту для экипажа.':'На фиалках раскрылись новые цветки.'));
      break;
    case 'done':
      if (!story && action==='replay') return save('scan',emptyRun());
      break;
  }
  return {};
}
