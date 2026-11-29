import {bus,note,state,write} from '../tvijoService.js';
import {button,element} from '../playground/boards.js';
import {gardenAction,gardenModules,gardenRoute,gardenRun,gardenStatus} from './orbital-shift.js';

const tasks = {
  scan:['Найди лоток, где мигает свет','Лира · «Воды хватает, а лампа зовёт на помощь. Какой это лоток?»'],
  supply:['Возьми кассету с ростками','Лира · «У мяты свободно гнездо. Кассета на полке у бака».'],
  carry:['Отвези кассету к мяте','Кассета на тележке. Коснись лотка со свободным гнездом.'],
  valve:['Проведи воду к фиалкам','Ян · «В нижней трубе заглушка. Верхняя ведёт обратно к корням».'],
  orders:['Оба лотка в порядке','Лампа над мятой горит ровно. У корней фиалок снова течёт вода. Ян зовёт к верстаку.'],
  bench:['Собери один модуль','Ян · «На всю смену хватит одного модуля. Выбери деталь и приложи её к подходящему креплению».'],
  installed:['Модуль установлен',''],
  service:['',''],
  help:['На что потратить свободный ход?','Лира · «Мы успели раньше. Можно собрать мяту к чаю или помочь фиалкам раскрыться».'],
  done:['Смена завершена','']
};
const trays = {mint:'Мята',violet:'Фиалки'};
const workshopPhases = ['bench','installed'];
const lastShift = ['service','help','done'];

function pipeDiagram(valve,flow) {
  const panel = element('div','garden-plumbing');
  const board = element('div','garden-pipes');
  board.setAttribute('aria-hidden','true');
  board.dataset.valve = valve;
  board.dataset.flow = String(flow);
  for (const name of ['tank','feed','upper','lower','dial','outlet','cap']) board.append(element('i',name));
  panel.append(board,element('p','',flow?'Верхняя труба · вода идёт':valve==='lower'?'Нижняя труба · заглушка':'Верхняя труба · проход свободен'));
  return panel;
}

