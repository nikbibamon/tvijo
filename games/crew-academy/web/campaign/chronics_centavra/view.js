import {note,state,write} from '../../tvijoService.js';
import {createNarrator} from '../../narration.js';
import {element} from '../../playground/boards.js';
import {beatWork,caseAwards,caseBeats,caseUnlocked,changeCase,nextBeat,observed,restoreCase,stampBeat,
  stampOrientation,stampRoute,storyRoute} from './case.js';

const art = path=>new URL(path,import.meta.url).href;
const names = {yan:'Ян',elina:'Элина',both:'Ян и Элина',rita:'Рита',ruta:'Рута',master:'Мастер',navigator:'Штурман'};
const chapterNames = ['chapter1.contract.json','chapter2.contract.json'];
const arrow = {ArrowLeft:-1,ArrowRight:1};
const courseTime = 4500;
const buoyCueTime = 1300;
const markDirection = ['справа','снизу','слева','сверху'];
const ending = {id:'return',era:'2025',title:'Архив у канала',art:'art/arch-2025.webp',
  readAloud:'Лира: «Схема и две ваши буквы сохранились. А третью метку ещё предстоит разгадать».',
  archive:{evidence:'В записи осталась ваша отметка о сухом ходе.',schedule:'В записи сохранилось старое расписание.'}};

async function loadChapters() {
  return Promise.all(chapterNames.map(async name=>{
    const response = await fetch(art(name));
    if (!response.ok) throw new Error('Cannot open '+name);
    return response.json();
  }));
}

