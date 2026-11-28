import {button,element,showBoard,showControls} from '../playground/boards.js';
import {canActivate,flight} from '../playground/flight.js';
import {antennas,cells,circuit,ducts,matchesBearing,relayAwards,relayCell,sector} from './family-relay.js';

const control = (label,key,act,style='')=>button(label,key,act,'camp-button '+style);

export function echoMap(run, act) {
  const next = antennas[run.bearings];
  const readings = element('div','relay-readings');
  antennas.forEach((antenna,index)=>{
    const label = element('div','relay-reading');
    label.dataset.antenna = antenna.id;
    label.append(element('strong','',antenna.name),
      element('span','',index<run.bearings ? antenna.ticks+' такта' : 'Ожидает замера'));
    readings.append(label);
  });

  const grid = element('div','relay-grid');
  grid.setAttribute('role','group');
  grid.setAttribute('aria-label','Карта пеленгов');
  for (const cell of cells) {
    const antenna = antennas.find(item=>item.cell===cell);
    const point = next || antenna ? element('span','relay-cell',antenna?.name??sector(cell))
      : control(sector(cell),cell,()=>act(cell),'relay-cell');
    const signals = antennas.slice(0,run.bearings).filter(item=>matchesBearing(cell,item));
    point.setAttribute('aria-label',antenna ? 'Антенна «'+antenna.name+'»' :
      ['Сектор '+sector(cell),...signals.map(item=>item.name)].join(' · '));
    if (antenna) point.dataset.station = antenna.id;
    if (signals.length) {
      const marks = element('span','relay-marks');
      marks.setAttribute('aria-hidden','true');
      for (const source of signals) {
        const mark = element('i');
        mark.dataset.antenna = source.id;
        marks.append(mark);
      }
      point.append(marks);
    }
    grid.append(point);
  }
  if (!next) return ['Выбери сектор с двумя метками',readings,grid];
  const start = control('Замерить «'+next.name+'»',next.id,()=>act(next.id),'camp-primary');
  return [run.bearings===0?'Сними пеленг с западной антенны':'Сними пеленг с восточной антенны',readings,grid,start];
}

export function workshopFlight(plane, act, motion, showHint) {
  const target = canActivate(ducts,plane) ? 'Включи переключатель рядом' :
    plane.position===ducts.start && plane.lit.length===0 ? 'Лети вверх к первому переключателю' :
    plane.lit.length===0 ? 'Доберись до переключателя в люке' : 'Найди второй переключатель';
  const board = showBoard('flight',ducts,plane,act,motion);
  const controls = showControls('flight',ducts,plane,act);
  const hint = control('Подсказка','hint',()=>showHint(flight.hint(ducts,plane)?.text??''));
  return [target,board,controls,hint];
}

export function stationConsole(step,act) {
  if (step===0) {
    const choices = element('div','relay-options');
    for (const cell of [4,relayCell,7]) {
      choices.append(control('Сектор '+sector(cell),cell,()=>act(cell)));
    }
    return ['Настрой антенну станции',element('p','path-intro',relayAwards.fix.detail),choices];
  }

  const antenna = element('p','path-telemetry','Антенна · сектор '+sector(relayCell)+' · сигнал принят');
  const power = element('ol','relay-channel-list');
  circuit.forEach(({name},index)=>{
    const item = element('li','',name);
    if (step>index+1) item.dataset.connected = 'true';
    item.append(element('span','',step>index+1?'Подключён':'Ожидает питания'));
    power.append(item);
  });
  if (step>circuit.length) {
    return ['Свяжись с Землёй',antenna,power,control('Передать контрольный сигнал','send',()=>act('send'),'camp-primary')];
  }
  const choices = element('div','relay-options');
  circuit.forEach(({id,name},index)=>{
    const channel = control('Подключить '+name.toLowerCase(),id,()=>act(id));
    channel.disabled = step>index+1;
    choices.append(channel);
  });
  return ['Подключи питание антенны',antenna,power,element('p','path-intro',relayAwards.ducts.detail),choices];
}
