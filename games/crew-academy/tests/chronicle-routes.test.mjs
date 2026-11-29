import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {scenes} from '../web/campaign/river-story.js';
import {links,mapProgress,nodes,related,sceneById} from '../web/campaign/chronicle-routes.js';
import {calls,canLaunch,engine,familyPaths,pathAction} from '../web/campaign/family-paths.js';
import {antennas,cells,ducts,matchesBearing,relayCell,sector} from '../web/campaign/family-relay.js';
import {flight} from '../web/playground/flight.js';
import {openPassages} from '../web/campaign/habitat.js';
import {letterAction,letterRun,letterStatus} from '../web/campaign/letter-adventure.js';
import {traceAction,traceLevels,traceReadout,traceView} from '../web/campaign/light-trace.js';
import {confirmTetherSignal,recordTether,tetherBest,tetherFlight,tetherGate,tetherGates,tetherPosition,tetherSignalReady} from '../web/campaign/tether.js';
import {wirePlan} from '../web/playground/wire.js';

const settledRiver = ()=>({balance:100,riverChronicle:{v:1,step:scenes.length-1,choiceCount:1,cleared:true}});
const change = (profile, type, options={})=>pathAction(profile,{type,...options});
const dock = (profile,input)=>change(profile,'dock',{input});
function callsReady(profile) {
  for (let i=0;i<calls.length;i++) {
    const {sample,channels} = calls[i];
    change(profile,'call',{round:i,channel:channels.findIndex(values=>String(values)===String(sample))});
  }
}
function engineReady(profile) {
  for (const cell of wirePlan(engine,familyPaths(profile.familyPaths).turns)) change(profile,'turn',{cell});
}

test('route graph references real scenes and keeps the 2041 excursion off the family-to-2025 branch',()=>{
  assert.equal(new Set(nodes.map(node=>node.id)).size,nodes.length);
  assert.equal(nodes.length,35);
  assert.deepEqual(nodes.filter(node=>node.slice==='earth'&&!node.detour).map(node=>node.id),scenes.map(scene=>scene.id));
  for (const {from,to,reason} of links) {
    assert.ok(sceneById(from),from);
    assert.ok(sceneById(to),to);
    assert.ok(reason);
  }
  assert.deepEqual(related('program').filter(x=>x.to==='program').map(x=>x.from).sort(),['lira','yan']);
  assert.deepEqual(related('relay-2025').filter(x=>x.to==='relay-2025').map(x=>x.from).sort(),
    ['lira-relay','program','yan-duct']);
  assert.deepEqual(related('habitat-2025').filter(x=>x.to==='habitat-2025').map(x=>x.from),['relay-2025']);
  assert.deepEqual(related('archive-1998').filter(x=>x.to==='archive-1998').map(x=>x.from),['habitat-2025']);
  assert.deepEqual(related('trace-2025').filter(x=>x.to==='trace-2025').map(x=>x.from),['habitat-2025']);
  assert.deepEqual(related('tether-2025').filter(x=>x.to==='tether-2025').map(x=>x.from),['trace-2025']);
  assert.deepEqual(related('separation').filter(x=>x.to==='separation').map(x=>x.from),['vault']);
  assert.ok(related('vault').some(x=>x.to==='light-future'));
  assert.equal(mapProgress({}).next,'museum');
  assert.equal(mapProgress({}).items.get('pulse-run'),'ready');
  assert.equal(mapProgress({pulseRun:{v:1,best:[11000,null]}}).items.get('pulse-run'),'done');
  assert.equal(mapProgress({pulseWaves:{v:1,best:{kills:12}}}).items.get('pulse-run'),'done');
  assert.equal(mapProgress({}).items.get('separation'),'locked');
  assert.equal(mapProgress(settledRiver()).next,'separation');
});

const relay = (profile,scene,input)=>change(profile,'relay',{scene,input});

const traceSolutions = [[11,12,13,14,9,4],[13,14,15,16,22,23,17,11,5],[13,19,20,14,15,16,22,23,17,11,5]];