export function mountChronis() {
  const el = id=>document.getElementById('chronis-'+id);
  const stage = el('stage'), sceneArt = el('art'), visual = el('visual'), book = el('book');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrator = createNarrator(window);
  let chapters, loading, beats, current, active = false, acting = false, stampOpen = false;
  let selection = '', effect = '', text = '', hints = 0, position = 20, tab = 'people', ticket = 0;
  let audio, frame = 0, deadline = 0, buoyCue = false, markTimer;
  const room = ()=>beats.find(beat=>beat.id===(stampOpen?stampBeat:current.save.scene))??ending;
  const cleared = beat=>beat===ending||current.save.done.includes(beat.id);
  const clueText = id=>current.known.get(id)?.label??id;

  function button(label,action,primary=false) {
    const control = element('button','camp-button'+(primary?' camp-primary':''),label);
    control.type = 'button';
    control.onclick = action;
    return control;
  }

  function link(label,url) {
    const control = element('a','camp-button',label);
    control.href = url;
    return control;
  }

  function image(path,className) {
    const img = element('img',className);
    img.src = art(path);
    img.alt = '';
    return img;
  }

  function mark(label,bottom=false) {
    const item = element('span','chronis-mark',label);
    item.toggleAttribute('data-bottom',bottom);
    visual.append(item);
  }

  function showFeedback(message) {
    text = message;
    el('feedback').textContent = message;
  }

  function primeAudio() {
    try {
      const Context = window.AudioContext||window.webkitAudioContext;
      if (!Context) return;
      audio ??= new Context();
      void audio.resume().catch(()=>{});
    } catch {}
  }

  function chime(value) {
    if (audio?.state!=='running') return;
    const notes = {bells:[440,587],request:[440],answer:[587],shift:[660,880],undo:[880,660],
      ship:[587,784],stamp:[523,659,784]};
    for (const [i,pitch] of (notes[value]??[]).entries()) {
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      const at = audio.currentTime+i*.34;
      oscillator.frequency.value = pitch;
      gain.gain.setValueAtTime(.001,at);
      gain.gain.exponentialRampToValueAtTime(.07,at+.012);
      gain.gain.exponentialRampToValueAtTime(.001,at+.23);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(at);
      oscillator.stop(at+.24);
    }
  }

  function move(x) {
    position = Math.max(8,Math.min(92,x));
    const actor = sceneArt.querySelector('[data-player]');
    actor?.style.setProperty('--position',position+'%');
    actor?.setAttribute('data-walk','');
    window.setTimeout(()=>actor?.removeAttribute('data-walk'),350);
  }

  function stopClock() {
    cancelAnimationFrame(frame);
    frame = 0;
    deadline = 0;
    buoyCue = false;
  }

  function tick(now) {
    if (!deadline) return;
    const left = Math.max(0,deadline-now);
    if (!buoyCue&&left<courseTime-buoyCueTime) {
      buoyCue = true;
      visual.querySelector('.chronis-buoys')?.removeAttribute('data-unmarked');
      const path = el('actions').querySelector('[data-path]');
      if (path&&!path.classList.contains('camp-primary')) {
        path.classList.add('camp-primary');
        path.textContent += ' · проход';
      }
    }
    const progress = el('clock');
    if (progress) progress.value = left;
    if (left>0) frame = requestAnimationFrame(tick);
    else {
      stopClock();
      showFeedback('Шлюпка ждёт у последнего буя. Можно отчалить снова.');
      render();
    }
  }

  function sail() {
    stopClock();
    deadline = performance.now()+courseTime;
    showFeedback('');
    render();
    frame = requestAnimationFrame(tick);
  }

  function pause() {
    if (!deadline) return;
    stopClock();
    if (active&&current) {
      showFeedback('Шлюпка у последнего пройденного буя.');
      render();
    }
  }

  async function act(type,value,point) {
    if (!active||acting||!current) return;
    const id = room().id;
    const attempt = ticket;
    const keepStage = stampOpen&&document.activeElement===stage;
    acting = true;
    primeAudio();
    if (point&&Math.abs(point[0]-position)>1) {
      move(point[0]);
      if (!reduced.matches) await new Promise(resolve=>window.setTimeout(resolve,350));
    }
    if (!active||attempt!==ticket) {acting = false;return;}
    try {
      const result = await write(profile=>{
        if (!caseUnlocked(profile)) return null;
        const action = changeCase(beats,profile.chronicsCentavra,{type,value,item:selection,id:type==='go'?value:id});
        if (action.changed) profile.chronicsCentavra = action.save;
        if (action.completed) {
          const done = beats.find(beat=>beat.id===action.completed);
          note(profile,'chronicle','Два звонка · '+done.title+'. '+done.delta);
        }
        return action;
      });
      if (!result||!active||attempt!==ticket) return;
      if (type!=='card') stopClock();
      if (type==='go') {
        position = 20;
        hints = 0;
        narrator.stop();
      }
      if (result.changed) selection = '';
      effect = result.effect??'';
      current = restoreCase(beats,result.save);
      showFeedback(result.text);
      chime(effect);
      render();
      if (type==='go'||keepStage) stage.focus({preventScroll:true});
      else {
        const actions = el('actions');
        const retry = stampOpen&&result.wrong&&actions.querySelector('[data-apply-stamp]');
        (retry||actions.querySelector('button:not(:disabled),a'))?.focus({preventScroll:true});
      }
    } catch {
      showFeedback('Сохранение недоступно. Попробуй действие ещё раз.');
    } finally {acting = false;}
  }

  function figure(name,era,x,isPlayer) {
    const actor = image('art/'+name+'-'+era+'.webp','chronis-actor');
    actor.style.setProperty('--position',x+'%');
    actor.toggleAttribute('data-player',isPlayer);
    return actor;
  }

  function renderPlan(progress,done) {
    const map = element('div','chronis-map');
    map.append(element('i','map-arch'));
    for (const [key,title] of [['left','Ниша'],['wet','Ниже воды'],['upper','Лестница']]) {
      const tag = element('span','map-tag',title);
      tag.dataset.place = key;
      map.append(tag);
    }
    visual.append(map);
    const slots = element('div','chronis-slots');
    for (const [i,label] of [done?'Оттиск арки':progress.cards[0]&&clueText(progress.cards[0]),
      done?'Синяя риска воды':progress.cards[1]&&clueText(progress.cards[1]),done?'Сухой ход найден':'Вывод'].entries()) {
      const field = element('span','',label||(i===0?'Улика 1':'Улика 2'));
      field.toggleAttribute('data-filled',done||(i<2&&Boolean(label)));
      slots.append(field);
    }
    visual.append(slots);
  }

  function renderBuoys(step,progress,done) {
    const field = element('div','chronis-buoys');
    const show = current.save.mode==='guided'||current.save.gear==='chart'||hints>0||buoyCue;
    field.toggleAttribute('data-unmarked',!show&&!done);
    const options = step?.choices??[];
    for (const i of [0,1,2]) {
      const lane = element('i');
      lane.toggleAttribute('data-open',done||options[i]?.correct===true);
      field.append(lane);
    }
    const boat = element('div','chronis-boat');
    boat.style.setProperty('--lane',[50,50,17,83][done?3:progress.step]+'%');
    field.append(boat);
    visual.append(field);
    mark('Буи · '+(done?3:progress.step)+' из 3',true);
  }

  function renderPlate() {
    const plate = element('div','chronis-plate');
    plate.setAttribute('aria-label','Плита со схемой, инициалами Я и Э и третьей меткой');
    plate.append(element('span','chronis-route-signs','≋  ⟁  ⍆'),
      element('span','chronis-initials','Я · Э'),element('span','chronis-third-mark','◇'));
    visual.append(plate);
  }

  function renderStamp(beat,progress,done) {
    const tray = element('div','chronis-stamp');
    tray.toggleAttribute('data-matched',done);
    const angle = done?0:stampOrientation(beat.steps[0],progress);
    for (const [title,turn] of [['Снимок',0],['Оттиск',angle]]) {
      const card = element('div','chronis-stamp-card');
      const face = element('div','chronis-stamp-face');
      face.setAttribute('role','img');
      face.setAttribute('aria-label',title+': точки '+(turn%2?'одна над другой':'рядом')+', риска '+markDirection[turn]);
      face.toggleAttribute('data-rubbing',title==='Оттиск');
      face.style.setProperty('--stamp-angle',turn*90+'deg');
      face.append(element('i','chronis-stamp-dot'),element('i','chronis-stamp-dot'),
        element('i','chronis-stamp-notch'));
      const label = element('span','',title);
      label.setAttribute('aria-hidden','true');
      card.append(face,label);
      tray.append(card);
    }
    visual.append(tray);
  }

  function renderStage(beat,step,progress,done) {
    stage.setAttribute('aria-label',beat.title+', '+beat.era+' год');
    stage.toggleAttribute('data-stamp',beat.id===stampBeat);
    const base = image(beat.art,'chronis-background');
    const background = [base];
    if (beat.id==='b8_table'&&(progress.step>0||done)) background.push(image('art/arch-1716.webp','chronis-past'));
    const actor = (step?.actor??beat.action?.actor)==='elina'?'elina':'yan';
    if (beat.id!=='i3_boat'&&beat.id!=='b5_workshop'&&beat.id!==stampBeat&&beat!==ending) {
      background.push(figure(actor==='yan'?'elina':'yan',beat.era,42,false),figure(actor,beat.era,position,true));
    }
    sceneArt.replaceChildren(...background);
    visual.replaceChildren();
    visual.dataset.effect = effect;
    const year = beat.id==='b8_table'&&(progress.step>0||done)?'2025 → 1716':beat.era;
    mark(beat.id===stampBeat?'Архив · '+year:year+' · '+beat.title);
    if (beat.id===stampBeat) renderStamp(beat,progress,done);
    if (beat.id==='i1_harbor'&&current.save.done.includes(stampBeat)) mark('Правая риска → настил Руты',true);
    if (beat.id==='b1_archive'&&(progress.step>0||done)) mark('●  ● · Два звонка',true);
    if (beat.id==='b4_embankment'&&(progress.step>0||done)) {
      const waterMark = element('div','chronis-water-mark');
      waterMark.append(element('span','chronis-stone-line','Камень'),element('span','chronis-water-line','Вода'));
      visual.append(waterMark);
    }
    if (beat.id==='b5_workshop') renderPlan(progress,done);
    if (beat.id==='b6_pump') {
      const gate = element('div','chronis-gate');
      gate.toggleAttribute('data-open',done);
      visual.append(gate);
    }
    if (beat.id==='b7_niche'&&(progress.step>0||done)) {
      const rings = element('div','chronis-dials');
      for (let i=0;i<3;i++) {
        const ring = element('i');
        ring.style.setProperty('--edge',9+12*i+'%');
        ring.toggleAttribute('data-set',done||progress.step>i+1);
        rings.append(ring);
      }
      visual.append(rings);
      if (done) mark('Лоцманский диск · 1716',true);
    }
    if (beat.id==='i2_forge'&&(progress.step||done)) mark(done?'Три насечки совпали · диск отлит':'Тент закреплён · глина сухая',true);
    if (beat.id==='i3_boat') renderBuoys(step,progress,done);
    if (beat.id==='i5_grotto'&&(progress.step>0||done)) mark(done?'●  ● · Запрос и ответ':'● · Запрос со шхуны',true);
    if (beat.id==='i7_light'&&(progress.step>=2||done)) visual.append(element('div','chronis-beam'));
    if (beat.id==='i7_light'&&done) {
      visual.append(element('div','chronis-schooner'));
      mark('«Медная чайка» прошла рифы',true);
    }
    if (beat===ending||beat.id==='i8_plate'&&done) renderPlate();
    if (beat===ending) mark('Схема на плите · Ян, Элина и третья метка',true);
    const pin = el('pin');
    pin.hidden = !step||Boolean(step.choices)||step.type==='deduction'||step.type==='stamp';
    if (!pin.hidden) {
      pin.style.setProperty('--x',step.point[0]+'%');
      pin.style.setProperty('--y',step.point[1]+'%');
      pin.toggleAttribute('data-guide',current.save.mode==='guided');
      pin.textContent = step.item?'◇':'✦';
      pin.setAttribute('aria-label',step.label);
      pin.onclick = ()=>void act('act',undefined,step.point);
    }
  }

  function renderActions(beat,step,progress,done,next) {
    const actions = el('actions');
    actions.replaceChildren();
    if (beat.id===stampBeat) {
      if (done) actions.append(link('Вернуться к делу',storyRoute));
      else {
        const apply = button(step.label,()=>void act('act'),true);
        apply.setAttribute('data-apply-stamp','');
        actions.append(button('Повернуть на ¼ оборота',()=>void act('turn')),apply,
          link('Вернуться к делу',storyRoute));
      }
      return;
    }
    if (done) {
      const title = next?'Дальше · '+next.title:'Вернуться в архив 2025';
      if (beat===ending) actions.append(link('К карте хроник','#routes/two-tides-island'));
      else actions.append(button(title,()=>void act('go',next?.id??'return'),true));
      return;
    }
    if (step.type==='buoy'&&current.save.mode==='explore'&&!deadline) {
      actions.append(button(progress.step?'Отчалить от буя':'Отчалить',sail,true));
      return;
    }
    const action = value=>void act('act',value,step.type==='buoy'||step.type==='deduction'?null:step.point);
    if (step.item) {
      const item = button('Выбрать · '+clueText(step.item),()=>{
        selection = selection===step.item?'':step.item;
        render();
        el('actions').querySelector('button')?.focus({preventScroll:true});
      });
      item.setAttribute('aria-pressed',String(selection===step.item));
      actions.append(item);
    }
    if (step.type==='deduction') {
      for (const id of beat.requires) {
        const card = button('Приложить · '+clueText(id),()=>void act('card',id));
        card.disabled = progress.cards.includes(id);
        actions.append(card);
      }
    }
    const choices = step.type==='deduction'?beat.deduction.options:step.choices;
    if (choices) {
      for (const option of choices) {
        const buoyPath = step.type==='buoy'&&option.correct;
        const marked = buoyPath&&(current.save.mode==='guided'||current.save.gear==='chart'||hints>0||buoyCue);
        const control = button(option.label+(marked?' · проход':''),()=>action(option.id),marked);
        control.toggleAttribute('data-path',buoyPath);
        control.disabled = step.type==='deduction'&&progress.cards.length!==beat.deduction.slots;
        actions.append(control);
      }
    } else {
      const control = button(step.label,()=>action(undefined),true);
      control.disabled = Boolean(step.item&&selection!==step.item);
      actions.append(control);
    }
    if (step.type==='buoy'&&deadline) {
      const clock = element('progress','chronis-clock');
      clock.id = 'chronis-clock';
      clock.max = courseTime;
      clock.value = Math.max(0,deadline-performance.now());
      clock.setAttribute('aria-label','Время до буя');
      actions.append(clock,button('Пауза',pause));
    }
  }

  function render() {
    if (!active||!current) return;
    const beat = room(), done = cleared(beat), progress = beatWork(current.save,beat.id);
    const step = done?null:beat.steps[progress.step];
    const next = done&&beat!==ending?nextBeat(beats,current,beat.id):null;
    const latest = beats.find(node=>node.id===current.save.last)?.clues.at(-1)?.label;
    const hasStamp = current.save.done.includes(stampBeat);
    el('era').textContent = beat.era==='1716'?'Остров двух приливов · 1716':'Северный канал · 2025';
    el('where').textContent = beat.title;
    el('found').textContent = latest??'Запись Лиры';
    el('next').textContent = done?(stampOpen?'Штамп в рюкзаке':beat===ending?'Схема в рюкзаке':
      next?.title??'Вернуться с острова'):step.goal??beat.goal;
    el('speaker').textContent = done?beat.readAloud.split(':',1)[0]:names[step.speaker??beat.speaker??step.actor??beat.action?.actor]??'Ян и Элина';
    let line = done?beat.readAloud:step.line??beat.intro??step.goal??beat.goal;
    if (beat===ending) line += ' '+beat.archive[current.save.archive];
    if (!done&&beat.id==='i1_harbor'&&progress.step===0) line = current.save.archive==='evidence'
      ?'Элина: «В архиве теперь отмечено, что ход был сухим. Проверим его в прошлом».'
      :'Элина: «По журналу рейс был закрыт. Послушаем, что расскажут на причале».';
    if (hasStamp&&beat.id==='i1_harbor')
      line += ' Элина: «Правая риска со снимка ведёт к настилу Руты. Она здесь».';
    if (hasStamp&&beat===ending) line += ' На снимке отметили, с какой стороны подходили к настилу Руты.';
    el('line').textContent = line;
    renderStage(beat,step,progress,done);
    renderActions(beat,step,progress,done,next);
    if (!hasStamp&&['b7_niche','b8_table','return'].includes(beat.id)&&
      observed(beats.find(node=>node.id===stampBeat),current.known))
      el('actions').append(link('Проверить оттиск · Штамп двух эпох',stampRoute));
    const helpers = el('helpers');
    helpers.replaceChildren(button('Прочитать реплику',()=>narrator.say(line)));
    if (done) return;
    helpers.append(button('Показать цель',()=>{
      const actions = el('actions');
      stage.removeAttribute('data-show');
      actions.removeAttribute('data-show');
      const target = el('pin').hidden&&!stampOpen?actions:stage;
      target.setAttribute('data-show','');
      clearTimeout(markTimer);
      markTimer = window.setTimeout(()=>target.removeAttribute('data-show'),2200);
    }),button('Подсказка',()=>{
      const tip = beat.hints[Math.min(hints,beat.hints.length-1)];
      hints++;
      showFeedback(tip);
      if (step.type==='buoy') render();
    }));
    if (progress.step||progress.cards.length||progress.turns) helpers.append(button('Часы · шаг назад',()=>void act('undo')));
    if (step.type==='buoy') helpers.append(button(current.save.mode==='guided'?'Включить отсчёт':'Спокойный темп',()=>{
      void act('mode',current.save.mode==='guided'?'explore':'guided');
    }));
  }

  function renderBook() {
    const body = el('book-body'), items = element('ul');
    for (const control of el('book-tabs').querySelectorAll('button'))
      control.setAttribute('aria-pressed',String(control.dataset.tab===tab));
    if (tab==='people') {
      for (const person of new Set(beats.filter(beat=>observed(beat,current.known)).map(beat=>beat.person).filter(Boolean)))
        items.append(element('li','',person));
    } else if (tab==='places') {
      for (const beat of beats.filter(beat=>observed(beat,current.known))) {
        const row = element('li');
        const title = beat.title+' · '+beat.era;
        if (beat.id===stampBeat) {
          const entry = link(title,stampRoute);
          entry.onclick = ()=>book.close();
          row.append(entry);
        } else row.append(button(title,()=>{book.close();void act('go',beat.id);}));
        items.append(row);
      }
    } else {
      for (const clue of current.known.values()) items.append(element('li','',clue.label+' — '+clue.proves));
      if (current.known.has('island_signs')) {
        for (const sign of chapters[1].signs) items.append(element('li','',sign.glyph+' · '+sign.name));
      }
    }
    body.replaceChildren(items.children.length?items:element('p','','Здесь появятся находки по ходу расследования.'));
  }

  el('book-open').onclick = ()=>{
    pause();
    renderBook();
    book.showModal();
  };
  el('book-tabs').onclick = event=>{
    const selected = event.target.closest('button')?.dataset.tab;
    if (selected) {tab = selected;renderBook();}
  };
  stage.onclick = event=>{
    if (stampOpen||event.target.closest('button')||acting||!current) return;
    const box = stage.getBoundingClientRect();
    if (event.clientY>box.top+box.height*.73) move((event.clientX-box.left)/box.width*100);
  };
  stage.onkeydown = event=>{
    if (!Object.hasOwn(arrow,event.key)||acting||event.target!==stage) return;
    event.preventDefault();
    if (stampOpen) void act(event.key==='ArrowRight'?'turn':'undo');
    else move(position+arrow[event.key]*8);
  };
  document.addEventListener('visibilitychange',()=>{if (document.hidden) pause();});
  window.addEventListener('pagehide',stopClock);

  return {
    async show(stamp=false) {
      active = true;
      stampOpen = stamp;
      const attempt = ++ticket;
      el('title').textContent = stamp?caseAwards.stamp.name:'Два звонка';
      el('state').hidden = false;
      el('play').hidden = true;
      el('book-open').hidden = true;
      if (!caseUnlocked(state)) {
        el('state').replaceChildren('Лира откроет дело после передачи «Капсулы голосов». ',
          link('К «Письму без даты»','#routes/voices-2025'));
        return;
      }
      el('state').textContent = 'Загружаем дело…';
      try {
        loading ??= loadChapters();
        chapters = await loading;
        if (!active||attempt!==ticket) return;
        beats ??= caseBeats(chapters);
        current = restoreCase(beats,state.chronicsCentavra);
        if (stamp&&!observed(room(),current.known)) {
          el('state').replaceChildren('Элина откроет снимок, когда вы найдёте оттиск арки и лоцманский диск. ',
            link('Продолжить дело',storyRoute));
          return;
        }
        selection = effect = '';
        hints = 0;
        position = 20;
        showFeedback('');
        el('state').hidden = true;
        el('play').hidden = false;
        el('book-open').hidden = stamp;
        render();
      } catch {
        loading = null;
        if (active&&attempt===ticket) el('state').replaceChildren('Сцены не загрузились. ',
          button('Повторить',()=>void this.show(stamp)));
      }
    },
    hide() {
      active = false;
      ticket++;
      stopClock();
      narrator.stop();
      if (book.open) book.close();
    },
    pause
  };
}
