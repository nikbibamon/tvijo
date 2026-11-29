import {state} from '../tvijoService.js';
import {button,element} from '../playground/boards.js';
import {mapProgress,nodes,related,sceneById,slices} from './chronicle-routes.js';
import {tetherSignalReady} from './tether.js';

const statuses = {ready:'Можно играть',done:'Пройдено',locked:'Откроется по сюжету'};
const filterNames = [{id:'all',name:'Все линии'},...slices];

export function mountRouteMap() {
  const filters = document.getElementById('route-filters');
  const graph = document.getElementById('route-graph');
  const detail = document.getElementById('route-detail');
  let filter = 'all';
  let selected = null;

  function routeLink(node, progress) {
    const link = element('a','route-node');
    link.href = '#routes/'+node.id;
    link.dataset.status = progress.items.get(node.id);
    if (node.id===selected.id) link.setAttribute('aria-current','true');
    link.append(element('span','route-dot'),element('strong','',node.title));
    return link;
  }

  function track(slice, progress) {
    const lane = element('section','route-track');
    lane.dataset.slice = slice.id;
    const label = element('h2','',slice.name);
    label.append(element('span','',slice.caption));
    lane.append(label);
    if (slice.id==='family') {
      const fork = element('div','route-fork');
      for (const ids of [['selena-home','lira','lira-relay'],['orian-home','yan','yan-duct']]) {
        const branch = element('div','route-chain');
        branch.append(...ids.map(id=>routeLink(sceneById(id),progress)));
        fork.append(branch);
      }
      lane.append(routeLink(sceneById('separation'),progress),fork);
    } else {
      const line = nodes.filter(node=>node.slice===slice.id);
      const chain = element('div','route-chain');
      chain.append(...line.filter(node=>!node.detour).map(node=>routeLink(node,progress)));
      lane.append(chain);
      const detours = line.filter(node=>node.detour);
      if (detours.length) {
        const detour = element('div','route-detour');
        const points = element('div','route-chain');
        points.append(...detours.map(node=>routeLink(node,progress)));
        detour.append(element('h3','',slice.id==='earth'?'Прыжок во времени · маяк':'Дополнительные сцены'),points);
        lane.append(detour);
      }
    }
    return lane;
  }

  function render() {
    const progress = mapProgress(state);
    filters.replaceChildren(...filterNames.map(({id,name})=>{
      const choice = button(name,id,()=>{
        if (id===filter) return;
        filter = id;
        const node = filter==='all' ? selected : nodes.find(entry=>entry.slice===filter);
        const to = '#routes/'+node.id;
        if (location.hash===to) render();
        else location.hash = to;
        filters.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      },'camp-button route-filter');
      choice.setAttribute('aria-pressed',String(id===filter));
      return choice;
    }));
    graph.replaceChildren(...slices.filter(slice=>filter==='all'||filter===slice.id).map(slice=>track(slice,progress)));

    const image = element('img','route-detail-image');
    image.src = selected.image;
    image.alt = '';
    const content = element('div','route-detail-copy');
    const meta = element('div','route-detail-meta');
    const status = progress.items.get(selected.id);
    const badge = element('span','route-status',statuses[status]);
    badge.dataset.status = status;
    meta.append(element('span','',selected.when),badge);
    const title = element('h2','',selected.title);
    title.id = 'route-detail-title';
    title.tabIndex = -1;
    const identity = element('div','route-detail-identity');
    if (selected.portrait) {
      const portrait = element('img');
      portrait.src = selected.portrait;
      portrait.alt = '';
      identity.append(portrait);
    }
    identity.append(title);

    const play = element('a','camp-button camp-primary',status==='locked'?'Узнать, как открыть':'К заданию');
    play.href = selected.play;
    if (selected.play==='#journey') play.textContent = status==='locked'?'Продолжить экспедицию':'К главе «Чаша приливов»';
    else if (selected.play.startsWith('#stories/')) play.textContent = 'Начать или продолжить главу';
    else if (selected.id==='tether-2025' && status==='done') play.textContent = tetherSignalReady(state)?'Открыть результат':'Проверить антенну';
    else if (status!=='locked' && selected.id.endsWith('-home')) play.textContent = 'Открыть домашнюю сцену';
    content.append(meta,identity,element('p','route-summary',selected.summary),
      element('p','route-mechanic',selected.mechanic));
    if (selected.find) content.append(element('p','route-find','Находка · '+selected.find));
    content.append(play);
    const connections = element('nav','route-connections');
    connections.setAttribute('aria-label','Связи сцены');
    connections.append(element('h3','','Связи'));
    for (const {from,to,reason} of related(selected.id)) {
      const outgoing = from===selected.id;
      const neighbor = sceneById(outgoing?to:from);
      const link = element('a','route-connection');
      link.href = '#routes/'+neighbor.id;
      link.append(element('small','',outgoing?'Дальше':'Откуда'),element('strong','',neighbor.title),element('span','',reason));
      connections.append(link);
    }
    content.append(connections);
    detail.replaceChildren(image,content);
  }

  return function show(id) {
    const entry = sceneById(id);
    selected = entry??(filter==='all'?sceneById(mapProgress(state).next):nodes.find(node=>node.slice===filter));
    if (filter!=='all' && filter!==selected.slice) filter = selected.slice;
    render();
  };
}
