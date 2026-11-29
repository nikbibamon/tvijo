import {note,state,write} from '../tvijoService.js';
import {recordTether,tetherBest,tetherField,tetherFlight,tetherGate,tetherMotion,tetherPosition,tetherStoryStatus,tetherSwing} from './tether.js';

const seconds = new Intl.NumberFormat('ru',{minimumFractionDigits:2,maximumFractionDigits:2});
const formatTime = value=>seconds.format(value/1000)+' с';
const paths = new Map();

function pilotPath(gate) {
  if (!paths.has(gate)) {
    paths.set(gate,Array.from({length:84},(_,i)=>{
      const t = i*tetherSwing/83;
      return {pose:tetherMotion(t),open:tetherFlight(gate,t).docked};
    }));
  }
  return paths.get(gate);
}

function paint(ctx,sprite,gate,pose,phase,open) {
  const {width,height,anchor} = tetherField;
  ctx.setTransform(2,0,0,2,0,0);
  ctx.clearRect(0,0,width,height);
  const line = (a,b,color,size)=>{
    ctx.strokeStyle=color;
    ctx.lineWidth=size;
    ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
  };
  const dot = (at,size,color)=>{
    ctx.fillStyle=color;
    ctx.beginPath(); ctx.arc(at.x,at.y,size,0,Math.PI*2); ctx.fill();
  };
  const start = tetherMotion(0);
  ctx.fillStyle='#26344a';
  ctx.fillRect(26,start.y+14,start.x-13,34);
  ctx.fillStyle='#c2a073';
  ctx.fillRect(26,start.y+14,start.x-13,3);
  line({x:anchor.x,y:0},anchor,'#64748b',4);
  if (phase==='swing') line(anchor,pose,open?'#a0f8d7':'#e2d9f0',2.5);
  dot(anchor,9,'#64748b');
  dot(anchor,4,'#ffe0a3');
  const sample = pilotPath(gate);
  for (let i=1;i<sample.length;i++) {
    const previous = sample[i-1], current = sample[i];
    line(previous.pose,current.pose,current.open?'#53d6b0':'#78879e',current.open?3:1);
  }
  ctx.fillStyle='#23394c';
  ctx.fillRect(gate.x,gate.top,76,gate.bottom-gate.top);
  ctx.fillStyle=phase==='docked'?'#a2f8d9':'#78cdb5';
  ctx.fillRect(gate.x,gate.top,4,gate.bottom-gate.top);
  ctx.fillRect(gate.x,gate.top,76,3);
  ctx.fillRect(gate.x,gate.bottom-3,76,3);
  if (sprite.complete && sprite.naturalWidth) ctx.drawImage(sprite,pose.x-14,pose.y-18,28,36);
  else dot(pose,8,'#ffdb98');
}

