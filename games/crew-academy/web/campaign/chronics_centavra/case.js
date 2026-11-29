import {letterRun} from '../letter-adventure.js';

export const storyRoute = '#two-tides';
export const pierNode = 'two-tides-pier', islandNode = 'two-tides-island';
export const discBeat = 'b7_niche', pierEnd = 'b8_table', islandEnd = 'i8_plate';
export const stampNode = 'two-tides-stamp', stampRoute = '#two-tides/stamp', stampBeat = 'b9_stamp';

export const caseAwards = {
  disc:{name:'Лоцманский диск · 1716',detail:'Три насечки ведут к Острову двух приливов.'},
  scheme:{name:'Схема двух приливов',detail:'Маршрут «Медной чайки» и инициалы Яна и Элины сохранились на плите.'},
  stamp:{name:'Штамп двух эпох',detail:'Две точки и правая риска указывают на настил Руты в 1716 году.'}
};

export function caseUnlocked(profile) {
  return letterRun(profile).shared;
}

export function caseStatus(profile,island=false) {
  if (!caseUnlocked(profile)) return 'locked';
  const raw = profile.chronicsCentavra;
  const done = raw?.v===1&&Array.isArray(raw.done)?raw.done:[];
  if (island&&!done.includes(pierEnd)) return 'locked';
  return done.includes(island?islandEnd:pierEnd)?'done':'ready';
}

export function foundAward(profile,id) {
  return caseUnlocked(profile)&&profile.chronicsCentavra?.v===1&&
    Array.isArray(profile.chronicsCentavra.done)&&profile.chronicsCentavra.done.includes(id);
}

export function stampStatus(profile) {
  if (!foundAward(profile,discBeat)||!foundAward(profile,'b3_arch')) return 'locked';
  return foundAward(profile,stampBeat)?'done':'ready';
}

export function caseBeats(chapters) {
  return chapters.flatMap(chapter=>chapter.beats.map(beat=>({...beat,era:chapter.era})));
}

export function observed(beat,known) {
  return beat.requires.every(id=>known.has(id));
}

export function restoreCase(beats,raw) {
  const data = raw?.v===1?raw:{};
  const recorded = new Set(Array.isArray(data.done)?data.done:[]);
  const done = [], known = new Map(), work = {};
  for (const beat of beats) {
    if (!recorded.has(beat.id)||!observed(beat,known)) continue;
    done.push(beat.id);
    for (const clue of beat.clues) known.set(clue.id,clue);
  }
  for (const beat of beats) {
    if (done.includes(beat.id)||!observed(beat,known)||!Object.hasOwn(data.work??{},beat.id)) continue;
    const previous = data.work[beat.id];
    if (!previous||!Number.isInteger(previous.step)||previous.step<0||previous.step>=beat.steps.length) continue;
    const step = previous.step;
    const cards = beat.steps[step].type==='deduction'&&Array.isArray(previous.cards)
      ? [...new Set(previous.cards)].filter(id=>known.has(id)&&beat.requires.includes(id)):[];
    const oarAt = Number.isInteger(previous.oarAt)&&previous.oarAt>=0&&previous.oarAt<step?previous.oarAt:null;
    work[beat.id] = {step,cards,oarAt};
    if (beat.steps[step].type==='stamp'&&Number.isSafeInteger(previous.turns)&&previous.turns>0)
      work[beat.id].turns = previous.turns;
  }
  const complete = done.includes(islandEnd);
  const saved = beats.find(beat=>!beat.optional&&beat.id===data.scene&&observed(beat,known));
  const first = beats.find(beat=>!beat.optional&&!done.includes(beat.id)&&observed(beat,known));
  const scene = complete&&data.scene==='return'?'return':saved?.id??first?.id??'return';
  const last = done.includes(data.last)?data.last:done.at(-1)??null;
  return {save:{v:1,scene,last,done,work,mode:data.mode==='explore'?'explore':'guided',
    gear:data.gear==='oar'?'oar':'chart',archive:data.archive==='evidence'?'evidence':'schedule'},known};
}

export function beatWork(save,id) {
  return save.work[id]??{step:0,cards:[],oarAt:null};
}

export function stampOrientation(step,progress) {
  return (step.quarterTurn.start+(progress.turns??0)%4)%4;
}