test('light trace restores legal steps, unlocks three free training layouts in order, and updates the year on undo',()=>{
  let profile = {balance:100,campaignScreen:'#journey'};
  const tap = cell=>traceAction(profile,false,{type:'cell',cell});
  assert.equal(traceAction(profile,false,{type:'level',id:'orbit'}).level.id,'link');
  assert.match(tap(5).message,/обшивка/);
  assert.match(tap(14).message,/рядом/);
  for (const [i, solution] of traceSolutions.entries()) {
    const level = traceLevels[i];
    traceAction(profile,false,{type:'level',id:level.id});
    const half = i===2 ? 5 : 2;
    for (const cell of solution.slice(0,half)) tap(cell);
    profile = JSON.parse(JSON.stringify(profile));
    assert.deepEqual(traceView(profile).path,[level.source,...solution.slice(0,half)]);
    if (i===2) {
      assert.equal(traceReadout(level,traceView(profile).path).era,2041);
      traceAction(profile,false,{type:'undo'});
      assert.equal(traceReadout(level,traceView(profile).path).era,2025);
      tap(15);
    }
    for (const cell of solution.slice(half)) tap(cell);
    assert.equal(traceReadout(level,traceView(profile).path).won,true);
    assert.equal(traceView(profile).best[level.id],solution.length);
  }
  assert.equal(profile.balance,100);
  assert.equal(profile.campaignScreen,'#journey');
  assert.equal(mapProgress(profile).items.get('trace-2025'),'locked');
  assert.equal(profile.lightTrace.route,undefined);
});

function replyLira(profile) {
  relay(profile,'selena-home','remember');
  assert.equal(relay(profile,'lira-relay','east').run.relay.bearings,0);
  assert.equal(relay(profile,'lira-relay','west').run.relay.bearings,1);
  profile.familyPaths = JSON.parse(JSON.stringify(profile.familyPaths));
  assert.equal(relay(profile,'lira-relay','east').run.relay.bearings,2);
  assert.equal(relay(profile,'lira-relay',0).run.relay.fix,false);
  assert.match(relay(profile,'lira-relay',relayCell).entry,/Координаты в рюкзаке/);
  assert.equal(relay(profile,'lira-relay',relayCell).entry,undefined);
}

function replyYan(profile) {
  relay(profile,'orian-home','remember');
  assert.equal(relay(profile,'yan-duct','up').run.relay.plane.position,13);
  assert.equal(relay(profile,'yan-duct','up').run.relay.plane.position,4);
  assert.deepEqual(relay(profile,'yan-duct','activate').run.relay.plane.lit,[4]);
  profile.familyPaths = JSON.parse(JSON.stringify(profile.familyPaths));
  let run = familyPaths(profile.familyPaths);
  assert.equal(run.relay.plane.position,4);
  assert.deepEqual(run.relay.plane.lit,[4]);
  for (const direction of ['down','down','right','right','down','down','right']) {
    run = relay(profile,'yan-duct',direction).run;
  }
  assert.equal(run.relay.plane.position,43);
  assert.match(relay(profile,'yan-duct','activate').entry,/Схема обхода Яна/);
  assert.equal(relay(profile,'yan-duct','activate').entry,undefined);
}

function land(profile) {
  for (const input of ['up','up','ahead','ahead','brake','ahead','ahead']) dock(profile,input);
}

test('the echo bearings intersect in one sector and the hatch is only passable by the plane',()=>{
  assert.deepEqual(cells.filter(cell=>antennas.every(antenna=>matchesBearing(cell,antenna))),[relayCell]);
  assert.equal(sector(relayCell),'В2');
  const initial = flight.start(ducts);
  assert.ok(flight.move(ducts,initial,'up','plane').state);
  assert.equal(flight.move(ducts,initial,'up','yan').state,undefined);
  assert.equal(flight.move(ducts,{...initial,position:4},'activate','yan').state,undefined);
});

