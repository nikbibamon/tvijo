import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {gardenAction,gardenInventory,gardenRun,gardenStatus} from '../web/campaign/orbital-shift.js';
import {mapProgress} from '../web/campaign/chronicle-routes.js';

// A profile from the previous release, just after both heroes confirm the antenna.
const returningCrew = ()=>({
  balance:100,riverChronicle:{v:1,step:7,choiceCount:1,cleared:true},
  familyPaths:{v:1,opened:true,call:2,powered:true,turns:[0,0,0,0,0,0,0,0,2,0,0,0,0,0,0],
    dock:{distance:0,drift:0,speed:1,result:'landed'},
    relay:{homes:{selena:true,orian:true},bearings:2,fix:true,plane:{position:43,lit:[4,43]},contact:4},
    habitat:{scanned:true,socket:'main',result:'main',wins:['main']}},
  lightTrace:{route:[12,13,19,20,14,15,16,22,23,17,11,5]},
  tetherRun:{v:1,orbit:true,signal:true}
});

function player(profile,story) {
  const entries=[];
  function move(action,phase=gardenRun(profile,story).phase) {
    const result = gardenAction(profile,story,phase,action);
    if (result.entry) entries.push(result.entry);
    profile = JSON.parse(JSON.stringify(profile));
    return result;
  }
  return {move,entries,get profile(){return profile;},get run(){return gardenRun(profile,story);}};
}

for (const [part,socket,job,plant] of [['courier','rail','water','mint'],['filter','pipe','deliver','violet']]) {
  test('returning crew completes both orders, installs '+part+' and keeps one award after reload',()=>{
    const p = player(returningCrew(),true);
    assert.equal(mapProgress(p.profile).items.get('greenhouse-2025'),'ready');
    assert.equal(gardenStatus(p.profile,true),'locked');
    assert.match(p.move('violet').hint,/горит ровно/);
    assert.equal(p.move('take').changed,undefined);
    assert.ok(p.move('mint').changed);
    p.move('take');
    assert.match(p.move('violet').hint,/осталась/);
    assert.equal(p.run.phase,'carry');
    p.move('mint');
    assert.equal(p.move('mint','carry').changed,undefined);
    assert.match(p.move('water').hint,/заглушку/);
    p.move('turn');
    assert.equal(p.run.valve,'upper');
    p.move('water');
    assert.equal(gardenStatus(p.profile),'done');
    assert.equal(gardenStatus(p.profile,true),'ready');
    p.move('bench');
    p.move(part==='courier'?'filter':'courier');
    p.move(part);
    assert.deepEqual(gardenInventory(p.profile),[]);
    assert.match(p.move(socket==='rail'?'pipe':'rail').hint,/рельса|патрубку/);
    assert.equal(p.run.module,part);
    p.move(socket);
    assert.equal(gardenInventory(p.profile).length,1);
    p.move('start');
    assert.equal(p.move(job==='water'?'deliver':'water').changed,undefined);
    p.move(job);
    p.move(plant);
    assert.equal(p.move(plant,'help').entry,undefined);
    assert.equal(p.move('replay').changed,undefined);
    assert.equal(p.run.help,plant);
    assert.equal(p.entries.length,4);
    assert.equal(gardenStatus(p.profile,true),'done');
    assert.deepEqual(gardenInventory(p.profile).map(item=>item.name),
      [part==='courier'?'Робот-курьер':'Фильтр рециркуляции','Знак орбитальной смены']);
    assert.equal(p.profile.balance,100);
  });
}

test('training can replay the other module and leaves the campaign profile alone',()=>{
  const profile = returningCrew();
  delete profile.tetherRun.signal;
  const p = player(profile,false);
  for (const choice of ['courier','filter']) {
    for (const action of ['mint','take','mint','turn','water','bench',choice,
      choice==='courier'?'rail':'pipe','start',choice==='courier'?'water':'deliver','mint']) {
      assert.equal(p.move(action).changed,true,action);
    }
    assert.equal(p.run.phase,'done');
    assert.equal(gardenStatus(p.profile),'locked');
    assert.equal(gardenAction(p.profile,true,'scan','mint').changed,undefined);
    assert.deepEqual(gardenInventory(p.profile),[]);
    assert.equal(p.profile.orbitGarden.story,undefined);
    assert.ok(p.move('replay').changed);
    assert.equal(p.run.module,null);
  }
  assert.deepEqual(p.entries,[]);
});

test('damaged or old saves resume at a playable step',()=>{
  for (const [raw,phase] of [[null,'scan'],[{phase:'missing'},'scan'],[{phase:'done',module:'broken'},'bench'],
    [{phase:'done',module:'filter'},'help'],[{phase:'carry',module:'courier'},'carry']]) {
    const profile = {orbitGarden:{v:1,practice:raw}};
    assert.equal(gardenRun(profile,false).phase,phase);
  }
});
