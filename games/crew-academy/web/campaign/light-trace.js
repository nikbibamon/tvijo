import {canOpenFamily, familyPaths} from './family-paths.js';

function diagram(id, name, charge, rows) {
  const cells = rows.join('').split('');
  return {
    id, name, charge, cells, columns: rows[0].length,
    source: cells.indexOf('S'), antenna: cells.indexOf('B'),
    relays: cells.filter(cell => cell === '1' || cell === '2').length
  };
}

export const traceLevels = [
  diagram('link', 'Проверка линии', 8, [
    '#..#B',
    '#.##.',
    'S.1..',
    '##..#'
  ]),
  diagram('branch', 'Развилка', 11, [
    '###..B',
    '#..##.',
    'S.1...',
    '#..#2.',
    '###...'
  ]),
  diagram('orbit', 'След из 2041-го', 13, [
    '..#..B',
    '.##.nn',
    'S.pT.n',
    '#.1#2.',
    '###...'
  ])
];

export const traceAward = {
  name: 'Маршрут орбитальной антенны',
  detail: 'Лира совместила схемы станции 2025 и 2041 годов. Ян сможет сверить с этой картой точки крепления.'
};

const orbit = traceLevels.at(-1);
const deltas = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]};

export function traceReadout(level, path) {
  return {
    end: path.at(-1),
    charge: level.charge - path.length + 1,
    relays: path.filter(cell => level.cells[cell] === '1' || level.cells[cell] === '2').length,
    era: path.some(cell => level.cells[cell] === 'T') ? 2041 : 2025,
    won: path.at(-1) === level.antenna
  };
}

function step(level, path, cell) {
  const {end, charge, relays, era, won} = traceReadout(level, path);
  if (cell === end) return {path};
  if (cell === path.at(-2)) return {path: path.slice(0, -1)};
  const tile = level.cells[cell];
  const dx = Math.abs(cell % level.columns - end % level.columns);
  const dy = Math.abs(Math.floor(cell / level.columns) - Math.floor(end / level.columns));
  const stop = message => ({path, message});
  if (won || !tile || dx + dy !== 1) return stop('Выбери клетку рядом с концом следа.');
  if (tile === '#') return stop('Здесь обшивка. Проведи след по соседнему каналу.');
  if (path.includes(cell)) return stop('Эта клетка уже в цепи. Отступи на шаг.');
  if (!charge) return stop('Заряд кончился. Укороти путь или начни заново.');
  if ((tile === 'p' && era !== 2025) || (tile === 'n' && era !== 2041)) {
    return stop('Этот канал открыт только в ' + (tile === 'p' ? '2025' : '2041') + ' году.');
  }
  if (tile === '2' && relays === 0) return stop('Сначала проведи сигнал через метку 1.');
  if (tile === 'B' && (relays !== level.relays || (level === orbit && era !== 2041))) {
    return stop(relays !== level.relays ? 'До антенны нужно включить все метки по порядку.' : 'Переведи часы в 2041 год.');
  }
  return {path: [...path, cell]};
}

function restorePath(level, raw) {
  let path = [level.source];
  if (!Array.isArray(raw) || raw[0] !== level.source) return path;
  for (const cell of raw.slice(1, level.charge + 1)) {
    if (!Number.isInteger(cell)) break;
    const next = step(level, path, cell).path;
    if (next.length !== path.length + 1) break;
    path = next;
  }
  return path;
}

export function traceStoryStatus(profile) {
  if (!canOpenFamily(profile) || !familyPaths(profile.familyPaths).habitat.wins.length) return 'locked';
  return restorePath(orbit, profile.lightTrace?.route).at(-1) === orbit.antenna ? 'done' : 'ready';
}

export function traceView(profile, story = false) {
  const saved = profile.lightTrace;
  const best = Object.fromEntries(traceLevels.flatMap(({id, charge}) => {
    const steps = saved?.best?.[id];
    return Number.isInteger(steps) && steps > 0 && steps <= charge ? [[id, steps]] : [];
  }));
  if (story) return {
    level: orbit, path: restorePath(orbit, saved?.storyPath), best, storyStatus: traceStoryStatus(profile)
  };
  const unlock = traceLevels.findIndex(({id}) => !best[id]);
  const picked = traceLevels.findIndex(({id}) => id === saved?.level);
  const level = traceLevels[picked >= 0 && (unlock < 0 || picked <= unlock) ? picked : 0];
  return {level, path: restorePath(level, saved?.path), best};
}

export function traceAction(profile, story, input) {
  const view = traceView(profile, story);
  const {level, best} = view;
  if (view.storyStatus === 'locked') return view;
  const keep = (picked, path) => {
    const won = path.at(-1) === picked.antenna;
    let entry;
    if (story) {
      profile.lightTrace = {...profile.lightTrace, storyPath: path};
      if (won && view.storyStatus !== 'done') {
        profile.lightTrace.route = path;
        entry = 'Лира соединила антенну через два времени. Маршрут орбитальной антенны в рюкзаке.';
      }
    } else {
      if (won) best[picked.id] = Math.min(best[picked.id] ?? Infinity, path.length - 1);
      profile.lightTrace = {...profile.lightTrace, level: picked.id, path, best};
    }
    return {...view, level: picked, path, storyStatus: entry ? 'done' : view.storyStatus, entry};
  };
  if (input.type === 'level' && !story) {
    const index = traceLevels.findIndex(entry => entry.id === input.id);
    if (index >= 0 && traceLevels.slice(0, index).every(({id}) => best[id])) {
      const picked = traceLevels[index];
      if (picked !== level) return keep(picked, [picked.source]);
    }
    return view;
  }
  if (input.type === 'undo') return view.path.length > 1 ? keep(level, view.path.slice(0, -1)) : view;
  if (input.type === 'reset') return keep(level, [level.source]);

  let cell = input.cell;
  if (input.type === 'direction') {
    const delta = deltas[input.key];
    if (!delta) return view;
    const end = view.path.at(-1);
    const column = end % level.columns + delta[0];
    if (column < 0 || column >= level.columns) return view;
    cell = end + delta[0] + delta[1] * level.columns;
  }
  if (!Number.isInteger(cell)) return view;
  const next = step(level, view.path, cell);
  return next.path === view.path ? {...view, message: next.message} : keep(level, next.path);
}
