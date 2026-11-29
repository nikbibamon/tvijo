import {note, state, write} from '../tvijoService.js';
import {element} from '../playground/boards.js';
import {traceAction, traceAward, traceLevels, traceReadout, traceView} from './light-trace.js';

const tiles = {
  S: ['Источник', '●'], B: ['Антенна', '◎'], '#': ['Обшивка', ''], '.': ['Канал', '·'],
  '1': ['Метка 1', '1'], '2': ['Метка 2', '2'], T: ['Часы · переход в 2041 год', '⧖'],
  p: ['Канал 2025 года', '25'], n: ['Канал 2041 года', '41']
};
const hints = [
  'От источника веди линию вправо через метку 1, затем подними её к антенне.',
  'Метка 2 ниже прямого канала. Сделай крюк через неё, прежде чем подниматься к антенне.',
  'Сначала спустись к метке 1. Вернись наверх через канал 25 и проведи линию через часы.'
];

function mount() {
  const el = id => document.getElementById('trace-' + id);
  const board = el('board');
  const root = document.getElementById('camp-trace');
  let story, run, painted, revision = 0;
  let cells = [], drag = null;

  const buttons = traceLevels.map((level, index) => {
    const option = element('button', 'camp-button trace-level', String(index + 1));
    option.type = 'button';
    option.setAttribute('aria-label', level.name);
    option.onclick = () => perform({type: 'level', id: level.id});
    el('levels').append(option);
    return option;
  });

  function layOut(level) {
    board.style.setProperty('--columns', level.columns);
    cells = level.cells.map((tile, index) => {
      const cell = element('div', 'trace-cell');
      cell.dataset.cell = String(index);
      cell.dataset.tile = tile;
      cell.setAttribute('aria-hidden', 'true');
      cell.append(element('i', 'trace-beam'), element('span', 'trace-mark', tiles[tile][1]));
      return cell;
    });
    board.replaceChildren(...cells);
    painted = level;
  }

  function paint(level, path, {end, era}) {
    if (painted !== level) layOut(level);
    for (const [index, cell] of cells.entries()) {
      cell.removeAttribute('data-arms');
      cell.toggleAttribute('data-lit', path.includes(index));
      cell.toggleAttribute('data-end', index === end);
      const tile = level.cells[index];
      cell.toggleAttribute('data-closed', (tile === 'p' && era !== 2025) || (tile === 'n' && era !== 2041));
    }
    for (const [index, cell] of path.entries()) {
      const arms = [path[index - 1], path[index + 1]].map(neighbor => {
        const delta = neighbor - cell;
        if (delta === -1) return 'left';
        if (delta === 1) return 'right';
        if (delta === -level.columns) return 'up';
        if (delta === level.columns) return 'down';
        return '';
      }).filter(Boolean);
      if (arms.length) cells[cell].dataset.arms = arms.join(' ');
    }
  }

  function render(say = '') {
    const {level, path, best, storyStatus} = run;
    const current = traceLevels.indexOf(level);
    const locked = storyStatus === 'locked';
    el('locked').hidden = !locked;
    el('console').hidden = locked;
    el('levels').hidden = story;
    el('back').href = story ? '#routes/trace-2025' : '#atlas';
    el('back').textContent = story ? 'К карте хроник' : 'К хроникам';
    el('intro').textContent = story
      ? 'На станции 2025 года Лира поймала сигнал из 2041-го. Совмести схемы двух лет и передай Яну карту антенны.'
      : 'Соедини источник с антенной через пронумерованные метки. Веди пальцем, нажимай соседние клетки или используй стрелки.';
    if (locked) return;
    const readout = traceReadout(level, path);
    const {end, charge, relays, era, won} = readout;
    paint(level, path, readout);
    el('name').textContent = level.name;
    el('era').textContent = String(era);
    el('charge').textContent = charge + ' / ' + level.charge;
    el('relays').textContent = relays + ' / ' + level.relays;
    el('instructions').textContent = level === traceLevels.at(-1)
      ? 'Пройди метки по порядку. ⧖ переводит часы в 2041 год. Каналы 25 и 41 открыты в свой год.'
      : '● Источник · Пройди метки по порядку · ◎ Антенна';
    el('undo').disabled = path.length === 1;
    el('reset').disabled = path.length === 1;
    el('next').hidden = story || !won || current === traceLevels.length - 1;
    el('next').onclick = () => perform({type: 'level', id: traceLevels[current + 1]?.id});
    el('result').hidden = !won;
    document.getElementById('trace-to-tether').hidden = !story || storyStatus!=='done';
    el('result').textContent = story
      ? traceAward.name + ' в рюкзаке.'
      : 'Антенна на связи. Рекорд этой схемы — ' + best[level.id] + ' ходов.';
    el('status').textContent = say || (!won && charge === 0 ? 'Заряд закончился. Сделай шаг назад.' : '');
    const column = end % level.columns + 1;
    const row = Math.floor(end / level.columns) + 1;
    const nearby = [
      ['Вверх', end - level.columns], ['Вправо', column < level.columns ? end + 1 : -1],
      ['Вниз', end + level.columns], ['Влево', column > 1 ? end - 1 : -1]
    ].map(([direction, cell]) => direction + ': ' + (tiles[level.cells[cell]]?.[0] ?? 'край')).join(', ');
    const position = 'Строка ' + row + ', столбец ' + column + ', ' + tiles[level.cells[end]][0];
    board.setAttribute('aria-label', 'Поле ' + level.name + '. ' + position + '. ' + nearby + '.');
    for (const [index, button] of buttons.entries()) {
      const {id, name} = traceLevels[index];
      button.disabled = index > 0 && !best[traceLevels[index - 1].id];
      button.setAttribute('aria-pressed', String(index === current));
      button.setAttribute('aria-label', best[id] ? name + ', пройдено' : name);
      button.toggleAttribute('data-done', Boolean(best[id]));
    }
  }

  async function perform(input) {
    const version = revision;
    const isStory = story;
    try {
      const changed = await write(profile => {
        const result = traceAction(profile, isStory, input);
        if (result.entry) note(profile, 'chronicle', result.entry);
        return result;
      });
      if (root.hidden || version !== revision) return;
      const wasWon = traceReadout(run.level, run.path).won;
      run = changed;
      render(changed.message);
      if (wasWon && input.type === 'level' && document.activeElement === document.body) board.focus();
    } catch {
      if (!root.hidden) el('status').textContent = 'Ход не сохранился. Повтори его.';
    }
  }

  function enterCell(target) {
    const cell = target?.closest('[data-cell]');
    if (!cell || !board.contains(cell)) return;
    const index = Number(cell.dataset.cell);
    if (index === drag.cell) return;
    drag.cell = index;
    void perform({type: 'cell', cell: index});
  }

  board.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0) return;
    board.focus({preventScroll: true});
    board.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    enterCell(event.target);
  });
  board.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const samples = Math.min(40, Math.max(1, Math.ceil(Math.hypot(dx, dy) / 18)));
    for (let i = 1; i <= samples; i++) {
      enterCell(document.elementFromPoint(drag.x + dx * i / samples, drag.y + dy * i / samples));
    }
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    board.addEventListener(event, ({pointerId}) => {
      if (pointerId === drag?.id) drag = null;
    });
  }
  board.addEventListener('keydown', event => {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(event.key)) return;
    event.preventDefault();
    void perform(event.key === 'Backspace' ? {type: 'undo'} : {type: 'direction', key: event.key});
  });
  el('undo').onclick = () => perform({type: 'undo'});
  el('reset').onclick = () => perform({type: 'reset'});
  el('hint').onclick = () => render(hints[traceLevels.indexOf(run.level)]);

  return isStory => {
    revision++;
    drag = null;
    story = isStory;
    run = traceView(state, story);
    render();
  };
}

let show;
export function showLightTrace(story) {
  show ??= mount();
  show(story);
}
