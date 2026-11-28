import {bus,note,state,write} from '../tvijoService.js';
import {button,element,showBoard} from '../playground/boards.js';
import {wire} from '../playground/wire.js';
import {calls,canLaunch,canOpenFamily,engine,familyPaths,familySceneStatus,pathAction} from './family-paths.js';
import {relayAwards} from './family-relay.js';
import {habitatAwards} from './habitat.js';
import {habitatPuzzle,habitatRoutes,habitatScenery} from './habitat-view.js';
import {sceneById} from './chronicle-routes.js';
import {echoMap,stationConsole,workshopFlight} from './relay-view.js';

const el = id=>document.getElementById('path-'+id);
const control = (label,key,act,style='')=>button(label,key,act,'camp-button '+style);
const link = (href,label,style='')=>{
  const anchor = element('a','camp-button '+style,label);
  anchor.href = href;
  return anchor;
};
const levels = ['тихий','средний','сильный'];
const positions = {'-2':'2 деления вверх','-1':'1 деление вверх',0:'на линии',1:'1 деление вниз',2:'2 деления вниз'};
const directions = {ArrowUp:'up',ArrowDown:'down',ArrowRight:'ahead'};
const flightDirections = {...directions,ArrowRight:'right',ArrowLeft:'left'};
const homes = {
  'selena-home':{
    actor:'Селена',title:'Вечер у приёмника',action:'Открыть тетрадь',
    line:'Один и тот же сигнал идёт до двух антенн разное время. Отметь на карте, где сходятся оба замера.',
    first:'lira',next:'lira-relay',firstLabel:'К заданию с позывным',nextLabel:'К карте эха'
  },
  'orian-home':{
    actor:'Ориан',title:'Фонарь после ужина',action:'Приготовить фонарь',
    line:'Я подержу фонарь у настила. Попроси Самолётика заглянуть за решётку, там два переключателя.',
    first:'yan',next:'yan-duct',firstLabel:'К сборке модуля тяги',nextLabel:'К воздушному обходу'
  }
};

function wave(values) {
  const trace = element('span','path-wave');
  trace.setAttribute('aria-hidden','true');
  for (const level of values) {
    const bar = element('i');
    bar.style.setProperty('--strength',level);
    trace.append(bar);
  }
  return trace;
}
const callLabel = values=>values.map(level=>levels[level-1]).join(', ');

function dockingBoard(dock, before) {
  const board = element('div','path-dock');
  board.dataset.result = dock.result;
  board.setAttribute('role','img');
  board.setAttribute('aria-label','Капсула · '+positions[dock.drift]+', расстояние '+dock.distance+', скорость '+dock.speed);
  const ring = element('i','path-ring');
  const craft = element('i','path-capsule');
  const x = 87-dock.distance*11;
  const y = 50+dock.drift*15;
  craft.style.left = x+'%';
  craft.style.top = y+'%';
  if (before && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    craft.animate([{left:(87-before.distance*11)+'%',top:(50+before.drift*15)+'%'},{left:x+'%',top:y+'%'}],
      {duration:250,easing:'ease-out'});
  }
  board.append(ring,craft);
  return board;
}