export function mountGarden() {
  const el = id=>document.getElementById('garden-'+id);
  let active = false, story = false, workshop = false, visit = 0, busy = false;
  let rendered = '';

  function link(label,href) {
    const node = element('a','camp-button',label);
    node.href = href;
    return node;
  }

  function control(label,key,expected,style='camp-button') {
    return button(label,key,()=>act(expected,key),style);
  }

  async function act(expected,action) {
    if (!active || busy) return;
    busy = true;
    const token = visit;
    const inStory = story;
    try {
      const result = await write(profile=>{
        const update = gardenAction(profile,inStory,expected,action);
        if (update.entry) note(profile,'chronicle','Оранжерея станции · '+update.entry);
        return update;
      });
      if (!active || token!==visit) return;
      if (result.hint && expected==='valve') el('instrument').dataset.blocked = 'true';
      el('feedback').textContent = result.hint??'';
    } catch {
      if (active && token===visit) el('feedback').textContent = 'Ход не сохранился. Попробуй ещё раз.';
    } finally {
      if (token===visit) busy = false;
    }
  }

  function readings(run) {
    const {phase,module,help} = run;
    const activeTray = ['scan','carry','help'].includes(phase);
    const second = lastShift.includes(phase);
    const mintReady = second ? phase!=='service'||module==='courier' : !['scan','supply','carry'].includes(phase);
    const violetReady = second ? phase!=='service'||module==='filter' : ['orders','bench','installed'].includes(phase);
    let mint = mintReady?'Свет ровный · ростки на месте':'Свет мигает · воды хватает';
    let violet = violetReady?'Вода течёт · корни в норме':'Свет ровный · вода стоит';
    if (phase==='carry') {mint='Свободное гнездо';violet='Гнездо занято';}
    if (phase==='help') {mint='Собрать листья к чаю';violet='Опылить цветки';}
    if (help==='mint') mint='Мята собрана для экипажа';
    if (help==='violet') violet='Новые цветки раскрылись';
    const nodes = Object.entries(trays).map(([id,name])=>{
      const item = activeTray ? control('',id,phase,'garden-tray') : element('div','garden-tray');
      const mark = element('i','garden-leaf');
      mark.setAttribute('aria-hidden','true');
      item.dataset.plant = id;
      item.dataset.ready = String(id==='mint'?mintReady:violetReady);
      item.append(mark,element('strong','',name),element('span','',id==='mint'?mint:violet));
      return item;
    });
    el('readings').replaceChildren(...nodes);
  }

  function render() {
    if (!active) return;
    const locked = story && gardenStatus(state,workshop)==='locked';
    const antenna = story && gardenStatus(state)==='locked';
    const run = gardenRun(state,story);
    const key = JSON.stringify([story,workshop,locked,antenna,run]);
    if (key===rendered) return;
    rendered = key;
    const {phase,module,valve,help} = run;
    const oldFocus = el('deck').contains(document.activeElement) ? document.activeElement.dataset.control : null;
    const onBench = workshopPhases.includes(phase);
    const onSecond = lastShift.includes(phase);
    const moduleName = gardenModules[module]?.name;
    el('location').textContent = story?'Орбита Земли · 2025':'Тренировка экипажа · 2025';
    el('title').textContent = (locked?workshop:onBench)?'Мастерская орбиты':'Оранжерея станции';
    el('map').href = '#routes/'+(workshop||onBench?'orbit-workshop':'greenhouse-2025');
    el('gate').hidden = !locked;
    el('deck').hidden = locked;
    if (locked) {
      el('gate-title').textContent = antenna?'Лира ждёт сигнала':'Верстак ещё занят';
      el('gate-copy').textContent = antenna?'Проверь внешнюю антенну после тросового перехода. Тогда Лира вызовет Яна на смену.':'Сначала доставь кассету и направь воду к фиалкам.';
      el('gate-next').href = antenna?'#tether-2025':gardenRoute;
      el('gate-next').textContent = antenna?'К внешней антенне':'К заказам оранжереи';
      return;
    }
    el('feedback').textContent = '';
    const scene = el('scene');
    scene.dataset.phase = phase;
    scene.dataset.module = module??'';
    scene.dataset.help = help??'';
    el('deck').dataset.workshop = String(onBench);
    const artwork = onBench?'engine-room':'orbital-greenhouse';
    if (el('art').dataset.art!==artwork) {
      el('art').src = './campaign/art/'+artwork+'.webp';
      el('art').dataset.art = artwork;
    }
    el('art').alt = onBench?'Верстак Яна с рельсом и патрубком бака.':'Орбитальная оранжерея с кассетной полкой, мятой и фиалками.';
    el('robot').hidden = onBench;
    el('readings').hidden = onBench;
    readings(run);
    const overlay = el('overlay');
    overlay.replaceChildren();
    if (!onBench) {
      const lamp = element('i','garden-lamp');
      lamp.setAttribute('aria-hidden','true');
      overlay.append(lamp);
    }
    const spots = ['scan','carry','help'].includes(phase)?Object.entries(trays):
      phase==='supply'?[['take','Кассета']]:[];
    for (const [id,label] of spots) {
      const spot = control(label,id,phase,'garden-spot');
      spot.dataset.target = id;
      spot.tabIndex = -1;
      spot.setAttribute('aria-label',id==='take'?'Взять кассету с полки':'Выбрать лоток · '+label);
      overlay.append(spot);
    }
    if (onBench && module) {
      const part = element('div','garden-mounted');
      part.append(element('i','garden-part '+module),element('span','',moduleName));
      overlay.append(part);
    }
    if (phase==='done') {
      const harvest = element('span','garden-harvest '+help,help==='mint'?'Мята к чаю':'Фиалки цветут');
      harvest.append(element('i'));
      overlay.append(harvest);
    }
    el('slip').textContent = onBench?'Верстак Яна':onSecond?'Вторая смена':phase==='orders'?'Заказы выполнены':phase==='valve'?'Заказ 2 из 2':'Заказ 1 из 2';
    el('ticks').dataset.count = onBench||phase==='orders'||phase==='help'||phase==='done'?'2':onSecond||phase==='valve'?'1':'0';

    let [goal,line] = tasks[phase];
    if (phase==='installed') {goal = module==='courier'?'Курьер готов к выезду':'Фильтр установлен';line = gardenModules[module].detail;}
    if (phase==='service') {
      goal = module==='courier'?'Полей фиалки':'Доставь кассету к мяте';
      line = module==='courier'?'Курьер уже привёз кассету. У Яна осталось одно поручение.':'Фильтр сам пропустил воду к корням фиалок. У Яна осталось одно поручение.';
    }
    if (phase==='done') line = (help==='mint'?'Экипаж заваривает чай со свежей мятой.':'У иллюминатора раскрылись фиалки.')+' '+(story?'В рюкзаке — Знак орбитальной смены.':'Обе смены пройдены. В повторе можно собрать другой модуль.');
    el('goal').textContent = goal;
    el('line').textContent = line;

    const instrument = el('instrument');
    instrument.replaceChildren();
    delete instrument.dataset.blocked;
    const actions = [];
    const add = (label,id,primary=true)=>actions.push(control(label,id,phase,'camp-button'+(primary?' camp-primary':'')));
    if (phase==='supply') add('Взять кассету','take');
    if (phase==='carry') instrument.append(element('p','garden-cargo','Груз Робота · кассета с ростками'));
    if (phase==='valve') {
      instrument.append(pipeDiagram(valve,false));
      add('Повернуть отвод','turn',false);
      add('Пустить воду','water');
    }
    if (phase==='orders') add('Войти в мастерскую','bench');
    if (phase==='bench') {
      const choices = element('div','garden-modules');
      for (const [id,spec] of Object.entries(gardenModules)) {
        const choice = control('',id,phase,'garden-module');
        choice.setAttribute('aria-pressed',String(module===id));
        choice.append(element('i','garden-part '+id),element('strong','',spec.name),element('span','',spec.detail));
        choices.append(choice);
      }
      instrument.append(choices);
      if (module) {
        instrument.append(element('p','garden-fit',module==='courier'?'У курьера колёса. Куда его поставить?':'У фильтра круглая муфта. К чему её подключить?'));
        add('К рельсу','rail',false);
        add('К патрубку','pipe',false);
      }
    }
    if (phase==='installed') {
      instrument.append(element('p','garden-cargo','На станции · '+moduleName));
      add('Начать вторую смену','start');
    }
    if (phase==='service') {
      if (module==='filter') instrument.append(pipeDiagram('upper',true));
      else instrument.append(element('p','garden-cargo','Курьер на рельсе · кассета доставлена'));
      add(module==='courier'?'Пустить воду к фиалкам':'Отвезти кассету',module==='courier'?'water':'deliver');
    }
    if (phase==='done') {
      if (story) actions.push(link('Попробовать другую сборку в тренировке','#greenhouse'));
      else add('Сыграть ещё раз','replay');
      actions.push(link('К карте хроник','#routes/'+(story?'orbit-workshop':'greenhouse-2025')));
    }
    instrument.hidden = !instrument.childElementCount;
    el('actions').replaceChildren(...actions);
    if (oldFocus) {
      const next = [...el('deck').querySelectorAll('button:not([hidden]):not([tabindex="-1"])')].find(node=>node.dataset.control===oldFocus);
      (next??el('goal')).focus({preventScroll:true});
    }
  }
  bus.addEventListener('change',render);
  return {
    show(inStory,atBench) {story=inStory;workshop=atBench;active=true;busy=false;visit++;rendered='';render();},
    hide() {active=false;busy=false;visit++;}
  };
}
