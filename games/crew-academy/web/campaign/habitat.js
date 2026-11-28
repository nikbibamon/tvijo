export const habitatAwards = {
  key:{name:'Ключ жилого модуля',detail:'Открывает жилой модуль орбитальной станции.'},
  record:{name:'Запись об отключении',detail:'Дежурный инженер перевёл жилой модуль в резерв после обрыва связи.'}
};

export const sockets = [
  {id:'main',name:'Привод шлюза',detail:'Удерживает главный шлюз открытым.'},
  {id:'latch',name:'Замок люка',detail:'Защёлка держит люк открытым после снятия питания.'},
  {id:'lamp',name:'Свет в проходе',detail:'Освещает сервисный коридор.'}
];

const routes = ['main','service'];
const initial = {socket:'rack',latched:false};
const routeFor = {'enter-main':'main','enter-service':'service'};

function restoreSetup(raw) {
  if (raw?.socket!=='rack' && !sockets.some(({id})=>raw?.socket===id)) return null;
  return {socket:raw.socket,latched:raw.socket==='latch' || raw.latched===true};
}

export function openPassages(run) {
  return {main:run.socket==='main',service:run.latched && run.socket==='lamp'};
}

export function restoreHabitat(raw, available) {
  const scanned = available && raw?.scanned===true;
  if (!scanned) return {scanned:false,...initial,previous:null,result:null,wins:[]};
  const setup = restoreSetup(raw)??initial;
  const previous = restoreSetup(raw.previous);
  const wins = Array.isArray(raw.wins)?routes.filter(route=>raw.wins.includes(route)):[];
  const result = wins.includes(raw.result) && openPassages(setup)[raw.result] ? raw.result : null;
  return {scanned,...setup,previous,result,wins};
}

export function habitatAction(run, input) {
  const reply = (message='')=>({habitat:run,message});
  const keep = (change,message,entry,motion)=>({habitat:{...run,...change},message,entry,motion});

  if (!run.scanned) {
    return input==='scan' ? keep({scanned:true},'Самолётик пролетел через вентиляцию и нашёл сервисный люк.',null,'scan')
      : reply('Сначала отправь Самолётика к датчику.');
  }
  if (run.result) {
    return input==='replay' ? keep({...initial,previous:null,result:null},'Аккумулятор вернулся на стойку. Оба пути можно проверить снова.')
      : reply();
  }
  if (input==='undo') {
    return run.previous ? keep({...run.previous,previous:null},'Предыдущее положение аккумулятора восстановлено.',null,'power')
      : reply();
  }
  if (input==='reset') {
    return keep({...initial,previous:null},'Аккумулятор на стойке. Люк снова закрыт.',null,'power');
  }
  if (sockets.some(({id})=>id===input)) {
    if (run.socket===input) return reply();
    const {socket,latched} = run;
    const message = {
      main:'Главный шлюз открыт. Приводу нужно постоянное питание.',
      latch:'Сервисный люк открыт. Защёлка удержит его после переноса аккумулятора.',
      lamp:latched ? 'Сервисный проход освещён. Теперь по нему можно пройти.'
        : 'Свет горит за закрытым люком. Ян: «По крайней мере, теперь видно, что он закрыт».'
    };
    return keep({socket:input,latched:latched || input==='latch',previous:{socket,latched}},message[input],null,'power');
  }

  const route = Object.hasOwn(routeFor,input)?routeFor[input]:null;
  if (!route) return reply();
  if (!openPassages(run)[route]) {
    return reply(route==='main'?'Подключи аккумулятор к приводу главного шлюза.':
      'Чтобы пройти, открой сервисный люк и освети проход.');
  }
  const found = route==='service';
  const known = run.wins.includes(route);
  const entry = found ? 'Спящий модуль · экипаж прошёл сервисным коридором и нашёл запись об отключении.'
    : 'Спящий модуль · экипаж открыл жилой модуль через главный шлюз.';
  return keep({result:route,wins:known?run.wins:[...run.wins,route]},
    found?'Дежурный оставил запись у сервисного входа. Жилой модуль открыт.':'Жилой модуль открыт. В каютах зажёгся свет.',
    known?null:entry,'enter');
}