export function mountFamilyPaths() {
  const root = document.getElementById('camp-paths');
  const gameplay = el('game');
  let mode = 'family', run = familyPaths(state.familyPaths);
  let busy = false, message = '';

  async function act(type,payload={}) {
    if (busy) return;
    busy = true;
    const before = run.dock;
    const view = mode;
    try {
      const changed = await write(profile=>{
        const result = pathAction(profile,{type,...payload});
        if (result.entry) note(profile,'chronicle',result.entry);
        return result;
      });
      if (view!==mode || root.hidden) return;
      run = changed.run;
      message = changed.message??'';
      render(type==='dock'?before:null,changed.motion);
    } catch {
      el('status').textContent = 'Ход не сохранился. Попробуй ещё раз.';
    } finally {busy = false;}
  }

  function setTask(text,...items) {
    el('goal').textContent = text;
    gameplay.replaceChildren(...items.filter(Boolean));
  }

  function twoHomes() {
    if (!run.opened) {
      setTask('Открой семейные истории',control('Открыть пути Лиры и Яна','open',()=>act('read'),'camp-primary'));
      return;
    }
    const paths = element('div','path-pair');
    for (const [id,name,text] of [
      ['selena-home','Лира','В семье Селены рождается Лира. Она учится слушать старый приёмник.'],
      ['orian-home','Ян','В семье Ориана рождается Ян. Он помогает в домашней мастерской.']
    ]) {
      const card = element('article','path-branch');
      card.append(element('h3','',name),element('p','',text),link('#'+id,id==='selena-home'?'В дом Селены':'В дом Ориана'));
      paths.append(card);
    }
    setTask('Выбери, с кого начать',paths,link('#routes/separation','Связи на карте'));
  }

  const relayInput = input=>act('relay',{scene:mode,input});

  function homeScene(home) {
    const {title,actor,line,action,first,next,firstLabel,nextLabel} = homes[home];
    const read = familySceneStatus(run,home)==='done';
    const firstDone = familySceneStatus(run,first)==='done';
    const speech = element('blockquote','path-dialogue');
    speech.append(element('strong','',actor),element('p','','«'+line+'»'));
    const nextAction = read ? link('#'+(firstDone?next:first),firstDone?nextLabel:firstLabel,'camp-primary')
      : control(action,'remember',()=>relayInput('remember'),'camp-primary');
    setTask(title,speech,nextAction,link('#family','К выбору дома'));
  }

  function branchLink(home, style='') {
    const {first,next,firstLabel,nextLabel} = homes[home];
    if (familySceneStatus(run,home)!=='done') {
      return link('#'+home,home==='selena-home'?'В дом Селены':'В дом Ориана',style);
    }
    if (familySceneStatus(run,first)!=='done') return link('#'+first,firstLabel,style);
    if (familySceneStatus(run,next)!=='done') return link('#'+next,nextLabel,style);
    return null;
  }

  function firstAward(title, home, otherHome) {
    const departure = canLaunch(run) && run.dock.result!=='landed';
    const own = branchLink(home,departure?'':'camp-primary');
    const other = branchLink(otherHome,departure||own?'':'camp-primary');
    const mission = departure ? link('#program','К стыковке 2025','camp-primary') :
      !own && !other ? link('#relay-2025','К связи с Землёй','camp-primary') : null;
    setTask(title,mission,own,other);
  }

  function reward(award) {
    const card = element('div','path-award');
    card.append(element('span','','Награда в рюкзаке'),element('strong','',award.name),element('p','',award.detail));
    return card;
  }

  function nextRelay(otherHome) {
    return branchLink(otherHome,'camp-primary') ??
      (run.dock.result==='landed'?link('#relay-2025','К связи с Землёй','camp-primary')
        :link('#program','К стыковке 2025','camp-primary'));
  }

  function relayStage(stage,motion) {
    const status = familySceneStatus(run,stage);
    if (stage==='lira-relay' || stage==='yan-duct') {
      const listening = stage==='lira-relay';
      if (status==='locked') {
        setTask('Пройди семейный маршрут',branchLink(listening?'selena-home':'orian-home','camp-primary'));
      } else if (status==='done') {
        setTask(listening?'Ретранслятор найден':'Каналы проверены',reward(listening?relayAwards.fix:relayAwards.ducts),
          nextRelay(listening?'orian-home':'selena-home'),link('#routes/'+stage,'К карте хроник'));
      } else if (listening) setTask(...echoMap(run.relay,relayInput));
      else setTask(...workshopFlight(run.relay.plane,relayInput,motion,hint=>{el('status').textContent = hint;}));
      return;
    }
    if (status==='locked') {
      setTask('Подготовься к выходу на связь',
        run.dock.result!=='landed'?link('#program','К первой стыковке','camp-primary'):null,
        branchLink('selena-home'),branchLink('orian-home'));
    } else if (status==='done') {
      setTask('Связь с Землёй восстановлена',reward(relayAwards.contact),
        link('#habitat-2025','К спящему модулю','camp-primary'),link('#routes/relay-2025','К карте программы 2025'));
    } else setTask(...stationConsole(run.relay.contact,relayInput));
  }

  function habitatStage(motion) {
    if (familySceneStatus(run,'habitat-2025')==='locked') {
      setTask('Восстанови связь с Землёй',link('#relay-2025','К связи с Землёй','camp-primary'));
      return;
    }
    const habitat = run.habitat;
    const action = input=>act('habitat',{input});
    if (!habitat.result) {
      setTask(...habitatPuzzle(habitat,action,motion,hint=>{el('status').textContent = 'Бортовой · '+hint;}));
      return;
    }
    const line = habitat.result==='service'?element('blockquote','path-dialogue'):
      element('p','path-intro','Лира и Ян входят в модуль. За иллюминатором видна Земля.');
    if (habitat.result==='service') {
      line.append(element('strong','','Запись об отключении · в рюкзаке'),
        element('p','','«Связь пропала. Я отдал питание маяку. Жилой модуль подождёт ответа Земли».'));
    }
    const replay = habitat.wins.length===1?'Попробовать другой путь':'Вернуться к схеме';
    setTask('Жилой модуль открыт',habitatRoutes(habitat,motion),reward(habitatAwards.key),line,
      link('#letter/1998','Открыть «Письмо без даты»','camp-primary'),
      link('#trace-2025','К световому следу Лиры'),control(replay,'replay',()=>action('replay')),
      link('#routes/habitat-2025','К карте программы 2025'));
  }

  function signal() {
    if (run.call===calls.length) {
      firstAward('Позывной Лиры в рюкзаке','selena-home','orian-home');
      return;
    }
    const {sample,channels} = calls[run.call];
    const ref = element('div','path-sample');
    ref.setAttribute('role','img');
    ref.setAttribute('aria-label','Образец: '+callLabel(sample));
    ref.append(element('strong','','Образец'),wave(sample));
    const list = element('div','path-signals');
    channels.forEach((values,i)=>{
      const option = control('',i,()=>act('call',{channel:i,round:run.call}),'path-signal');
      const label = 'Канал '+(i+1);
      option.setAttribute('aria-label',label+': '+callLabel(values));
      option.append(element('span','',label),wave(values));
      list.append(option);
    });
    setTask('Выбери сигнал как в образце · '+(run.call+1)+' / '+calls.length,ref,list);
  }

  function mechanics() {
    if (run.powered) {
      firstAward('Модуль тяги Яна в рюкзаке','orian-home','selena-home');
      return;
    }
    const board = showBoard('wire',engine,{rotations:run.turns},cell=>act('turn',{cell}));
    const hint = control('Подсказка','hint',()=>{
      const next = wire.hint(engine,{rotations:run.turns}).control;
      board.querySelector('[data-control="'+next+'"]')?.focus();
      el('status').textContent = 'Поверни выделенный контакт.';
    });
    setTask('Проведи питание от источника к модулю',board,hint);
  }

  function launch(before) {
    if (!canLaunch(run)) {
      setTask('До запуска нужны две находки',
        link('#lira',run.call===calls.length?'Позывной Лиры получен':'Восстановить позывной Лиры'),
        link('#yan',run.powered?'Модуль Яна получен':'Собрать модуль Яна'));
      return;
    }
    const {dock} = run;
    const board = dockingBoard(dock,before);
    if (dock.result==='landed') {
      setTask('Стыковка завершена',board,element('p','path-telemetry','Знак экипажа 2025 теперь в рюкзаке.'),
        link('#relay-2025','К связи с Землёй','camp-primary'),link('#routes/program','К карте хроник'));
      return;
    }
    const data = element('p','path-telemetry','Расстояние '+dock.distance+' · '+positions[dock.drift]+' · скорость '+dock.speed);
    if (dock.result==='retry') {
      setTask('Нужен новый заход',board,data,control('Повторить заход','reset',()=>act('dock',{input:'reset'}),'camp-primary'));
      return;
    }
    const pad = element('div','path-thrusters');
    for (const [input,text,disabled] of [
      ['up','Выше',dock.drift===-2],['down','Ниже',dock.drift===2],['brake','Затормозить',dock.speed===1]
    ]) {
      const thruster = control(text,input,()=>act('dock',{input}));
      thruster.disabled = disabled;
      pad.append(thruster);
    }
    setTask('Выйди на линию и подойди на скорости 1',board,data,pad,
      control('Импульс вперёд','ahead',()=>act('dock',{input:'ahead'}),'camp-primary'));
  }

  function render(before,motion) {
    const node = sceneById(mode==='family'?'separation':mode);
    const focused = gameplay.contains(document.activeElement)?document.activeElement.dataset.control:null;
    root.dataset.path = mode;
    el('title').textContent = mode==='family'?'Два дома':node.title;
    el('when').textContent = node.when;
    el('image').src = node.image;
    const effect = el('effect');
    effect.hidden = mode!=='habitat-2025';
    if (!effect.hidden) effect.replaceChildren(habitatScenery(run.habitat,motion));
    const portrait = el('portrait');
    portrait.hidden = !node.portrait;
    if (node.portrait) portrait.src = node.portrait;
    el('story').textContent = node.summary;
    const eligible = canOpenFamily(state);
    if (!eligible) {
      setTask('Сначала заверши «Чашу приливов»',link('#journey','К экспедиции','camp-primary'));
    } else if (!run.opened && mode!=='family') {
      setTask('Открой обе семейные истории',link('#family','Открыть «Два дома»','camp-primary'));
    } else {
      if (mode==='family') twoHomes();
      if (Object.hasOwn(homes,mode)) homeScene(mode);
      if (mode==='lira') signal();
      if (mode==='yan') mechanics();
      if (mode==='program') launch(before);
      if (['lira-relay','yan-duct','relay-2025'].includes(mode)) relayStage(mode,motion);
      if (mode==='habitat-2025') habitatStage(motion);
    }
    el('status').textContent = message;
    if (focused!==null) {
      const controls = [...gameplay.querySelectorAll('button:not([disabled]),a')];
      (controls.find(item=>item.dataset.control===focused)??controls[0])?.focus({preventScroll:true});
    }
  }

  root.addEventListener('keydown',event=>{
    if (root.hidden || familySceneStatus(run,mode)!=='ready' || event.ctrlKey || event.altKey || event.metaKey) return;
    if (mode==='program' && Object.hasOwn(directions,event.key)) {
      event.preventDefault();
      void act('dock',{input:directions[event.key]});
    } else if (mode==='yan-duct' && Object.hasOwn(flightDirections,event.key)) {
      event.preventDefault();
      void relayInput(flightDirections[event.key]);
    }
  });
  bus.addEventListener('change',()=>{
    if (busy || root.hidden) return;
    const saved = familyPaths(state.familyPaths);
    if (JSON.stringify(saved)===JSON.stringify(run)) return;
    run = saved;
    render();
  });
  return id=>{
    mode = id;
    run = familyPaths(state.familyPaths);
    message = '';
    render();
  };
}
