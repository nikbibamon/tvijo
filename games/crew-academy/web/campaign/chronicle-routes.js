import {eras,chapters} from '../chronicles/episodes.js';
import {model,movieUnlocked} from '../chronicles/progress.js';
import {scenes} from './river-story.js';
import {clearedStops,finished,riverState} from './river-progress.js';
import {eras as lighthouseEras,restoreLighthouse} from './lighthouse.js';
import {familyPaths,familySceneStatus} from './family-paths.js';
import {relayAwards} from './family-relay.js';
import {habitatAwards} from './habitat.js';
import {letterNext,letterRun,letterScenes,letterStatus,letterTitle} from './letter-adventure.js';
import {traceAward,traceStoryStatus} from './light-trace.js';
import {pulseAward} from './pulse-run.js';
import {pulseAwardEarned} from './pulse-waves.js';
import {tetherAward,tetherStoryStatus} from './tether.js';
import {benchRoute,gardenBadge,gardenRoute,gardenStatus} from './orbital-shift.js';
import {caseAwards,caseStatus,islandNode,pierNode,stampNode,stampRoute,stampStatus,storyRoute} from './chronics_centavra/case.js';

export const slices = [
  {id:'centaur',name:'Центавр',caption:'Царская семья'},
  {id:'earth',name:'Земля',caption:'Институт и Египет'},
  {id:'family',name:'Семьи',caption:'Два дома и два пути'},
  {id:'space',name:'Космос',caption:'Программа 2025'},
  {id:'letter',name:letterTitle,caption:'Параллельная история Яна'},
  {id:'arcade',name:'На время',caption:'Скоростной полигон'}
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
  {id:'selena-home',slice:'family',title:'Семья Селены',when:'Дом Селены · вечер',image:art('signal-room'),portrait:art('selena'),
    summary:'Селена ставит чашку чая рядом с приёмником. Лира ловит одно и то же эхо с двух антенн.',
    mechanic:'Открыть тетрадь Селены и прочитать её наблюдение.',play:'#selena-home'},
  {id:'orian-home',slice:'family',title:'Семья Ориана',when:'Дом Ориана · после ужина',image:art('engine-room'),portrait:art('orian'),
    summary:'За ужином в доме гаснет свет. Ян берёт фонарь и идёт с Орианом к ремонтному настилу.',
    mechanic:'Приготовить фонарь для Самолётика.',play:'#orian-home'},
  {id:'lira',slice:'family',title:'Лира · сигналы',when:'Путь Лиры',image:art('signal-room'),portrait:'./art/crew/daughter.webp',
    summary:'Лира учится различать импульсы и восстанавливает позывной станции.',
    mechanic:'Сверить два рисунка сигнала с образцами.',play:'#lira'},
  {id:'yan',slice:'family',title:'Ян · инженерия',when:'Путь Яна',image:art('engine-room'),portrait:'./art/crew/son.webp',
    summary:'Ян изучает схемы и готовит двигатель к точным манёврам.',
    mechanic:'Повернуть три контакта и запитать модуль тяги.',play:'#yan'},
  {id:'lira-relay',slice:'family',title:'Лира · карта эха',when:'Путь Лиры',image:art('signal-room'),portrait:'./art/crew/daughter.webp',
    summary:'Лира поднимает записи Селены и ищет ретранслятор для связи с орбитой.',
    mechanic:'Снять два пеленга и выбрать сектор, где сходятся их метки.',find:relayAwards.fix.name,play:'#lira-relay'},
  {id:'yan-duct',slice:'family',title:'Ян · воздушный обход',when:'Путь Яна',image:art('engine-room'),portrait:'./art/crew/son.webp',
    summary:'Ян остаётся на настиле, пока Самолётик проверяет контакты внутри двух узких каналов.',
    mechanic:'Пролететь через верхний и нижний люки. Включить оба переключателя.',find:relayAwards.ducts.name,play:'#yan-duct'},
  {id:'program',slice:'space',title:'Первая стыковка',when:'Космическая программа · 2025',image:art('orbital-2025'),
    summary:'Позывной Лиры даёт связь со станцией. Модуль Яна позволяет сбавить скорость перед кольцом.',
    mechanic:'Совместить капсулу с линией подхода и провести стыковку.',play:'#program'},
  {id:'relay-2025',slice:'space',title:'Связь с Землёй',when:'Космическая программа · 2025',image:art('orbital-2025'),
    summary:'После стыковки Лира и Ян входят в станцию. Центр управления ждёт подтверждения, но антенна и её питание отключены.',
    mechanic:'Повернуть антенну по координатам Лиры, подключить каналы по схеме Яна и передать сигнал.',
    find:relayAwards.contact.name,play:'#relay-2025'},
  {id:'habitat-2025',slice:'space',title:'Спящий модуль',when:'Космическая программа · 2025',image:art('habitat'),
    summary:'Земля приняла сигнал. Теперь экипажу нужно открыть жилой модуль станции.',
    mechanic:'Проверить люк Самолётиком и провести экипаж одним аккумулятором через главный шлюз или сервисный коридор.',
    find:habitatAwards.key.name,play:'#habitat-2025'},
  {id:'trace-2025',slice:'space',title:'Лира · Световой след',when:'Орбита · 2025 и 2041',image:art('orbital-2025'),portrait:'./art/crew/daughter.webp',
    summary:'Сигнал из 2041 года помогает Лире найти путь к антенне.',
    mechanic:'Провести свет через метки, а через Семейные часы перейти в 2041 год.',
    find:traceAward.name,play:'#trace-2025'},
  {id:'tether-2025',slice:'space',title:'Ян · Тросовой переход',when:'Орбита · 2025',image:art('orbital-2025'),portrait:'./art/crew/son.webp',
    summary:'По карте Лиры Ян выбирает шлюз и ставит опору снаружи станции.',
    mechanic:'Удерживай трос, отпусти в подходящий момент и долети по инерции.',
    find:tetherAward.name,play:'#tether-2025'},
  {id:'greenhouse-2025',slice:'space',detour:true,title:'Оранжерея станции',when:'Орбита · 2025',image:art('orbital-greenhouse'),
    summary:'Лира заметила, что один лоток мигает, а второй заливает водой.',
    mechanic:'Найди неисправный лоток, доставь кассету с ростками и направь воду через свободный отвод.',play:gardenRoute},
  {id:'orbit-workshop',slice:'space',detour:true,title:'Мастерская орбиты',when:'Орбита · 2025',image:art('engine-room'),
    summary:'Ян оставил одно свободное крепление. Реши, какую работу поручить станции.',
    mechanic:'Собери курьера или фильтр и испытай модуль на следующей смене.',find:gardenBadge.name,play:benchRoute},
  ...letterScenes,
  {id:pierNode,slice:'letter',title:'Причал, которого нет',when:'Северный канал · 2025',
    image:'./campaign/chronics_centavra/art/arch-2025.webp',summary:'Два звонка приводят Яна и Элину к следам старого причала.',
    mechanic:'Предъяви запись, сверь оттиск и линию воды, найди лоцманский диск.',find:caseAwards.disc.name,play:storyRoute},
  {id:islandNode,slice:'letter',title:'Остров двух приливов',when:'Остров · 1716',
    image:'./campaign/chronics_centavra/art/harbor.webp',summary:'Герои находят мастера по трём насечкам и открывают путь шхуне.',
    mechanic:'Проведи шлюпку мимо рифов, зажги маяк и оставь схему для будущих лоцманов.',find:caseAwards.scheme.name,play:storyRoute},
  {id:stampNode,slice:'letter',detour:true,title:caseAwards.stamp.name,when:'Архив у канала · 2025',
    image:'./campaign/chronics_centavra/art/archive.webp',summary:'Расположение насечек на оттиске помогает найти настил Руты в 1716 году.',
    mechanic:'Найди оттиск и лоцманский диск, затем совмести две точки и риску со старым снимком.',find:caseAwards.stamp.name,play:stampRoute},
  {id:'pulse-run',slice:'arcade',title:'Импульсный отсек',when:'Полигон Академии',image:art('habitat'),
    portrait:'./art/crew/robot.webp',summary:'Робот удерживает отсек против всё более многочисленных волн дронов.',
    mechanic:'Ставь бомбы, уходи за угол и отключи 12 дронов. Каждая новая волна усиливает взрыв до пяти клеток.',
    find:pulseAward.name,play:'#pulse-run'}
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
  edge('yan','program','Тяга для манёвра у причала'),
  edge('lira','lira-relay','Позывной помогает найти нужный ретранслятор'),
  edge('yan','yan-duct','Модуль тяги питает Самолётика в каналах'),
  edge('program','relay-2025','После стыковки открыт вход в станцию'),
  edge('lira-relay','relay-2025','Координаты определяют положение антенны'),
  edge('yan-duct','relay-2025','Схема определяет порядок питания'),
  edge('relay-2025','habitat-2025','В ответ на сигнал Земля просит открыть жилой отсек'),
  edge('habitat-2025','trace-2025','В жилом модуле Лира обнаруживает сигнал будущей станции'),
  edge('trace-2025','tether-2025','Схема Лиры показывает Яну открытый шлюз внешней фермы'),
  edge('tether-2025','greenhouse-2025','После проверки антенны Лира вызывает Яна в оранжерею'),
  edge('greenhouse-2025','orbit-workshop','Два выполненных заказа открывают верстак'),
  edge('habitat-2025','archive-1998','Письмо из жилого модуля приводит Яна к архиву'),
  edge('archive-1998','canal-1968','Штамп Северного канала подсказывает год на Семейных часах'),
  edge('canal-1968','return-1998','Капсула остаётся над уровнем воды до возвращения'),
  edge('return-1998','voices-2025','Ян привозит Лире голоса Северного канала'),
  edge('voices-2025',pierNode,'Лира слышит на записи два звонка'),
  edge(pierNode,islandNode,'По насечкам диска Часы находят 1716 год'),
  edge(pierNode,stampNode,'После находки диска Элина сравнивает снимок и оттиск'),
  edge(stampNode,islandNode,'Правая риска указывает на настил Руты'),
  edge(islandNode,pierNode,'Следы на плите сохраняются к 2025 году')
];
export const related = id=>links.filter(link=>link.from===id||link.to===id);
const familyOrder = ['separation','program','selena-home','lira','lira-relay','orian-home','yan','yan-duct','relay-2025','habitat-2025'];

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
  for (const id of familyOrder) items.set(id,found?familySceneStatus(family,id):'locked');
  items.set('trace-2025',traceStoryStatus(profile));
  items.set('tether-2025',tetherStoryStatus(profile));
  items.set('greenhouse-2025',gardenStatus(profile));
  items.set('orbit-workshop',gardenStatus(profile,true));
  const letter = letterRun(profile);
  for (const {id} of letterScenes) items.set(id,letterStatus(letter,id));
  items.set(pierNode,caseStatus(profile));
  items.set(islandNode,caseStatus(profile,true));
  items.set(stampNode,stampStatus(profile));
  items.set('pulse-run',pulseAwardEarned(profile)?'done':'ready');
  const caseNext = [pierNode,islandNode].find(id=>items.get(id)==='ready');
  const next = found ? familyOrder.find(id=>items.get(id)==='ready')??caseNext??letterNext(letter)
    : earth[Math.min(stopped,earth.length-1)].id;
  return {items,next};
}