export function nextBeat(beats,caseState,id) {
  const {known,save} = caseState;
  const open = beat=>!beat.optional&&!save.done.includes(beat.id)&&observed(beat,known);
  const here = beats.find(beat=>beat.id===id);
  return beats.find(beat=>beat.id===here?.next&&open(beat))??beats.find(open);
}

export function changeCase(beats,raw,event) {
  const {save,known} = restoreCase(beats,raw);
  const reply = (text='',fields={})=>({save,text,...fields});
  if (event.type==='go') {
    const destination = beats.find(beat=>beat.id===event.id);
    if (event.id==='return'?save.done.includes(islandEnd):destination&&!destination.optional&&observed(destination,known)) {
      save.scene = event.id;
      return reply('',{changed:true});
    }
    return reply('Сначала собери улики предыдущего места.');
  }
  if (event.type==='mode') {
    save.mode = event.value==='explore'?'explore':'guided';
    return reply('',{changed:true});
  }

  const beat = beats.find(entry=>entry.id===event.id&&(entry.optional||entry.id===save.scene));
  if (!beat||save.done.includes(beat.id)||!observed(beat,known)) return reply();
  const progress = beatWork(save,beat.id);
  const step = beat.steps[progress.step];
  if (event.type==='turn'&&step.type==='stamp') {
    const turns = progress.turns??0;
    // Keep the orientation and an undo even if a damaged save has a huge turn count.
    progress.turns = turns===Number.MAX_SAFE_INTEGER?4:turns+1;
    save.work[beat.id] = progress;
    return reply('',{changed:true,effect:'stamp-turn'});
  }
  if (event.type==='undo') {
    if (step.type==='stamp'&&progress.turns) {
      progress.turns--;
      save.work[beat.id] = progress;
      return reply('Оттиск вернулся на четверть оборота.',{changed:true,effect:'stamp-undo'});
    }
    if (progress.cards.length) progress.cards.pop();
    else if (progress.step>0) {
      progress.step--;
      if (progress.oarAt===progress.step) progress.oarAt = null;
    } else return reply('Ты в начале сцены.');
    save.work[beat.id] = progress;
    return reply('Часы вернули последнее действие.',{changed:true,effect:'undo'});
  }
  const deduction = step.type==='deduction'?beat.deduction:null;
  if (event.type==='card') {
    if (!deduction||!known.has(event.value)||!beat.requires.includes(event.value)||progress.cards.includes(event.value)) return reply();
    progress.cards.push(event.value);
    save.work[beat.id] = progress;
    return reply('Улика на плане.',{changed:true});
  }
  if (event.type!=='act') return reply();
  if (step.type==='stamp') {
    const angle = stampOrientation(step,progress);
    if (angle!==0) return reply(step.quarterTurn.misses[angle],{wrong:true});
  }
  if (step.item&&(!known.has(step.item)||event.item!==step.item)) return reply('Выбери нужную улику и приложи её.');
  if (deduction&&progress.cards.length!==deduction.slots) return reply('Приложи обе улики к плану.');
  const options = deduction?.options??step.choices;
  let option = options?.find(entry=>entry.id===event.value);
  if (options&&!option) return reply('Сначала выбери действие.');
  let corrected = false;
  if (option&&!option.correct) {
    if (step.type!=='buoy'||save.gear!=='oar'||progress.oarAt!==null) return reply(option.feedback,{wrong:true});
    progress.oarAt = progress.step;
    option = options.find(entry=>entry.correct);
    corrected = true;
  }
  if (option?.gear) save.gear = option.gear;
  if (option?.archive) save.archive = option.archive;
  const effect = option?.effect??step.effect;
  const stepReply = corrected?'Ян поправил курс веслом. Буй пройден.':option?.reply??step.reply;
  if (progress.step+1<beat.steps.length) {
    save.work[beat.id] = {...progress,step:progress.step+1,cards:[]};
    return reply(stepReply??'Готово. Следующее действие открыто.',{changed:true,effect});
  }

  delete save.work[beat.id];
  save.done.push(beat.id);
  save.last = beat.id;
  return reply(stepReply??beat.delta,{changed:true,effect,completed:beat.id});
}
