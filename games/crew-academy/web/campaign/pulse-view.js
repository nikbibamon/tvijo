import {bus,note,state,write} from '../tvijoService.js';
import {element} from '../playground/boards.js';
import {newPulseRound,pulseArenas,pulseBests,pulseElapsed,pulseExitOpen,pulseMove,pulsePlace,pulseTick,restorePulse} from './pulse-run.js';

const keys = {ArrowUp:'up',KeyW:'up',ArrowLeft:'left',KeyA:'left',ArrowDown:'down',KeyS:'down',ArrowRight:'right',KeyD:'right'};
const seconds = new Intl.NumberFormat('ru',{minimumFractionDigits:1,maximumFractionDigits:1});
const time = ms=>seconds.format(ms/1000)+' с';
const moveDelay = 145;

export function mountPulse() {
  const el = id=>document.getElementById('pulse-'+id);
  const board = el('board');
  const sectors = [...el('sectors').querySelectorAll('button')];
  const pad = [...el('pad').querySelectorAll('button')];
  const held = new Map();
  let {index,best,round} = restorePulse(state.pulseRun);
  let active = false, paused = true, frame = 0, tickAt = 0, moveAt = 0, saveAt = 0;
  let tiles = [];
  const room = ()=>pulseArenas[index];
  const playing = ()=>active && !paused && round.phase==='play';

  function save() {
    const sector = index;
    const snapshot = structuredClone(round);
    const finish = snapshot.phase==='won'?pulseElapsed(room(),snapshot):null;
    saveAt = performance.now();
    if (finish!==null) best[sector] = Math.min(best[sector]??Infinity,finish);
    void write(profile=>{
      const scores = pulseBests(profile.pulseRun);
      if (finish!==null) {
        if (scores[sector]===null) note(profile,'chronicle','Импульсный отсек · '+pulseArenas[sector].name+' пройден за '+time(finish)+'.');
        scores[sector] = Math.min(scores[sector]??Infinity,finish);
      }
      profile.pulseRun = {v:1,index:sector,best:scores,round:snapshot};
    }).catch(()=>{el('status').textContent = 'Результат не сохранился. Можно повторить попытку.';});
  }

  function describe(text) {
    el('status').textContent = text;
  }

  function paint() {
    const layout = room();
    if (tiles.length!==layout.tiles.length) {
      tiles = layout.tiles.map(()=>element('i','pulse-tile'));
      board.replaceChildren(...tiles);
    }
    board.style.setProperty('--pulse-columns',layout.width);
    board.setAttribute('aria-label',layout.name+'. Робот: ряд '+(Math.floor(round.pos/layout.width)+1)+
      ', колонка '+(round.pos%layout.width+1)+'.');
    for (const [cell,tile] of layout.tiles.entries()) {
      const field = tiles[cell];
      const panel = (tile==='+'||tile==='K')&&!round.cleared.includes(cell);
      const item = layout.pickups.includes(cell)&&!round.collected.includes(cell);
      field.dataset.tile = tile==='#'?'wall':tile==='G'?(pulseExitOpen(layout,round)?'exit-open':'exit'):
        panel?(item?'covered':'panel'):item?'cell':'floor';
      field.toggleAttribute('data-beacon',round.beacons.some(x=>x.pos===cell));
      field.toggleAttribute('data-wave',round.wave.includes(cell));
      field.toggleAttribute('data-robot',round.pos===cell);
      field.toggleAttribute('data-hit',round.pos===cell && round.wave.includes(cell) && round.age<round.immune);
    }
    el('cells').textContent = round.collected.length+' / '+layout.pickups.length;
  }

  function paintClock() {
    const left = String(Math.ceil(round.left/1000));
    if (el('clock').textContent!==left) el('clock').textContent = left;
    el('clock').toggleAttribute('data-urgent',round.left<=10000);
  }

  function paintControls() {
    const labels = {ready:'Начать раунд',play:paused?'Продолжить':'Пауза',lost:'Повторить раунд',won:'Улучшить время'};
    el('start').textContent = labels[round.phase];
    el('fire').disabled = !playing();
    for (const key of pad) key.disabled = !playing();
    sectors.forEach((sector,i)=>{
      sector.setAttribute('aria-pressed',String(index===i));
      sector.disabled = i>0&&best[i-1]===null;
    });
    el('record').textContent = best[index]===null?'Рекорда пока нет':'Рекорд · '+time(best[index]);
    el('next').hidden = round.phase!=='won'||index+1>=sectors.length;
    el('sector').textContent = room().name;
    el('stage').dataset.phase = paused&&round.phase==='play'?'paused':round.phase;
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

  function end() {
    paused = true;
    stopFrame();
    save();
    paintControls();
    paintClock();
    if (round.phase==='won') {
      const next = index+1<sectors.length?' Резервный шлюз открыт.':' Оба сектора пройдены.';
      describe('Шлюз пройден за '+time(pulseElapsed(room(),round))+'.'+next);
    } else describe('Шлюз закрылся. Можно сразу повторить.');
    el('start').focus({preventScroll:true});
  }

  function move(direction) {
    const picked = round.collected.length;
    const strikes = round.strikes;
    if (!pulseMove(room(),round,direction)) return;
    paint();
    if (round.phase!=='play') end();
    else if (round.strikes!==strikes) describe('Волна задела Робота · −4 с.');
    else if (round.collected.length!==picked) describe(pulseExitOpen(room(),round)?
      'Все ячейки собраны. Шлюз открыт!':'Энергоячейка собрана.');
  }

  function tick(now) {
    frame = 0;
    if (!playing()) return;
    const strikes = round.strikes;
    const changed = pulseTick(room(),round,now-tickAt);
    tickAt = now;
    if (changed) paint();
    paintClock();
    if (round.phase!=='play') {
      end();
      return;
    }
    if (strikes!==round.strikes) describe('Волна задела Робота · −4 с.');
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
    if (round.phase!=='play') {
      round = newPulseRound(room());
      round.phase = 'play';
    }
    paused = false;
    tickAt = performance.now();
    paint();
    paintClock();
    paintControls();
    describe('Робот на поле. Двигайся и ставь импульсы.');
    board.focus({preventScroll:true});
    save();
    frame = requestAnimationFrame(tick);
  }

  function choose(next) {
    if (next===index||!pulseArenas[next]||next>0&&best[next-1]===null) return;
    stopFrame();
    paused = true;
    index = next;
    round = newPulseRound(room());
    paint();
    paintClock();
    paintControls();
    describe('Новый сектор готов к старту.');
    save();
  }

  function fire() {
    if (!playing()||!pulsePlace(round)) return;
    paint();
    describe('Импульс через секунду. Отойди за угол.');
  }

  function press(input,direction) {
    if (held.has(input)) return;
    held.set(input,direction);
    moveAt = performance.now()+moveDelay;
    move(direction);
  }

  el('start').onclick = start;
  el('next').onclick = ()=>choose(index+1);
  el('fire').onclick = fire;
  for (const [i,sector] of sectors.entries()) sector.onclick = ()=>choose(i);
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
    if (event.code==='KeyP'&&round.phase==='play'&&!event.repeat) start();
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
    best = best.map((value,i)=>scores[i]===null?value:Math.min(value??Infinity,scores[i]));
    if (active) paintControls();
  });

  return {
    pause,
    visible(show) {
      if (show===active) return;
      if (!show) pause();
      active = show;
      if (!show) return;
      paint();
      paintClock();
      paintControls();
      if (round.phase==='play') describe('Попытка сохранена. Продолжи, когда будешь готов.');
      if (round.phase==='won') describe('Сектор пройден за '+time(pulseElapsed(room(),round))+'.');
      if (round.phase==='lost') describe('Время вышло. Начни новый раунд.');
    }
  };
}