test('both new branches can be played first and the station requires docking and applies both results',()=>{
  for (const [first,last] of [[replyLira,replyYan],[replyYan,replyLira]]) {
    const profile = settledRiver();
    change(profile,'read');
    assert.equal(mapProgress(profile).items.get('selena-home'),'ready');
    assert.equal(mapProgress(profile).items.get('lira-relay'),'locked');
    callsReady(profile);
    engineReady(profile);
    assert.equal(relay(profile,'lira-relay','west').run.relay.bearings,0);
    first(profile);
    assert.equal(mapProgress(profile).items.get('relay-2025'),'locked');
    last(profile);
    assert.equal(mapProgress(profile).items.get('lira-relay'),'done');
    assert.equal(mapProgress(profile).items.get('yan-duct'),'done');
    assert.equal(relay(profile,'relay-2025',relayCell).run.relay.contact,0);
    land(profile);
    assert.equal(mapProgress(profile).items.get('relay-2025'),'ready');

    assert.equal(relay(profile,'relay-2025','send').run.relay.contact,0);
    assert.equal(relay(profile,'relay-2025',4).run.relay.contact,0);
    assert.equal(relay(profile,'relay-2025',relayCell).run.relay.contact,1);
    assert.equal(relay(profile,'relay-2025','upper').run.relay.contact,1);
    assert.equal(relay(profile,'relay-2025','lower').run.relay.contact,2);
    profile.familyPaths = JSON.parse(JSON.stringify(profile.familyPaths));
    assert.equal(familyPaths(profile.familyPaths).relay.contact,2);
    assert.equal(relay(profile,'relay-2025','upper').run.relay.contact,3);
    assert.match(relay(profile,'relay-2025','send').entry,/восстановили связь с Землёй/);
    assert.equal(relay(profile,'relay-2025','send').entry,undefined);
    assert.equal(mapProgress(profile).items.get('relay-2025'),'done');
    assert.equal(profile.balance,100);
  }
});

test('v32 saves retain docking and get two unopened home scenes',()=>{
  const profile = settledRiver();
  change(profile,'read');
  callsReady(profile);
  engineReady(profile);
  land(profile);
  delete profile.familyPaths.relay;
  const run = familyPaths(profile.familyPaths);
  assert.equal(run.dock.result,'landed');
  assert.equal(run.call,calls.length);
  assert.equal(run.powered,true);
  const progress = mapProgress(profile);
  assert.equal(progress.next,'selena-home');
  assert.equal(progress.items.get('program'),'done');
  assert.equal(progress.items.get('selena-home'),'ready');
  assert.equal(progress.items.get('orian-home'),'ready');
  assert.equal(progress.items.get('relay-2025'),'locked');
});

