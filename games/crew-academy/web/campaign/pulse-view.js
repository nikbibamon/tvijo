import {bus,note,state,write} from '../tvijoService.js';
import {element} from '../playground/boards.js';
import {newPulseRound,pulseArenas,pulseBests,pulseElapsed,pulseExitOpen,pulseMove,pulsePlace,pulseTick,restorePulse} from './pulse-run.js';
import {newPulseWaves,pulseWaveMove,pulseWaveRecord,pulseWaveTick,restorePulseWaves,waveGoal,waveRange,waveRoom} from './pulse-waves.js';

const keys = {ArrowUp:'up',KeyW:'up',ArrowLeft:'left',KeyA:'left',ArrowDown:'down',KeyS:'down',ArrowRight:'right',KeyD:'right'};
const sectors = ['dock','reserve'];
const seconds = new Intl.NumberFormat('ru',{minimumFractionDigits:1,maximumFractionDigits:1});
const time = ms=>seconds.format(ms/1000)+' с';
const moveDelay = 145;

function improve(record,round) {
  return {score:Math.max(record.score,round.score),kills:Math.max(record.kills,round.kills),
    wave:Math.max(record.wave,round.number)};
}

export function mountPulse() {
  const el = id=>document.getElementById('pulse-'+id);
  const board = el('board');
  const entries = [...el('sectors').querySelectorAll('[data-sector]')];
  const pad = [...el('pad').querySelectorAll('button')];
  const held = new Map();
  const training = restorePulse(state.pulseRun);
  const arena = restorePulseWaves(state.pulseWaves);
  let mode = 'waves', active = false, paused = true, frame = 0, tickAt = 0, moveAt = 0, saveAt = 0;
  let tiles = [];
  const waves = ()=>mode==='waves';
  const run = ()=>waves()?arena:training;
  const room = ()=>waves()?waveRoom:pulseArenas[training.index];
  const playing = ()=>active && !paused && run().round.phase==='play';

  function save() {
    const snapshot = structuredClone(run().round);
    const sector = training.index;
    const combat = waves();
    const finish = !combat&&snapshot.phase==='won'?pulseElapsed(room(),snapshot):null;
    saveAt = performance.now();
    if (combat) arena.best = improve(arena.best,snapshot);
    if (finish!==null) training.best[sector] = Math.min(training.best[sector]??Infinity,finish);
    void write(profile=>{
      if (combat) {
        const previous = pulseWaveRecord(profile.pulseWaves);
        const best = improve(previous,snapshot);
        if (best.kills>=waveGoal && previous.kills<waveGoal)
          note(profile,'chronicle','Импульсный отсек · Робот отключил '+waveGoal+' дронов и выполнил норматив арены.');
        profile.pulseWaves = {v:1,best,round:snapshot};
      } else {
        const scores = pulseBests(profile.pulseRun);
        if (finish!==null) {
          if (scores[sector]===null)
            note(profile,'chronicle','Импульсный отсек · '+pulseArenas[sector].name+' пройден за '+time(finish)+'.');
          scores[sector] = Math.min(scores[sector]??Infinity,finish);
        }
        profile.pulseRun = {v:1,index:sector,best:scores,round:snapshot};
      }
    }).catch(()=>describe('Результат не сохранился. Можно повторить попытку.'));
  }

  function describe(text) {
    el('status').textContent = text;
  }

  function paint() {
    const layout = room(), {round} = run();
    if (tiles.length!==layout.tiles.length) {
      tiles = layout.tiles.map(()=>element('i','pulse-tile'));
      board.replaceChildren(...tiles);
    }
    board.style.setProperty('--pulse-columns',layout.width);
    board.setAttribute('aria-label',layout.name+'. Робот: ряд '+(Math.floor(round.pos/layout.width)+1)+
      ', колонка '+(round.pos%layout.width+1)+'.');
    const drones = new Map(round.drones?.map(drone=>[drone.pos,drone.kind]));
    for (const [cell,tile] of layout.tiles.entries()) {
      const field = tiles[cell];
      const panel = (tile==='+'||tile==='K')&&!round.cleared.includes(cell);
      const item = layout.pickups.includes(cell)&&!round.collected.includes(cell);
      field.dataset.tile = tile==='#'?'wall':tile==='G'?(pulseExitOpen(layout,round)?'exit-open':'exit'):
        panel?(item?'covered':'panel'):item?'cell':tile==='S'?'port':'floor';
      const drone = drones.get(cell);
      if (drone) field.dataset.drone = drone;
      else field.removeAttribute('data-drone');
      field.toggleAttribute('data-beacon',round.beacons.some(bomb=>bomb.pos===cell));
      field.toggleAttribute('data-wave',round.wave.includes(cell));
      field.toggleAttribute('data-robot',round.pos===cell);
      field.toggleAttribute('data-hit',round.pos===cell && round.age<round.immune);
    }
    if (waves()) {
      el('wave').textContent = round.number;
      el('drones').textContent = round.drones.length;
      el('lives').textContent = round.lives;
      el('radius').textContent = waveRange(round)+' кл.';
      el('score').textContent = round.score;
      const goal = el('goal');
      goal.textContent = round.kills>=waveGoal?'Знак в рюкзаке':'К знаку · '+round.kills+' / '+waveGoal;
      goal.toggleAttribute('data-earned',round.kills>=waveGoal);
    } else el('cells').textContent = round.collected.length+' / '+layout.pickups.length;
  }

  function paintClock() {
    const {round} = run();
    const remaining = waves()?round.nextWaveAt-round.age:round.left;
    const value = String(Math.ceil(remaining/1000));
    const clock = el(waves()?'wave-clock':'clock');
    const label = waves()?(round.phase==='lost'?'—':value+' с'):value;
    if (clock.textContent!==label) clock.textContent = label;
    clock.toggleAttribute('data-urgent',round.phase==='play'&&remaining<=(waves()?3000:10000));
  }

  function paintControls() {
    const {round} = run();
    const combat = waves();
    const labels = {ready:'Начать раунд',play:paused?'Продолжить':'Пауза',lost:'Повторить раунд',won:'Улучшить время'};
    el('start').textContent = labels[round.phase];
    el('fire').textContent = combat?'Бомба':'Импульс';
    el('fire').disabled = !playing();
    for (const key of pad) key.disabled = !playing();
    for (const entry of entries) {
      entry.setAttribute('aria-pressed',String(mode===entry.dataset.sector));
      entry.disabled = entry.dataset.sector==='reserve'&&training.best[0]===null;
    }
    el('record').textContent = combat?(arena.best.score||arena.best.wave>1?'Рекорды · '+arena.best.score+' очков · волна '+arena.best.wave:'Рекорда пока нет'):
      training.best[training.index]===null?'Рекорда пока нет':'Рекорд · '+time(training.best[training.index]);
    el('next').hidden = combat||round.phase!=='won'||training.index!==0;
    el('sector').textContent = room().name;
    el('stage').dataset.phase = paused&&round.phase==='play'?'paused':round.phase;
    el('stage').dataset.mode = mode;
    el('wave-stats').hidden = !combat;
    el('reinforcements').hidden = !combat;
    el('drill-stats').hidden = combat;
    el('brief').textContent = combat?'Ставь бомбы на пути дронов и уходи за угол.':'Расчисти проходы, собери ячейки и успей к шлюзу.';
    el('keys').textContent = 'WASD или стрелки · пробел — '+(combat?'бомба':'импульс')+' · P — пауза';
  }

  function stopFrame() {
    cancelAnimationFrame(frame);
    frame = 0;
    held.clear();
  }

  function pause(message='Таймер на паузе.') {
    if (!playing()) return;
    paused = true;
    stopFrame();
    save();
    paintControls();
    describe(message);
  }

  function finishDescription() {
    const {round} = run();
    if (waves()) {
      const goal = round.kills>=waveGoal?' Знак в рюкзаке.':'';
      return 'Раунд окончен. Счёт '+round.score+', отключено дронов '+round.kills+'.'+goal;
    }
    if (round.phase==='lost') return 'Шлюз закрылся. Можно сразу повторить.';
    const next = training.index===0?' Резервный шлюз открыт.':' Оба сектора пройдены.';
    return 'Шлюз пройден за '+time(pulseElapsed(room(),round))+'.'+next;
  }

  function end() {
    paused = true;
    stopFrame();
    save();
    paintControls();
    paintClock();
    describe(finishDescription());
    el('start').focus({preventScroll:true});
  }

  function update(action) {
    const {round} = run();
    const {number,lives,kills,strikes} = round;
    const picked = round.collected?.length;
    if (!action(round)) return;
    paint();
    if (round.phase!=='play') end();
    else if (waves()) {
      if (round.kills>=waveGoal && kills<waveGoal) describe('Норматив пройден! Знак в рюкзаке. Играй дальше на рекорд.');
      else if (round.lives!==lives) describe('Потеряна жизнь. Робот ненадолго под защитой.');
      else if (round.number!==number) describe('Волна '+round.number+' · дронов на поле '+round.drones.length+'. Взрыв на '+waveRange(round)+' кл.');
      else if (round.kills!==kills) describe('Дронов отключено за раунд · '+round.kills+'.');
      if (round.kills!==kills||round.number!==number||round.lives!==lives) save();
    } else if (round.strikes!==strikes) describe('Волна задела Робота · −4 с.');
    else if (round.collected.length!==picked) describe(pulseExitOpen(room(),round)?
      'Все ячейки собраны. Шлюз открыт!':'Энергоячейка собрана.');
  }

  function move(direction) {
    update(round=>waves()?pulseWaveMove(round,direction):pulseMove(room(),round,direction));
  }

  function tick(now) {
    frame = 0;
    if (!playing()) return;
    const delta = now-tickAt;
    tickAt = now;
    update(round=>waves()?pulseWaveTick(round,delta):pulseTick(room(),round,delta));
    paintClock();
    if (!playing()) return;
    if (held.size && now>=moveAt) {
      move([...held.values()].at(-1));
      moveAt = now+moveDelay;
    }
    if (!playing()) return;
    if (now-saveAt>=1000) save();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (playing()) {
      pause();
      return;
    }
    const current = run();
    if (current.round.phase!=='play') current.round = waves()?newPulseWaves():newPulseRound(room());
    current.round.phase = 'play';
    paused = false;
    tickAt = performance.now();
    paint();
    paintClock();
    paintControls();
    describe(waves()?'Ставь бомбы на пути дронов. Отключи '+waveGoal+', чтобы получить знак.':'Робот на поле. Двигайся и ставь импульсы.');
    board.focus({preventScroll:true});
    save();
    frame = requestAnimationFrame(tick);
  }

  function fire() {
    if (!playing()||!pulsePlace(run().round)) return;
    if (waves()) save();
    paint();
    describe(waves()?'Бомба через секунду. Уходи за угол!':'Импульс через секунду. Отойди за угол.');
  }

  function press(input,direction) {
    if (held.has(input)) return;
    held.set(input,direction);
    moveAt = performance.now()+moveDelay;
    move(direction);
  }

  el('start').onclick = start;
  el('next').onclick = ()=>{location.hash = '#pulse-run/reserve';};
  el('fire').onclick = fire;
  for (const entry of entries) {
    entry.onclick = ()=>{
      const selected = entry.dataset.sector;
      location.hash = selected==='waves'?'#pulse-run':'#pulse-run/'+selected;
    };
  }
  for (const key of pad) {
    const direction = key.dataset.direction;
    key.onpointerdown = event=>{
      if (!playing()||event.button!==0) return;
      event.preventDefault();
      key.setPointerCapture(event.pointerId);
      press(event.pointerId,direction);
    };
    key.onpointerup = key.onpointercancel = key.onlostpointercapture = event=>held.delete(event.pointerId);
    key.onclick = event=>{if (event.detail===0&&playing()) move(direction);};
  }

  window.addEventListener('keydown',event=>{
    if (!active||event.altKey||event.metaKey||event.ctrlKey||document.querySelector('dialog[open]')) return;
    if (event.code==='KeyP'&&run().round.phase==='play'&&!event.repeat) start();
    if (!playing()) return;
    if (Object.hasOwn(keys,event.code)) {
      event.preventDefault();
      press(event.code,keys[event.code]);
    } else if (event.code==='KeyE'||event.code==='Space'&&!event.target.closest?.('button,a')) {
      event.preventDefault();
      if (!event.repeat) fire();
    }
  });
  window.addEventListener('keyup',event=>held.delete(event.code));
  window.addEventListener('blur',()=>pause());
  window.addEventListener('pagehide',()=>pause());
  document.addEventListener('visibilitychange',()=>{if (document.hidden) pause();});
  bus.addEventListener('change',()=>{
    const scores = pulseBests(state.pulseRun);
    training.best = training.best.map((value,i)=>scores[i]===null?value:Math.min(value??Infinity,scores[i]));
    const best = pulseWaveRecord(state.pulseWaves);
    arena.best = {score:Math.max(arena.best.score,best.score),kills:Math.max(arena.best.kills,best.kills),
      wave:Math.max(arena.best.wave,best.wave)};
    if (active) paintControls();
  });

  return {
    pause,
    visible(next) {
      if (next==='reserve'&&training.best[0]===null) {
        location.replace('#pulse-run/dock');
        return;
      }
      if (next&&active&&mode===next) return;
      pause();
      active = Boolean(next);
      if (!next) return;
      mode = next;
      if (!waves() && training.index!==sectors.indexOf(mode)) {
        training.index = sectors.indexOf(mode);
        training.round = newPulseRound(room());
        save();
      }
      paint();
      paintClock();
      paintControls();
      const {phase} = run().round;
      if (phase==='play') describe('Раунд сохранён. Нажми «Продолжить».');
      else if (phase==='won'||phase==='lost') describe(finishDescription());
      else describe(waves()?'Отключи '+waveGoal+' дронов, чтобы получить знак. Новые волны усиливают бомбы.':
        'Медные панели рассыпаются от импульса. Отходи за угол до вспышки.');
    }
  };
}
