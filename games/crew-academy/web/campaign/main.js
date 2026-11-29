import {bus, state, write} from '../tvijoService.js';
import {element} from '../playground/boards.js';
import {games, savedRun} from '../playground/levels.js';
import {current, model, movieUnlocked} from '../chronicles/progress.js';
import {restore as workshopState} from '../clockwork/game.js';
import {crew, ending, scenes, title as riverTitle} from './river-story.js';
import {clearedStops, finished, riverState} from './river-progress.js';
import {mountRiverChapter} from './river-view.js';
import {chart,lens,lighthouseAvailable,lighthouseFilm,lighthouseTitle,restoreLighthouse} from './lighthouse.js';
import {mountLighthouse} from './lighthouse-view.js';
import {mapProgress,sceneById} from './chronicle-routes.js';
import {mountRouteMap} from './route-view.js';
import {calls,canOpenFamily,familyPaths,familySceneStatus,pathAwards} from './family-paths.js';
import {contactComplete,ductsReady,relayAwards} from './family-relay.js';
import {habitatAwards} from './habitat.js';
import {letterAwards,letterNext,letterRun,letterScenes,letterStatus} from './letter-adventure.js';
import {mountLetter} from './letter-view.js';
import {traceAward,traceStoryStatus} from './light-trace.js';
import {tetherAward,tetherSignalReady,tetherStoryStatus} from './tether.js';
import {mountFamilyPaths} from './family-view.js';
import {pulseAward} from './pulse-run.js';
import {pulseAwardEarned} from './pulse-waves.js';
import {benchRoute,gardenInventory,gardenRoute,gardenStatus} from './orbital-shift.js';
import {mountPulse} from './pulse-view.js';
import {caseAwards,caseUnlocked,discBeat,foundAward,islandEnd,stampRoute,stampStatus,storyRoute} from './chronics_centavra/case.js';

const el = id=>document.getElementById('camp-'+id);
const panels = [...document.querySelectorAll('[data-campaign-panel]')];
const modules = {
  stories:()=>import('../chronicles/main.js'),
  workshop:()=>import('../clockwork/main.js'),
  training:()=>import('../playground/main.js'),
  garden:()=>import('./orbital-shift-view.js'),
  trace:()=>import('./light-trace-view.js'),
  tether:()=>import('./tether-view.js'),
  chronis:()=>import('./chronics_centavra/view.js')
};
const notes = el('notes');
const film = el('ending');
let screen, currentHash, noteType, frames, frame = 0;
let routeChange = 0;
let tether, chronis, garden;
const filmArt = id=>'./campaign/art/'+id+'.webp';
const resumeTether = view=>view.story && tetherStoryStatus(state)!=='locked' && !tetherSignalReady(state);
const resumeChronis = view=>view.stamp?stampStatus(state)!=='locked':caseUnlocked(state);