test('v33 saves open the habitat after contact and both routes can be replayed with one key and one record',()=>{
  const profile = settledRiver();
  change(profile,'read');
  callsReady(profile);
  engineReady(profile);
  land(profile);
  replyLira(profile);
  replyYan(profile);
  const act = input=>change(profile,'habitat',{input});
  assert.equal(mapProgress(profile).items.get('habitat-2025'),'locked');
  assert.equal(act('scan').run.habitat.scanned,false);
  for (const input of [relayCell,'lower','upper','send']) relay(profile,'relay-2025',input);
  delete profile.familyPaths.habitat;
  assert.equal(mapProgress(profile).next,'habitat-2025');
  assert.equal(mapProgress(profile).items.get('habitat-2025'),'ready');
  assert.equal(act('main').run.habitat.socket,'rack');
  assert.equal(act('scan').motion,'scan');
  assert.equal(act('lamp').run.habitat.socket,'lamp');
  assert.equal(act('enter-service').run.habitat.result,null);
  assert.equal(act('undo').run.habitat.socket,'rack');

  assert.equal(openPassages(act('main').run.habitat).main,true);
  const latch = act('latch').run.habitat;
  assert.deepEqual(openPassages(latch),{main:false,service:false});
  assert.equal(latch.latched,true);
  assert.deepEqual(openPassages(act('undo').run.habitat),{main:true,service:false});
  assert.match(act('enter-main').entry,/главный шлюз/);
  assert.equal(act('enter-main').entry,undefined);
  assert.equal(mapProgress(profile).items.get('habitat-2025'),'done');

  assert.deepEqual(act('replay').run.habitat.wins,['main']);
  assert.equal(act('latch').run.habitat.latched,true);
  profile.familyPaths = JSON.parse(JSON.stringify(profile.familyPaths));
  const service = act('lamp').run.habitat;
  assert.deepEqual(openPassages(service),{main:false,service:true});
  assert.equal(openPassages(act('undo').run.habitat).service,false);
  act('lamp');
  const done = act('enter-service');
  assert.match(done.entry,/нашёл запись/);
  assert.deepEqual(done.run.habitat.wins,['main','service']);
  profile.familyPaths = JSON.parse(JSON.stringify(profile.familyPaths));
  assert.equal(familyPaths(profile.familyPaths).habitat.result,'service');
  act('replay');
  act('latch');
  act('lamp');
  assert.equal(act('enter-service').entry,null);
});

test('the optional letter branch preserves clues, refuses premature jumps, and carries the past into 1998 and orbit',()=>{
  const profile = settledRiver();
  const act = (id,input)=>letterAction(profile,id,input);
  const reload = ()=>{profile.yanLetter = JSON.parse(JSON.stringify(profile.yanLetter));};
  const start = 'archive-1998', canal = 'canal-1968', back = 'return-1998', orbit = 'voices-2025';
  assert.equal(letterStatus(letterRun(profile),start),'locked');
  assert.equal(act(start,'meet').entry,undefined);
  change(profile,'read');
  callsReady(profile);
  engineReady(profile);
  land(profile);
  replyLira(profile);
  replyYan(profile);
  for (const input of [relayCell,'lower','upper','send']) relay(profile,'relay-2025',input);
  for (const input of ['scan','main','enter-main']) change(profile,'habitat',{input});
  assert.equal(mapProgress(profile).next,start);
  assert.equal(letterStatus(letterRun(profile),canal),'locked');
  assert.equal(act(canal,'survey').run.surveyed,false);
  assert.match(act(start,'meet').entry,/познакомился с Элиной/);
  assert.equal(act(start,'meet').entry,undefined);
  assert.equal(act(start,'ledger').run.clues.length,1);
  reload();
  assert.deepEqual(letterRun(profile).clues,['ledger']);
  assert.equal(act(start,'canal').run.decoded,false);
  assert.equal(act(start,'seal').run.clues.length,2);
  assert.equal(act(start,'tower').motion,'wrong');
  assert.equal(act(start,'canal').run.decoded,true);
  assert.equal(mapProgress(profile).next,canal);

  assert.equal(act(canal,'survey').run.surveyed,true);
  assert.equal(act(canal,'low').run.route,'low');
  assert.equal(act(canal,'send').motion,'return');
  assert.equal(act(back,'recover').run.recovered,false);
  assert.equal(act(canal,'undo').run.route,null);
  assert.equal(act(canal,'high').run.route,'high');
  reload();
  assert.equal(letterRun(profile).route,'high');
  assert.match(act(canal,'send').entry,/капсулу в сухой ящик/);
  assert.equal(act(canal,'send').entry,undefined);
  assert.equal(mapProgress(profile).next,back);
  assert.match(act(back,'recover').entry,/договорились о свидании/);
  assert.equal(act(back,'recover').entry,undefined);
  assert.equal(mapProgress(profile).next,orbit);
  assert.equal(mapProgress(profile).items.get('two-tides-pier'),'locked');
  assert.equal(mapProgress(profile).items.get('two-tides-island'),'locked');
  assert.match(act(orbit,'share').entry,/голоса Северного канала сохранены/);
  reload();
  assert.equal(letterRun(profile).shared,true);
  assert.equal(act(orbit,'share').entry,undefined);
  assert.ok([start,canal,back,orbit].every(id=>mapProgress(profile).items.get(id)==='done'));
  assert.equal(mapProgress(profile).next,'two-tides-pier');
  assert.equal(mapProgress(profile).items.get('two-tides-pier'),'ready');
  assert.equal(mapProgress(profile).items.get('two-tides-island'),'locked');
  assert.equal(mapProgress(profile).items.get('two-tides-stamp'),'locked');
  profile.chronicsCentavra = {v:1,done:['b3_arch','b7_niche']};
  assert.equal(mapProgress(profile).items.get('two-tides-stamp'),'ready');
  profile.chronicsCentavra.done.push('b9_stamp');
  assert.equal(mapProgress(profile).items.get('two-tides-stamp'),'done');
  assert.equal(mapProgress(profile).next,'two-tides-pier');
  change(profile,'habitat',{input:'replay'});
  assert.equal(letterRun(profile).shared,true);
});


