import {bus,note,state,write} from '../tvijoService.js';
import {button,element,showBoard} from '../playground/boards.js';
import {wire} from '../playground/wire.js';
import {calls,canLaunch,canOpenFamily,engine,familyPaths,pathAction} from './family-paths.js';
import {sceneById} from './chronicle-routes.js';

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
      render(type==='dock'?before:null);
    } catch {
      el('status').textContent = 'Ход не сохранился. Попробуй ещё раз.';
    } finally {busy = false;}
  }

  function setTask(text,...items) {
    el('goal').textContent = text;
    gameplay.replaceChildren(...items);
  }

  function twoHomes() {
    const intro = element('p','path-intro','После экспедиции Ориан и Селена расстаются. Оба вступают в новые браки. У каждого дома появляются свои семейные истории.');
    if (!run.opened) {
      setTask('Два дома',intro,control('Открыть пути Лиры и Яна','open',()=>act('read'),'camp-primary'));
      return;
    }
    const paths = element('div','path-pair');
    for (const [id,name,text] of [
      ['lira','Лира','В семье Селены рождается Лира. Её первое увлечение — сигналы из старых тетрадей.'],
      ['yan','Ян','В семье Ориана рождается Ян. Он начинает с починки пульта в отцовской мастерской.']
    ]) {
      const card = element('article','path-branch');
      card.append(element('h3','',name),element('p','',text),link('#'+id,'Играть за '+(id==='lira'?'Лиру':'Яна')));
      paths.append(card);
    }
    setTask('Выбери, с кого начать',paths,link('#routes/separation','Связи на карте'));
  }

  function signal() {
    if (run.call===calls.length) {
      setTask('Позывной Лиры в рюкзаке',link(canLaunch(run)?'#program':'#yan',canLaunch(run)?'К стыковке 2025':'К заданию Яна','camp-primary'));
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
      setTask('Модуль тяги Яна в рюкзаке',link(canLaunch(run)?'#program':'#lira',canLaunch(run)?'К стыковке 2025':'К заданию Лиры','camp-primary'));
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
        link('#routes/program','К карте хроник','camp-primary'));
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

  function render(before) {
    const node = sceneById(mode==='family'?'separation':mode);
    const focused = gameplay.contains(document.activeElement)?document.activeElement.dataset.control:null;
    el('title').textContent = mode==='family'?'Два дома':node.title;
    el('when').textContent = node.when;
    el('image').src = node.image;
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
      if (mode==='lira') signal();
      if (mode==='yan') mechanics();
      if (mode==='program') launch(before);
    }
    el('status').textContent = message;
    if (focused!==null) {
      const controls = [...gameplay.querySelectorAll('button:not([disabled]),a')];
      (controls.find(item=>item.dataset.control===focused)??controls[0])?.focus({preventScroll:true});
    }
  }

  root.addEventListener('keydown',event=>{
    if (root.hidden || mode!=='program' || !canLaunch(run) ||
      !Object.hasOwn(directions,event.key) || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    void act('dock',{input:directions[event.key]});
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