function target(value) {
  const hash = typeof value==='string' ? value : '';
  if (hash==='#ch-choices') return {screen:'stories',hash,choices:true};
  const royal = /^#stories\/(origin|bridge)$/.exec(hash);
  if (royal) return {screen:'stories',hash,chapter:royal[1]};
  if (hash==='#routes'||hash.startsWith('#routes/')) return {screen:'routes',hash,node:hash.slice(8)};
  if (hash==='#greenhouse'||hash===gardenRoute||hash===benchRoute) return {screen:'garden',hash,story:hash!=='#greenhouse',workshop:hash===benchRoute};
  if (hash===storyRoute||hash===stampRoute) return {screen:'chronis',hash,stamp:hash===stampRoute};
  const pulseMode = /^#pulse-run(?:\/(dock|reserve))?$/.exec(hash);
  if (pulseMode) return {screen:'pulse',hash,mode:pulseMode[1]??'waves'};
  if (hash==='#tether'||hash==='#tether-2025') return {screen:'tether',hash,story:hash==='#tether-2025'};
  const letter = letterScenes.find(scene=>scene.play===hash);
  if (letter) return {screen:'letter',hash,letter:letter.id};
  if (hash==='#light-trace'||hash==='#trace-2025') return {screen:'trace',hash,story:hash==='#trace-2025'};
  const path = /^#(family|selena-home|orian-home|lira|yan|lira-relay|yan-duct|program|relay-2025|habitat-2025)$/.exec(hash);
  if (path) return {screen:'paths',hash,path:path[1]};
  if (hash==='#training' || /^#training\/(?:ice|wire|post|flight|duel)$/.test(hash)) return {screen:'training',hash};
  const key = hash.slice(1);
  return ['journey','lighthouse','stories','workshop'].includes(key) ? {screen:key,hash} : {screen:'atlas',hash:'#atlas'};
}

function inventory(run) {
  const stash = scenes.slice(0,clearedStops(run)).map(scene=>scene.item);
  if (pulseAwardEarned(state)) stash.push(pulseAward);
  if (finished(run)) {
    const light = restoreLighthouse(state.lighthouse);
    if (light.entered) stash.push(lens);
    if (light.signaled) stash.push(chart);
    const family = familyPaths(state.familyPaths);
    if (family.call===calls.length) stash.push(pathAwards.call);
    if (family.powered) stash.push(pathAwards.drive);
    if (family.dock.result==='landed') stash.push(pathAwards.badge);
    if (family.relay.fix) stash.push(relayAwards.fix);
    if (ductsReady(family.relay.plane)) stash.push(relayAwards.ducts);
    if (contactComplete(family.relay)) stash.push(relayAwards.contact);
    if (family.habitat.wins.length) stash.push(habitatAwards.key);
    if (family.habitat.wins.includes('service')) stash.push(habitatAwards.record);
    const letter = letterRun(state);
    if (letter.met) stash.push(letterAwards.letter);
    if (letter.recovered) stash.push(letterAwards.capsule);
    if (traceStoryStatus(state)==='done') stash.push(traceAward);
    if (tetherStoryStatus(state)==='done') stash.push(tetherAward);
    stash.push(...gardenInventory(state));
    if (foundAward(state,discBeat)) stash.push(caseAwards.disc);
    if (foundAward(state,islandEnd)) stash.push(caseAwards.scheme);
    if (stampStatus(state)==='done') stash.push(caseAwards.stamp);
  }
  const story = model(state.chronicles);
  const chapters = story.generated ? ['origin','bridge','generated'] : ['origin','bridge'];
  const oldItems = new Set(chapters.flatMap(active=>current({...story,active}).pocket));
  return stash.concat([...oldItems].map(name=>({name,detail:'Находка Лиры и Яна.'})));
}

function noteList(entries, empty) {
  if (!entries.length) return element('p','camp-empty',empty);
  const list = element('ul','camp-note-list');
  for (const {name,detail} of entries) {
    const item = element('li');
    item.append(element('strong','',name));
    if (detail) item.append(element('p','',detail));
    list.append(item);
  }
  return list;
}

function renderNotes(run) {
  let content;
  if (noteType==='pack') {
    content = noteList(inventory(run),'Рюкзак пуст. Первую находку можно взять в музее.');
  } else {
    const journal = state.log.filter(item=>item.type==='chronicle' || item.type==='field' &&
      /Хроники Центавра|Игровой полигон|Лестница к Семейным часам|Мастерская/.test(item.text)).slice(-24).reverse();
    content = noteList(journal.map(item=>({name:item.text})),'Здесь появятся записи о находках и пройденных заданиях.');
  }
  el('note-body').replaceChildren(content);
}

function openNotes(type) {
  pulse.pause();
  tether?.pause();
  chronis?.pause();
  noteType = type;
  el('note-title').textContent = type==='pack' ? 'Рюкзак' : 'Журнал путешествия';
  renderNotes(riverState(state.riverChronicle));
  notes.showModal();
}

function renderAtlas() {
  const run = riverState(state.riverChronicle);
  const found = clearedStops(run);
  const pack = inventory(run).length;
  const saved = target(state.campaignScreen??'');
  const unlocked = finished(run);
  const light = restoreLighthouse(state.lighthouse);
  const story = model(state.chronicles);
  const chapters = ['origin','bridge'].filter(id=>movieUnlocked(story,id)).length;
  const blueprints = workshopState(state.clockwork).wins.length;
  const training = Object.keys(games).filter(id=>savedRun(state,id).best>0).length;
  el('pack-count').textContent = String(pack);
  el('pack-count').hidden = !pack;
  el('overview').textContent = unlocked ? (light.signaled?'2':'1')+' / 2 земные главы пройдено' : found ? found+' / '+scenes.length+' остановок пройдено' : '';
  el('chapter-summary').textContent = finished(run) ? 'Глава пройдена · финал открыт' : found ? 'Следующая остановка · '+scenes[Math.min(found,scenes.length-1)].short : 'Музей, поезд, река и подземные рельсы.';
  el('lighthouse-summary').textContent = !unlocked ? 'Откроется после «Чаши приливов».'
    : light.signaled ? 'Переправа открыта · финал доступен'
    : light.braced || light.era==='past' ? 'Продолжить работу на маяке' : 'Восстанови путь к переправе.';
  el('stories-summary').textContent = chapters ? chapters+' / 2 главы пройдено' : 'Три эпохи и Семейные часы';
  el('workshop-summary').textContent = blueprints ? blueprints+' / 3 чертежей готово' : 'Лестница к Семейным часам';
  el('training-summary').textContent = training ? training+' / 5 заданий освоено' : 'Пять коротких вылазок';
  const resume = el('continue');
  const family = familyPaths(state.familyPaths);
  const letter = letterRun(state);
  el('letter-card').href = sceneById(letterNext(letter)).play;
  el('letter-summary').textContent = !letter.available?'Откроется после «Спящего модуля».':
    letter.shared?'Голоса сохранены на орбите.':'Знакомство у канала и расследование в трёх эпохах.';
  const finishedPath = saved.screen==='paths' && (!unlocked || familySceneStatus(family,saved.path)!=='ready') ||
    saved.screen==='letter' && letterStatus(letter,saved.letter)!=='ready' || saved.screen==='tether' && !resumeTether(saved) ||
    saved.screen==='chronis' && !resumeChronis(saved) ||
    saved.screen==='garden' && (!saved.story || gardenStatus(state,true)==='done' || gardenStatus(state,saved.workshop)==='locked');
  if (finishedPath || ['atlas','journey'].includes(saved.screen) || saved.screen==='lighthouse' && (light.signaled || !unlocked)) {
    resume.href = sceneById(mapProgress(state).next).play;
  } else resume.href = saved.hash;
  resume.textContent = saved.screen!=='atlas' || found ? 'Продолжить игру' : 'Начать с музея';
  if (notes.open) renderNotes(run);
}

function playFrame() {
  const line = frames[frame];
  const name = line.actor==='lira' ? 'Лира' : crew[line.actor].name;
  el('ending-image').src = filmArt(line.scene);
  el('ending-actor').src = line.actor==='lira' ? './art/crew/daughter.webp' : filmArt(line.actor);
  el('ending-line').textContent = name+' · «'+line.text+'»';
  el('ending-next').textContent = frame===frames.length-1 ? 'Готово' : 'Дальше';
}

function openEnding(chapter) {
  const lighthouse = chapter==='lighthouse';
  const unlocked = lighthouse ? lighthouseAvailable(state) && restoreLighthouse(state.lighthouse).signaled
    : finished(riverState(state.riverChronicle));
  if (!unlocked || film.open) return;
  frames = lighthouse ? lighthouseFilm : ending;
  el('ending-title').textContent = 'Мультсцена · '+(lighthouse ? lighthouseTitle : riverTitle);
  frame = 0;
  playFrame();
  film.showModal();
}

el('ending-next').onclick = ()=>{
  if (frame===frames.length-1) film.close();
  else {frame++;playFrame();}
};
el('pack-open').onclick = ()=>openNotes('pack');
el('log-open').onclick = ()=>openNotes('journal');

async function route() {
  const number = ++routeChange;
  const view = target(location.hash);
  const changed = currentHash!==view.hash;
  currentHash = view.hash;
  screen = view.screen;
  for (const panel of panels) panel.hidden = panel.dataset.campaignPanel!==screen;
  pulse.visible(view.mode);
  if (screen!=='tether') tether?.hide();
  if (screen!=='garden') garden?.hide();
  if (screen!=='chronis') chronis?.hide();
  if (screen==='routes') el('map-link').setAttribute('aria-current','page');
  else el('map-link').removeAttribute('aria-current');
  const active = panels.find(panel=>!panel.hidden);
  if (screen==='lighthouse') showLighthouse();
  if (screen==='routes') showRoutes(view.node);
  if (screen==='paths') showPaths(view.path);
  if (screen==='letter') showLetter(view.letter);
  const load = modules[screen];
  if (load) {
    try {
      const module = await load();
      if (number===routeChange && screen==='trace') module.showLightTrace(view.story);
      if (number===routeChange && screen==='tether') {
        tether ??= module.mountTether();
        tether.show(view.story);
      }
      if (number===routeChange && screen==='garden') {
        garden ??= module.mountGarden();
        garden.show(view.story,view.workshop);
      }
      if (number===routeChange && screen==='chronis') {
        chronis ??= module.mountChronis();
        await chronis.show(view.stamp);
      }
      if (number===routeChange && view.chapter && state.chronicles?.active!==view.chapter) await module.selectChapter(view.chapter);
    }
    catch (error) {
      active.setAttribute('aria-label','Раздел временно недоступен. Обнови страницу.');
      console.error(error);
      return;
    }
  }
  if (number!==routeChange) return;
  if (changed || view.choices) {
    if (view.choices) document.getElementById('ch-choices').scrollIntoView();
    else {
      window.scrollTo(0,0);
      const heading = view.node && sceneById(view.node) ? document.getElementById('route-detail-title')
        : [...active.querySelectorAll('h1, h2')].find(item=>!item.closest('[hidden]'));
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({preventScroll:true});
        if (view.node && matchMedia('(max-width:760px)').matches) heading.scrollIntoView({block:'center'});
      }
    }
  }
  const family = familyPaths(state.familyPaths);
  const canResume = screen==='paths' ? canOpenFamily(state) && familySceneStatus(family,view.path)!=='locked'
    : screen==='letter' ? letterStatus(letterRun(state),view.letter)!=='locked'
    : screen==='tether' ? resumeTether(view)
    : screen==='garden' ? view.story && gardenStatus(state,view.workshop)!=='locked'
    : screen==='chronis' ? resumeChronis(view)
    : screen==='lighthouse' ? lighthouseAvailable(state) : !['atlas','routes','trace','pulse'].includes(screen);
  if (canResume && state.campaignScreen!==view.hash) {
    void write(profile=>{profile.campaignScreen = view.hash;});
  }
}

mountRiverChapter(()=>openEnding('river'));
const showLighthouse = mountLighthouse(()=>openEnding('lighthouse'));
const showRoutes = mountRouteMap();
const showPaths = mountFamilyPaths();
const showLetter = mountLetter();
const pulse = mountPulse();
bus.addEventListener('change',()=>{
  renderAtlas();
  if (screen==='routes' && document.activeElement===document.body) showRoutes(target(location.hash).node);
});
renderAtlas();
window.addEventListener('hashchange',route);
void route();
