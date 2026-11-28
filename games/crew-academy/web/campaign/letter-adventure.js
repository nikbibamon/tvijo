import {canOpenFamily,familyPaths} from './family-paths.js';

export const letterTitle = 'Письмо без даты';
export const letterAwards = {
  letter:{name:letterTitle,detail:'Элина узнала на печати клеймо насосной Северного канала.'},
  capsule:{name:'Капсула голосов',detail:'Запись жителей Северного канала, которую Ян и Элина уберегли от воды.'}
};

export const letterScenes = [
  {id:'archive-1998',slice:'letter',play:'#letter/1998',title:'Знакомство у архива',
    when:'Северный канал · 1998',image:'./campaign/art/letter-courtyard.webp',portrait:'./campaign/art/elina.webp',
    summary:'Ян находит в жилом модуле конверт без даты. Семейные часы приводят его к архиву Северного канала, где Элина собирает старые записи.',
    mechanic:'Показать Элине письмо, осмотреть печать и найти её клеймо в служебном журнале.',find:letterAwards.letter.name},
  {id:'canal-1968',slice:'letter',play:'#letter/1968',title:'Капсула до подъёма воды',
    when:'Северный канал · 1968',image:'./campaign/art/letter-waterworks.webp',portrait:'./art/crew/son.webp',
    summary:'Ян и Элина переводят Семейные часы на 1968 год, когда насосная ещё работала. В лотке пневмопочты осталась капсула архива.',
    mechanic:'Осмотреть след воды, выставить стрелку и отправить капсулу в сухой ящик.'},
  {id:'return-1998',slice:'letter',play:'#letter/return',title:'Условились на четверг',
    when:'Северный канал · возвращение в 1998',image:'./campaign/art/letter-courtyard.webp',portrait:'./campaign/art/elina.webp',
    summary:'Герои возвращаются к архиву. Теперь у них есть шанс найти капсулу, которую они оставили в прошлом.',
    mechanic:'Открыть архивный ящик и узнать, что осталось на записи.',find:letterAwards.capsule.name},
  {id:'voices-2025',slice:'letter',play:'#letter/2025',title:'Голоса на орбите',
    when:'Космическая программа · 2025',image:'./campaign/art/habitat.webp',portrait:'./art/crew/daughter.webp',
    summary:'Ян возвращается на орбитальную станцию. Лира готовит архивную копию записи Северного канала.',
    mechanic:'Передать Лире капсулу и записать результат в журнал экспедиции.'}
];

export const evidence = [
  {id:'seal',name:'Печать письма',detail:'На печати две точки над волной.',spot:[50,61]},
  {id:'ledger',name:'Служебный журнал',detail:'Башня — звезда. Касса — ключ. Насосная — две точки над волной. Страница насосной датирована 1968 годом.',spot:[80,61]}
];

const era = {archive:'archive-1998',canal:'canal-1968',back:'return-1998',orbit:'voices-2025'};

function restoreLetter(raw, available) {
  const data = available && raw?.v===1?raw:{};
  const met = data.met===true;
  const clues = met && Array.isArray(data.clues)?evidence.map(clue=>clue.id).filter(id=>data.clues.includes(id)):[];
  const decoded = clues.length===evidence.length && data.decoded===true;
  const surveyed = decoded && data.surveyed===true;
  const route = surveyed && ['low','high'].includes(data.route)?data.route:null;
  const sent = route==='high' && data.sent===true;
  const recovered = sent && data.recovered===true;
  const shared = recovered && data.shared===true;
  return {v:1,available,met,clues,decoded,surveyed,route,sent,recovered,shared};
}

export function letterRun(profile) {
  const open = canOpenFamily(profile) && familyPaths(profile.familyPaths).habitat.wins.length>0;
  return restoreLetter(profile.yanLetter,open);
}

export function letterNext(run) {
  if (!run.decoded) return era.archive;
  if (!run.sent) return era.canal;
  if (!run.recovered) return era.back;
  return era.orbit;
}

export function letterStatus(run,id) {
  if (!run.available) return 'locked';
  const next = letterScenes.findIndex(scene=>scene.id===letterNext(run));
  const node = letterScenes.findIndex(scene=>scene.id===id);
  if (node<0 || node>next) return 'locked';
  return node<next || run.shared?'done':'ready';
}

export function letterAction(profile,id,input) {
  const run = letterRun(profile);
  const reply = (message='',motion)=>({run,message,motion});
  function keep(changes,message,entry,motion) {
    const next = {...run,...changes};
    const {available,...save} = next;
    profile.yanLetter = save;
    return {run:next,message,entry,motion};
  }
  if (letterStatus(run,id)!=='ready') return reply();

  if (id===era.archive) {
    if (!run.met) {
      return input==='meet'?keep({met:true},'Элина освобождает место на столе для письма.',
        'Письмо без даты · Ян познакомился с Элиной в архиве Северного канала.') : reply();
    }
    if (evidence.some(clue=>clue.id===input) && !run.clues.includes(input)) {
      return keep({clues:[...run.clues,input]},'Улика добавлена в блокнот.');
    }
    if (run.clues.length!==evidence.length || !['tower','cash','canal'].includes(input)) return reply();
    return input==='canal'?keep({decoded:true},'Печать совпала. На Семейных часах доступен 1968 год.') :
      reply('Здесь другая метка. Сверь печать с записями в журнале.','wrong');
  }
  if (id===era.canal) {
    if (input==='survey' && !run.surveyed) {
      return keep({surveyed:true},'На стене видна граница паводка. Нижняя ниша под ней.');
    }
    if (!run.surveyed) return reply();
    if (input==='low' || input==='high') return keep({route:input},'Стрелка направлена '+(input==='low'?'к нижней нише.':'к верхнему ящику.'));
    if (input==='undo' && run.route) return keep({route:null},'Стрелка вернулась в среднее положение.');
    if (input!=='send' || !run.route) return reply();
    return run.route==='high'?keep({sent:true},'Капсула поднялась над отметкой воды.',
      'Письмо без даты · Ян и Элина отправили капсулу в сухой ящик в 1968-м.','send') :
      reply('Элина: «У ниши уже мокрый край». Капсула вернулась в лоток.','return');
  }
  if (id===era.back && input==='recover') {
    return keep({recovered:true},'В сухом ящике сохранилась запись.',
      'Письмо без даты · в 1998-м Ян и Элина нашли капсулу и договорились о свидании в четверг.','recover');
  }
  if (id===era.orbit && input==='share') {
    return keep({shared:true},'Лира сохранила копию записи на станции.',
      'Письмо без даты · голоса Северного канала сохранены в орбитальном архиве.','share');
  }
  return reply();
}
