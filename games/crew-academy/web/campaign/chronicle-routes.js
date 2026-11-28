import {eras,chapters} from '../chronicles/episodes.js';
import {model,movieUnlocked} from '../chronicles/progress.js';
import {scenes} from './river-story.js';
import {clearedStops,finished,riverState} from './river-progress.js';
import {eras as lighthouseEras,restoreLighthouse} from './lighthouse.js';
import {calls,canLaunch,familyPaths} from './family-paths.js';

export const slices = [
  {id:'centaur',name:'Центавр',caption:'Царская семья'},
  {id:'earth',name:'Земля',caption:'Институт и Египет'},
  {id:'family',name:'Семьи',caption:'Два дома и два пути'},
  {id:'space',name:'Космос',caption:'Программа 2025'}
];

const art = id=>'./campaign/art/'+id+'.webp';
const royalNotes = {
  palace:'Ориан и Селена, Семейные часы и пропавшее завтра.',
  harbor:'Лунная линза переводит знаки в свет.',
  canopy:'Таи показывает, как находка из одной эпохи помогает другой.'
};
const royals = Object.entries(eras).map(([id,era])=>({
  id, slice:'centaur', title:era.name, when:'Центавр · '+era.year,
  image:'./chronicles/art/'+id+'.webp', summary:royalNotes[id],
  play:id==='canopy'?'#stories/bridge':'#stories/origin',
  mechanic:id==='canopy'?chapters.bridge.summary:chapters.origin.summary
}));
const earth = scenes.map(scene=>({
  id:scene.id, slice:'earth', title:scene.title, when:scene.place+' · '+scene.year,
  image:art(scene.id), summary:scene.line, mechanic:scene.goal, find:scene.item?.name, play:'#journey'
}));
const lighthouse = Object.entries(lighthouseEras).map(([era,entry])=>({
  id:'light-'+era, slice:'earth', detour:true, title:era==='past'?'Маяк в прошлом':'Маяк в будущем',
  when:'Прыжок во времени · '+entry.year, image:art(entry.art), summary:entry.alt, play:'#lighthouse',
  mechanic:era==='past'?'Закрепить маховик на сухом причале.':'Запустить Самолётика в два люка и направить свет зеркалами.'
}));

export const nodes = [
  ...royals,...earth,...lighthouse,
  {id:'separation',slice:'family',title:'Расставание',when:'Земная семейная линия',image:art('two-homes'),
    summary:'После экспедиции Ориан и Селена выбирают разные дороги. У каждого начинается своя семейная история.',
    mechanic:'Открыть две семейные ветки.',play:'#family'},
  {id:'selena-home',slice:'family',title:'Семья Селены',when:'Линия Селены',image:art('two-homes'),portrait:art('selena'),
    summary:'Селена вступает в новый брак. Лира начинает изучать сигналы по её тетрадям.',
    mechanic:'Семейное воспоминание открывает лабораторию Лиры.',play:'#family'},
  {id:'orian-home',slice:'family',title:'Семья Ориана',when:'Линия Ориана',image:art('two-homes'),portrait:art('orian'),
    summary:'У Ориана новый брак и свой дом. Ян проводит первые опыты в его мастерской.',
    mechanic:'Семейное воспоминание открывает мастерскую Яна.',play:'#family'},
  {id:'lira',slice:'family',title:'Лира · сигналы',when:'Путь Лиры',image:art('signal-room'),portrait:'./art/crew/daughter.webp',
    summary:'Лира учится различать импульсы и восстанавливает позывной станции.',
    mechanic:'Сверить два рисунка сигнала с образцами.',play:'#lira'},
  {id:'yan',slice:'family',title:'Ян · инженерия',when:'Путь Яна',image:art('engine-room'),portrait:'./art/crew/son.webp',
    summary:'Ян изучает схемы и готовит двигатель к точным манёврам.',
    mechanic:'Повернуть три контакта и запитать модуль тяги.',play:'#yan'},
  {id:'program',slice:'space',title:'Первая стыковка',when:'Космическая программа · 2025',image:art('orbital-2025'),
    summary:'Позывной Лиры даёт связь со станцией. Модуль Яна позволяет сбавить скорость перед кольцом.',
    mechanic:'Совместить капсулу с линией подхода и провести стыковку.',play:'#program'}
];
const index = new Map(nodes.map(node=>[node.id,node]));
export const sceneById = id=>index.get(id);
const edge = (from,to,reason)=>({from,to,reason});
export const links = [
  edge('palace','harbor','Семейные часы открывают гавань'),
  edge('harbor','canopy','Линза указывает дорогу к Таи'),
  edge('canopy','palace','Семя будущего возвращает ход часов'),
  edge('palace','museum','Часы показывают земное воспоминание'),
  ...earth.slice(1).map((node,i)=>edge(earth[i].id,node.id,'Следующая остановка экспедиции')),
  edge('vault','light-future','Оттиск указывает на затопленный маяк'),
  edge('light-future','light-past','Часы возвращают семью в 1941 год'),
  edge('light-past','light-future','Маховик меняет будущее'),
  edge('vault','separation','После экспедиции начинается семейная линия'),
  edge('separation','selena-home','У Селены появляется новая семья'),
  edge('separation','orian-home','У Ориана появляется новая семья'),
  edge('selena-home','lira','Тетради Селены ведут Лиру к сигналам'),
  edge('orian-home','yan','Мастерская помогает Яну стать инженером'),
  edge('lira','program','Позывной для связи со станцией'),
  edge('yan','program','Тяга для манёвра у причала')
];
export const related = id=>links.filter(link=>link.from===id||link.to===id);

export function mapProgress(profile) {
  const river = riverState(profile.riverChronicle);
  const stopped = clearedStops(river);
  const found = finished(river);
  const light = restoreLighthouse(profile.lighthouse);
  const family = familyPaths(found?profile.familyPaths:null);
  const royal = model(profile.chronicles);
  const items = new Map(royals.map(node=>[node.id,movieUnlocked(royal,node.id==='canopy'?'bridge':'origin')?'done':'ready']));
  earth.forEach((node,i)=>items.set(node.id,i<stopped?'done':i===river.step?'ready':'locked'));
  items.set('light-past',!found?'locked':light.braced?'done':'ready');
  items.set('light-future',!found?'locked':light.signaled?'done':'ready');
  for (const id of ['separation','selena-home','orian-home']) items.set(id,!found?'locked':family.opened?'done':'ready');
  items.set('lira',!family.opened?'locked':family.call===calls.length?'done':'ready');
  items.set('yan',!family.opened?'locked':family.powered?'done':'ready');
  items.set('program',!canLaunch(family)?'locked':family.dock.result==='landed'?'done':'ready');
  return {
    items,
    next:!found?earth[Math.min(stopped,earth.length-1)].id:!family.opened?'separation':
      family.call<calls.length?'lira':!family.powered?'yan':'program'
  };
}
