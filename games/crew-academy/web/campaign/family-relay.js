import {flight,flightLayout} from '../playground/flight.js';

const columns = ['А','Б','В','Г'];
const rows = 3;
export const antennas = [
  {id:'west',name:'Запад',cell:0,ticks:3},
  {id:'east',name:'Восток',cell:3,ticks:2}
];
export const cells = Array.from({length:columns.length*rows},(_,cell)=>cell);
export const sector = cell=>columns[cell%columns.length]+(Math.floor(cell/columns.length)+1);

export function matchesBearing(cell, antenna) {
  const dx = cell%columns.length-antenna.cell%columns.length;
  const dy = Math.floor(cell/columns.length)-Math.floor(antenna.cell/columns.length);
  return Math.abs(dx)+Math.abs(dy)===antenna.ticks;
}

export const relayCell = cells.find(cell=>antennas.every(antenna=>matchesBearing(cell,antenna)));
export const ducts = flightLayout([
  '###~T~###',
  '####H####',
  '#...S..G#',
  '######H##',
  '######~T#'
]);
export const circuit = [
  {id:'lower',name:'Нижний канал'},
  {id:'upper',name:'Верхний канал'}
];
const lastContactStep = circuit.length+2;
export const ductsReady = plane=>plane.lit.length===ducts.switches.length;
export const contactComplete = run=>run.contact===lastContactStep;
export const relayAwards = {
  fix:{name:'Координаты Лиры',detail:'Сектор '+sector(relayCell)+' указывает, куда повернуть антенну станции.'},
  ducts:{name:'Схема обхода Яна',detail:'Подай питание в нижний канал, затем подключи верхний.'},
  contact:{name:'Знак связистов 2025',detail:'Лира и Ян восстановили связь между станцией и Землёй.'}
};

export function restoreRelay(raw, {opened,callReady,driveReady,landed}) {
  const homes = {
    selena:opened && raw?.homes?.selena===true,
    orian:opened && raw?.homes?.orian===true
  };
  const count = raw?.bearings;
  const bearings = homes.selena && callReady && Number.isInteger(count) && count>=0 && count<=antennas.length ? count : 0;
  const fix = bearings===antennas.length && raw?.fix===true;
  const plane = flight.start(ducts);
  if (homes.orian && driveReady) {
    const saved = raw?.plane;
    if (Array.isArray(saved?.lit)) plane.lit = ducts.switches.filter(cell=>saved.lit.includes(cell));
    const cell = saved?.position;
    if (Number.isInteger(cell) && (['.','S','T','H','~'].includes(ducts.tiles[cell]) ||
      ductsReady(plane) && ducts.tiles[cell]==='G')) plane.position = cell;
  }
  const step = raw?.contact;
  const contact = landed && fix && ductsReady(plane) && Number.isInteger(step) && step>=0 && step<=lastContactStep ? step : 0;
  return {homes,bearings,fix,plane,contact};
}

export function relayAction(run, scene, input) {
  const reply = message=>({relay:run,message});
  const keep = (changes,message,entry,motion)=>({relay:{...run,...changes},message,entry,motion});

  if (scene==='selena-home' && input==='remember') {
    return keep({homes:{...run.homes,selena:true}},'Лира сохранила тетрадь Селены.',
      'В доме Селены Лира нашла записи о задержках радиосигналов.');
  }
  if (scene==='orian-home' && input==='remember') {
    return keep({homes:{...run.homes,orian:true}},'Ян приготовил фонарь для Самолётика.',
      'В доме Ориана Ян узнал, как добраться до каналов под настилом.');
  }
  if (scene==='lira-relay') {
    if (antennas[run.bearings]?.id===input) return keep({bearings:run.bearings+1});
    if (run.bearings!==antennas.length || !cells.includes(input)) return reply('');
    if (input!==relayCell) return reply('Здесь не сходятся оба измерения. Ищи сектор с двумя метками.');
    return keep({fix:true},'Ретранслятор найден в секторе '+sector(relayCell)+'.',
      'Лира нашла ретранслятор в секторе '+sector(relayCell)+'. Координаты в рюкзаке.');
  }
  if (scene==='yan-duct') {
    const moved = flight.move(ducts,run.plane,input,'plane');
    if (!moved?.state) return reply(moved?.message??'');
    if (moved.won) return keep({plane:moved.state},'Оба канала проверены. Ян зарисовал порядок подключения.',
      'Самолётик включил оба переключателя. Схема обхода Яна в рюкзаке.');
    return keep({plane:moved.state},moved.message,undefined,moved.motion);
  }
  if (scene!=='relay-2025') return reply('');
  if (run.contact===0 && cells.includes(input)) {
    return input===relayCell ? keep({contact:1},'Антенна поймала ретранслятор.') :
      reply('В этом секторе нет сигнала. Сверь координаты Лиры.');
  }
  const channel = circuit[run.contact-1];
  if (channel && circuit.some(item=>item.id===input)) {
    return input===channel.id ? keep({contact:run.contact+1},channel.name+' подключён.') :
      reply('Питание сюда ещё не подано. Сверь порядок на схеме Яна.');
  }
  if (run.contact===lastContactStep-1 && input==='send') {
    return keep({contact:lastContactStep},'Земля приняла контрольный сигнал.',
      'Космическая программа 2025 · Лира и Ян восстановили связь с Землёй.');
  }
  return reply('');
}