test('the orbital trace unlocks with the habitat key and retains one reward independently of the letter and replays',()=>{
  const profile = settledRiver();
  const tap = cell=>traceAction(profile,true,{type:'cell',cell});
  assert.equal(tap(13).storyStatus,'locked');
  assert.equal(profile.lightTrace,undefined);
  change(profile,'read');
  callsReady(profile);
  engineReady(profile);
  land(profile);
  replyLira(profile);
  replyYan(profile);
  for (const input of [relayCell,'lower','upper','send']) relay(profile,'relay-2025',input);
  for (const input of ['scan','main','enter-main']) change(profile,'habitat',{input});
  assert.equal(mapProgress(profile).items.get('trace-2025'),'ready');
  assert.equal(mapProgress(profile).next,'archive-1998');
  for (const cell of [13,19,20,14,15,16,22,23,17,11]) assert.equal(tap(cell).entry,undefined);
  assert.match(tap(5).entry,/Маршрут орбитальной антенны/);
  profile.lightTrace = JSON.parse(JSON.stringify(profile.lightTrace));
  assert.equal(mapProgress(profile).items.get('trace-2025'),'done');
  assert.equal(letterStatus(letterRun(profile),'archive-1998'),'ready');
  traceAction(profile,true,{type:'reset'});
  for (const cell of traceSolutions[2]) assert.equal(tap(cell).entry,undefined);
  assert.equal(mapProgress(profile).items.get('trace-2025'),'done');
  assert.equal(profile.balance,100);
  assert.equal(mapProgress(profile).items.get('tether-2025'),'ready');
  assert.equal(confirmTetherSignal(profile),false);
  assert.equal(tetherGate(profile,true),tetherGates.upper);
  assert.equal(recordTether(profile,true,tetherGates.lower,0.92),false);
  assert.equal(recordTether(profile,true,tetherGates.upper,0.92),true);
  profile.tetherRun = JSON.parse(JSON.stringify(profile.tetherRun));
  assert.equal(mapProgress(profile).items.get('tether-2025'),'done');
  assert.equal(tetherSignalReady(profile),false);
  assert.equal(mapProgress(profile).items.get('greenhouse-2025'),'locked');
  assert.equal(confirmTetherSignal(profile),true);
  assert.equal(confirmTetherSignal(profile),false);
  assert.equal(recordTether(profile,true,tetherGates.upper,0.94),false);
  recordTether(profile,false,tetherGates.practice,0.92);
  assert.equal(tetherSignalReady(JSON.parse(JSON.stringify(profile))),true);
  assert.equal(mapProgress(profile).items.get('greenhouse-2025'),'ready');
  assert.equal(mapProgress(profile).items.get('orbit-workshop'),'locked');

  const lower = {...profile,lightTrace:undefined,tetherRun:undefined};
  for (const cell of [13,19,20,14,15,16,22,28,29,23,17,11,5]) traceAction(lower,true,{type:'cell',cell});
  assert.equal(mapProgress(lower).items.get('tether-2025'),'ready');
  assert.equal(tetherGate(lower,true),tetherGates.lower);
  assert.equal(recordTether(lower,true,tetherGates.lower,0.92),true);
});

