import {button,element} from '../playground/boards.js';
import {openPassages,sockets} from './habitat.js';

const control = (text,key,onClick,style='')=>button(text,key,onClick,'camp-button '+style);

export function habitatScenery(run,motion) {
  const scene = element('div','habitat-atmosphere');
  scene.dataset.scanned = String(run.scanned);
  scene.dataset.motion = motion??'';
  scene.dataset.result = run.result??'';
  const passage = openPassages(run);
  scene.dataset.main = String(passage.main);
  scene.dataset.lamp = String(run.socket==='lamp');
  const plane = element('img','habitat-plane');
  plane.src = './art/crew/plane.webp';
  plane.alt = '';
  scene.append(element('i','habitat-glow main'),element('i','habitat-glow service'),plane);
  return scene;
}

function gate(name,open,badge) {
  const row = element('div','habitat-gate');
  row.dataset.open = String(open);
  const symbol = element('div','habitat-iris');
  symbol.setAttribute('aria-hidden','true');
  symbol.append(element('i'),element('i'));
  const title = element('div');
  title.append(element('strong','',name),element('span','',badge));
  row.append(symbol,title);
  return row;
}

export function habitatRoutes(run,motion) {
  const passages = openPassages(run);
  const board = element('div','habitat-passages');
  board.dataset.motion = motion??'';
  board.setAttribute('role','group');
  board.setAttribute('aria-label','Проходы к жилому модулю');
  const service = passages.service?'Открыт · свет есть':run.latched?'Люк открыт · темно':'Люк закрыт';
  board.append(gate('Главный шлюз',passages.main,passages.main?'Открыт':'Закрыт'),
    gate('Сервисный коридор',passages.service,service));
  return board;
}

function batteryRail(run,act) {
  const rail = element('div','habitat-sockets');
  rail.setAttribute('role','group');
  rail.setAttribute('aria-label','Куда поставить аккумулятор');
  for (const {id,name,detail} of sockets) {
    const option = control('',id,()=>act(id),'habitat-socket');
    option.setAttribute('aria-label',name);
    option.setAttribute('aria-description',detail);
    option.setAttribute('aria-pressed',String(run.socket===id));
    const plug = element('i','habitat-plug');
    plug.setAttribute('aria-hidden','true');
    option.append(plug,element('span','',name));
    rail.append(option);
  }
  return rail;
}

function nextHint(run) {
  if (run.socket==='main') return 'Главный шлюз открыт. Можно войти, пока аккумулятор в приводе.';
  if (openPassages(run).service) return 'Сервисный люк открыт и проход освещён. Через него можно войти.';
  if (run.latched) return 'Защёлка держит люк без питания. Перенеси аккумулятор к свету.';
  return 'Привод сразу откроет главный шлюз. Для обхода сначала подай питание на замок люка.';
}

export function habitatPuzzle(run,act,motion,showHint) {
  if (!run.scanned) {
    return ['Проверь люк Самолётиком',control('Проверить люк','scan',()=>act('scan'),'camp-primary')];
  }

  const passages = openPassages(run);
  const readout = element('div','habitat-lira');
  const portrait = element('img');
  portrait.src = './art/crew/daughter.webp';
  portrait.alt = '';
  const observation = element('div');
  observation.append(element('strong','','Лира'),element('p','','«Приводу шлюза нужно питание. Защёлка сервисного люка держится сама. За люком темно».'));
  readout.append(portrait,observation);
  const active = sockets.find(({id})=>run.socket===id);
  const battery = element('p','habitat-battery',active?'Аккумулятор подключён · '+active.name:'Один аккумулятор на стойке');
  const tools = element('div','habitat-tools');
  const undo = control('Шаг назад','undo',()=>act('undo'));
  const reset = control('Сбросить схему','reset',()=>act('reset'));
  undo.disabled = !run.previous;
  reset.disabled = run.socket==='rack' && !run.latched;
  tools.append(undo,reset,control('Подсказка','hint',()=>showHint(nextHint(run))));
  let enter = null;
  if (passages.main) enter = control('Войти через главный шлюз','enter-main',()=>act('enter-main'),'camp-primary');
  if (passages.service) enter = control('Войти по сервисному коридору','enter-service',()=>act('enter-service'),'camp-primary');
  return [enter?'Пройди в жилой модуль':'Реши, куда Ян подаст питание',
    habitatRoutes(run,motion),enter,battery,batteryRail(run,act),readout,tools];
}
