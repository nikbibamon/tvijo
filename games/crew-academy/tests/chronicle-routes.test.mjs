import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {scenes} from '../web/campaign/river-story.js';
import {links,mapProgress,nodes,related,sceneById} from '../web/campaign/chronicle-routes.js';
import {calls,canLaunch,engine,familyPaths,pathAction} from '../web/campaign/family-paths.js';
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
  assert.deepEqual(nodes.filter(node=>node.slice==='earth'&&!node.detour).map(node=>node.id),scenes.map(scene=>scene.id));
  for (const {from,to,reason} of links) {
    assert.ok(sceneById(from),from);
    assert.ok(sceneById(to),to);
    assert.ok(reason);
  }
  assert.deepEqual(related('program').map(x=>x.from).sort(),['lira','yan']);
  assert.deepEqual(related('separation').filter(x=>x.to==='separation').map(x=>x.from),['vault']);
  assert.ok(related('vault').some(x=>x.to==='light-future'));
  assert.equal(mapProgress({}).next,'museum');
  assert.equal(mapProgress({}).items.get('separation'),'locked');
  assert.equal(mapProgress(settledRiver()).next,'separation');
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