export function mountTether() {
  const el = key=>document.getElementById('tether-'+key);
  const control = el('hold');
  const canvas = el('field');
  const ctx = canvas.getContext('2d');
  const sprite = new Image();
  let active = false, story = false, gate, phase = 'ready', cue = false;
  let frame = 0, arrivalTimer = 0, startedAt = 0, releasedAt = 0, held = 0, flight, input;

  function display(pose) {
    if (ctx) paint(ctx,sprite,gate,pose,phase,cue);
  }

  function say(text) { el('status').textContent = text; }

  function label(text) {
    control.textContent = text;
    control.dataset.release = String(cue);
    control.setAttribute('aria-disabled',String(phase==='flight'));
  }

  function stopMotion() {
    cancelAnimationFrame(frame);
    clearTimeout(arrivalTimer);
    frame = 0;
    arrivalTimer = 0;
  }

  function reset(message='Удерживай кнопку. Отпусти, когда она загорится.') {
    stopMotion();
    input = null;
    cue = false;
    phase = 'ready';
    display(tetherMotion(0));
    label('Удерживай трос');
    say(message);
  }

  function pause() {
    if (active && (phase==='swing'||phase==='flight')) reset('Подход остановлен. Начни заново, когда будешь готов.');
  }

  function record() {
    const mode = story, finishGate = gate, releaseAt = held;
    void write(profile=>{
      if (recordTether(profile,mode,finishGate,releaseAt)) {
        note(profile,'chronicle','Ян добрался до внешней фермы по карте Лиры и закрепил опору антенны.');
      }
    }).then(()=>{
      if (active && gate===finishGate) showRecord();
    }).catch(()=>{
      if (active && gate===finishGate) say('Результат не сохранился. Можно повторить попытку.');
    });
  }

  function finish() {
    if (phase!=='flight') return;
    stopMotion();
    const success = flight.docked;
    phase = success?'docked':'missed';
    display(success?tetherPosition(flight,flight.duration):tetherMotion(0));
    label('Удерживай для повтора');
    if (success) {
      const time = formatTime(Math.round((held+flight.duration)*1000));
      say('Шлюз пройден за '+time+'.'+(story?' Опора антенны в рюкзаке.':''));
      record();
    } else say('Самолётик вернул Яна на платформу. Попробуй отпустить, когда кнопка загорится.');
  }

  function tick(now) {
    frame = 0;
    if (phase==='swing') {
      const swinging = Math.max(0,now-startedAt)/1000;
      const inLine = tetherFlight(gate,swinging).docked;
      if (inLine!==cue) {
        cue = inLine;
        label(cue?'Отпусти сейчас':'Удерживай трос');
        say(cue?'Можно отпустить трос.':'Держись до следующего сигнала.');
      }
      display(tetherMotion(swinging));
    } else if (phase==='flight') {
      const flightAt = Math.max(0,now-releasedAt)/1000;
      if (flightAt>=flight.duration) { finish(); return; }
      display(tetherPosition(flight,flightAt));
    } else return;
    frame = requestAnimationFrame(tick);
  }

  function start(source) {
    if (!active || phase==='swing'||phase==='flight') return false;
    input = source;
    held = 0;
    cue = false;
    phase = 'swing';
    startedAt = performance.now();
    label('Удерживай трос');
    say('Держись до зелёного сигнала.');
    frame = requestAnimationFrame(tick);
    return true;
  }

  function release(source) {
    if (source!==input || phase!=='swing') return;
    input = null;
    releasedAt = performance.now();
    held = Math.max(0,releasedAt-startedAt)/1000;
    flight = tetherFlight(gate,held);
    cue = false;
    phase = 'flight';
    label('Ян летит');
    say('Идёт сближение со шлюзом.');
    arrivalTimer = setTimeout(finish,Math.ceil(flight.duration*1000));
  }

  function showRecord() {
    const best = tetherBest(state,gate.id);
    el('record').textContent = best===null?'':'Лучшее время · '+formatTime(best);
  }

  control.onpointerdown = event=>{
    if (event.button!==0 || !event.isPrimary || !start(event.pointerId)) return;
    control.setPointerCapture(event.pointerId);
  };
  control.onpointerup = event=>release(event.pointerId);
  control.onpointercancel = control.onlostpointercapture = event=>{if (input===event.pointerId) pause();};
  control.onclick = event=>{
    if (event.detail!==0) return;
    if (input==='assist') release('assist');
    else start('assist');
  };
  window.addEventListener('keydown',event=>{
    if (!active || event.code!=='Space' || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
    if (event.target!==control && event.target.closest?.('a,button,input,textarea,select')) return;
    event.preventDefault();
    if (!event.repeat) start('key');
  });
  window.addEventListener('keyup',event=>{
    if (event.code!=='Space'||input!=='key') return;
    event.preventDefault();
    release('key');
  });
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if (document.hidden) pause();});
  sprite.onload = ()=>{if (active && phase==='ready') display(tetherMotion(0));};
  sprite.src = './art/runners/son.webp';

  return {
    pause,
    hide(){ pause(); active = false; },
    show(isStory) {
      pause();
      story = isStory;
      const locked = story && tetherStoryStatus(state)==='locked';
      active = !locked;
      el('locked').hidden = !locked;
      el('play').hidden = locked;
      el('back').href = story?'#routes/tether-2025':'#pulse-run';
      el('back').textContent = story?'К карте хроник':'К скоростным играм';
      if (locked) return;
      gate = tetherGate(state,story);
      el('gate').textContent = gate.name;
      el('brief').textContent = story?'Карта Лиры показывает, к какому шлюзу лететь. Закрепи опору антенны.':'Лети к шлюзу и улучши своё время.';
      showRecord();
      reset();
    }
  };
}