test('the tether launches along its tangent, accepts the right release window, and keeps training separate',()=>{
  for (const gate of Object.values(tetherGates)) {
    const missed = tetherFlight(gate,0.1);
    const flight = tetherFlight(gate,0.92);
    assert.equal(missed.docked,false);
    assert.equal(flight.docked,true);
    const end = tetherPosition(flight,flight.duration);
    assert.ok(Math.abs(end.x-gate.x)<1e-6);
    assert.ok(end.y>gate.top && end.y<gate.bottom);
  }
  const profile = {balance:100,campaignScreen:'#journey'};
  assert.equal(recordTether(profile,true,tetherGates.upper,0.92),false);
  assert.equal(profile.tetherRun,undefined);
  assert.equal(recordTether(profile,false,tetherGates.practice,0.92),false);
  assert.equal(confirmTetherSignal(profile),false);
  const first = tetherBest(profile,'practice');
  assert.ok(first>1000);
  recordTether(profile,false,tetherGates.practice,4.22);
  assert.equal(tetherBest(profile,'practice'),first);
  assert.equal(mapProgress(profile).items.get('tether-2025'),'locked');
  assert.equal(profile.campaignScreen,'#journey');
  assert.equal(profile.balance,100);
});
test('the two family branches can be played in either order and grant both distinct prerequisites',()=>{
  const closed = {};
  change(closed,'read');
  assert.equal(closed.familyPaths,undefined);
  for (const [first,last] of [[callsReady,engineReady],[engineReady,callsReady]]) {
    const profile = settledRiver();
    assert.equal(change(profile,'read').run.opened,true);
    assert.equal(change(profile,'read').entry,undefined);
    const fail = change(profile,'call',{round:0,channel:0});
    assert.equal(fail.run.call,0);
    assert.equal(mapProgress(profile).items.get('program'),'locked');
    first(profile);
    assert.equal(canLaunch(familyPaths(profile.familyPaths)),false);
    profile.familyPaths = JSON.parse(JSON.stringify(profile.familyPaths));
    last(profile);
    const complete = familyPaths(profile.familyPaths);
    assert.ok(complete.powered && complete.call===calls.length);
    assert.ok(canLaunch(complete));
    assert.equal(mapProgress(profile).next,'program');
    assert.equal(mapProgress(profile).items.get('lira'),'done');
    assert.equal(mapProgress(profile).items.get('yan'),'done');
    assert.equal(change(profile,'call',{round:1,channel:2}).entry,undefined);
    assert.equal(profile.balance,100);
  }
});

test('a missed docking can be retried, a partial approach survives reload and the landing is awarded once',()=>{
  const profile = settledRiver();
  assert.equal(dock(profile,'ahead').run.dock.distance,6);
  change(profile,'read');
  callsReady(profile);
  engineReady(profile);
  dock(profile,'ahead');
  dock(profile,'ahead');
  assert.equal(dock(profile,'ahead').run.dock.result,'retry');
  assert.equal(dock(profile,'brake').run.dock.speed,2);
  assert.equal(dock(profile,'reset').run.dock.distance,6);
  dock(profile,'up');
  dock(profile,'up');
  dock(profile,'ahead');
  dock(profile,'ahead');
  dock(profile,'brake');
  profile.familyPaths = JSON.parse(JSON.stringify(profile.familyPaths));
  assert.equal(dock(profile,'ahead').run.dock.distance,1);
  const result = dock(profile,'ahead');
  assert.equal(result.run.dock.result,'landed');
  assert.match(result.entry,/стыковка/);
  assert.equal(dock(profile,'reset').entry,undefined);
  assert.equal(mapProgress(profile).items.get('program'),'done');
});
