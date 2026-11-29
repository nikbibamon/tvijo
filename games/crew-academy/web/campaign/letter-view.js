import {bus,note,state,write} from '../tvijoService.js';
import {button,element} from '../playground/boards.js';
import {evidence,letterAction,letterAwards,letterNext,letterRun,letterScenes,letterStatus} from './letter-adventure.js';

const clockLabels = ['1998 · архив','1968 · насосная','1998 · возврат','2025 · орбита'];
const cast = {
  yan:{name:'Ян',image:'./art/crew/son.webp'},
  elina:{name:'Элина',image:'./campaign/art/elina.webp'},
  lira:{name:'Лира',image:'./art/crew/daughter.webp'}
};

function link(text,href,primary=false) {
  const anchor = element('a','camp-button'+(primary?' camp-primary':''),text);
  anchor.href = href;
  return anchor;
}

function speech(actor,line) {
  const {name,image} = cast[actor];
  const quote = element('blockquote','letter-speech');
  const portrait = element('img');
  portrait.src = image;
  portrait.alt = '';
  const copy = element('div');
  copy.append(element('strong','',name),element('p','','«'+line+'»'));
  quote.append(portrait,copy);
  return quote;
}

export function mountLetter() {
  const el = id=>document.getElementById('letter-'+id);
  const root = document.getElementById('camp-letter');
  let scene = letterScenes[0], run = letterRun(state);
  let busy = false, message = '';

  async function act(input) {
    if (busy) return;
    busy = true;
    const id = scene.id;
    try {
      const changed = await write(profile=>{
        const result = letterAction(profile,id,input);
        if (result.entry) note(profile,'chronicle',result.entry);
        return result;
      });
      if (root.hidden || id!==scene.id) return;
      run = changed.run;
      message = changed.message;
      render(changed.motion,true);
    } catch {
      el('status').textContent = 'Ход не сохранился. Попробуй снова.';
    } finally { busy = false; }
  }

  const action = (text,id,primary=false)=>button(text,id,()=>act(id),'camp-button'+(primary?' camp-primary':''));
  function task(goal,...items) {
    el('goal').textContent = goal;
    el('game').replaceChildren(...items);
  }

  function pin(label, input, [x,y], actor) {
    const marker = button('',input,()=>act(input),'letter-pin');
    marker.setAttribute('aria-label',label+' на сцене');
    marker.style.setProperty('--spot-x',x+'%');
    marker.style.setProperty('--spot-y',y+'%');
    if (actor) {
      const image = element('img');
      image.src = cast[actor].image;
      image.alt = '';
      marker.append(image);
    } else marker.append(element('i'));
    marker.append(element('span','',label));
    el('spots').append(marker);
  }

  function continueStory(label) {
    const next = letterScenes.find(item=>item.id===letterNext(run));
    const travel = {'canal-1968':'На Семейных часах · 1968','return-1998':'Вернуться к архиву · 1998','voices-2025':'На Семейных часах · 2025'};
    return link(label??travel[next.id],next.play,true);
  }

  function detective(status) {
    if (status==='done') {
      task('След ведёт к насосной',speech('elina','В 1968-м насосная ещё работала. Если твои часы правда умеют туда возвращать, я иду с тобой.'),
        continueStory());
      return;
    }
    if (!run.met) {
      pin('Элина','meet',[83,62],'elina');
      task('Покажи Элине письмо',speech('yan','Часы привели меня сюда. У конверта есть печать, но нет даты.'),
        action('Показать письмо Элине','meet',true));
      return;
    }
    const notes = element('ul','letter-evidence');
    notes.setAttribute('aria-label','Блокнот улик');
    for (const clue of evidence) {
      const item = element('li');
      if (run.clues.includes(clue.id)) {
        item.append(element('strong','',clue.name),element('p','',clue.detail));
      } else {
        pin(clue.name,clue.id,clue.spot);
        item.append(action('Осмотреть: '+clue.name.toLowerCase(),clue.id));
      }
      notes.append(item);
    }
    if (run.clues.length<evidence.length) {
      task('Найди две улики',speech('elina','У меня в журнале собраны клейма всех мастерских. Сравни их с печатью.'),notes);
      return;
    }
    const choices = element('div','letter-choices');
    choices.setAttribute('role','group');
    choices.setAttribute('aria-label','Чья печать на письме');
    for (const [id,name] of [['tower','Часовая башня'],['cash','Касса архива'],['canal','Насосная']]) {
      choices.append(action(name,id));
    }
    task('Откуда письмо?',notes,choices);
  }

  function canalBoard(motion) {
    const board = element('div','letter-conduit');
    board.dataset.motion = motion??'';
    for (const [route,name,condition] of [
      ['high','Верхний ящик',run.sent?'Капсула на месте':'Выше следа воды'],
      ['low','Нижняя ниша','Ниже следа воды']
    ]) {
      const station = run.sent ? element('div','letter-station') : action('',route);
      station.classList.add('letter-station');
      station.dataset.route = route;
      if (!run.sent) station.setAttribute('aria-pressed',String(run.route===route));
      station.append(element('strong','',name),element('span','',condition));
      board.append(station);
    }
    const tray = element('p','letter-tray',run.sent?'Капсула в верхнем ящике':'Капсула в лотке');
    tray.append(element('i'));
    board.append(tray);
    return board;
  }

  function canal(status,motion) {
    const board = canalBoard(motion);
    if (status==='done') {
      task('Капсула осталась в сухом ящике',board,speech('yan','Теперь вернёмся в 1998-й и посмотрим, что там сохранилось.'),
        continueStory());
      return;
    }
    if (!run.surveyed) {
      pin('След воды','survey',[61,53]);
      task('Найди след подъёма воды',speech('elina','Если отправим капсулу сейчас, она останется там до нашего возвращения. Где было сухо?'),
        action('Осмотреть след воды','survey',true));
      return;
    }
    const send = action('Отправить капсулу','send',true);
    send.disabled = !run.route;
    const clear = action('Шаг назад','undo');
    clear.disabled = !run.route;
    task('Выставь стрелку пневмопочты',board,send,clear);
  }

  function archive() {
    if (!run.recovered) {
      pin('Архивный ящик','recover',[80,60]);
      task('Открой сухой ящик',speech('elina','Вот он, прямо там, где мы его оставили. Поможешь снять крышку?'),
        action('Открыть архивный ящик','recover',true));
      return;
    }
    task(letterAwards.capsule.name+' в рюкзаке',
      speech('yan','Элина, в четверг на чай? Я бы хотел снова тебя увидеть.'),
      speech('elina','Договорились. Место выберу я. А запись передай Лире, она знает, как её сохранить.'),
      link('На Семейных часах · 2025','#letter/2025',true));
  }

  function orbit() {
    if (!run.shared) {
      task('Передай капсулу Лире',speech('lira','Я сделала место для записи в архиве станции. Теперь голоса услышат и те, кто никогда не был у канала.'),
        action('Сохранить запись на станции','share',true));
      return;
    }
    task('Голоса сохранены',speech('lira','По описи конверт доставили с Земли вместе с бумагами архива. Теперь к нему добавились сами голоса.'),
      speech('yan','А Элина дописала на обороте: «Четверг остаётся в силе».'),
      link('Дальше · Два звонка','#two-tides',true),link('К карте хроник','#routes/voices-2025'),link('К Элине в 1998-й','#letter/return'));
  }

  function render(motion,restoreFocus=false) {
    const focused = document.activeElement?.dataset.control;
    const wasOnScene = el('spots').contains(document.activeElement);
    const status = letterStatus(run,scene.id);
    root.dataset.scene = scene.id;
    el('when').textContent = scene.when;
    el('image').src = scene.image;
    el('stage').dataset.motion = motion??'';
    el('summary').textContent = scene.summary;
    el('spots').replaceChildren();
    el('clock').replaceChildren(...letterScenes.map((node,i)=>{
      const travel = link(clockLabels[i],node.play);
      travel.dataset.status = letterStatus(run,node.id);
      if (node.id===scene.id) travel.setAttribute('aria-current','step');
      return travel;
    }));
    el('clock').hidden = !run.available;

    if (!run.available) {
      task('Сначала открой жилой модуль',link('К миссии «Спящий модуль»','#habitat-2025',true));
    } else if (status==='locked') {
      task('Продолжи расследование',continueStory('К доступной сцене'));
    } else if (scene.id==='archive-1998') detective(status);
    else if (scene.id==='canal-1968') canal(status,motion);
    else if (scene.id==='return-1998') archive();
    else orbit();
    el('status').textContent = message;
    if (restoreFocus && focused) {
      const actions = [...el('game').querySelectorAll('button:not([disabled]),a')];
      const spots = wasOnScene?[...el('spots').querySelectorAll('button')]:[];
      ([...spots,...actions].find(item=>item.dataset.control===focused)??actions[0])?.focus({preventScroll:true});
    }
  }

  bus.addEventListener('change',()=>{
    if (busy || root.hidden) return;
    const fresh = letterRun(state);
    if (JSON.stringify(fresh)===JSON.stringify(run)) return;
    run = fresh;
    render();
  });

  return id=>{
    scene = letterScenes.find(node=>node.id===id);
    run = letterRun(state);
    message = '';
    render('travel');
  };
}
