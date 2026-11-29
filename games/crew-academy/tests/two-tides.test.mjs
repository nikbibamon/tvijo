import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {beatWork,caseBeats,changeCase,nextBeat,restoreCase} from '../web/campaign/chronics_centavra/case.js';

const folder = new URL('../web/campaign/chronics_centavra/',import.meta.url);
const chapters = [1,2].map(n=>JSON.parse(readFileSync(new URL(`chapter${n}.contract.json`,folder),'utf8')));
const beats = caseBeats(chapters);
const roundTrip = save=>JSON.parse(JSON.stringify(save));

function player() {
  let {save} = restoreCase(beats,null);
  function event(type,value,item,id=save.scene) {
    const outcome = changeCase(beats,save,{type,value,item,id});
    save = roundTrip(outcome.save);
    return outcome;
  }
  function finish(id,preferred) {
    assert.equal(event('go',undefined,undefined,id).save.scene,id);
    const beat = beats.find(beat=>beat.id===id);
    for (const step of beat.steps) {
      if (step.type==='deduction') {
        for (const clue of beat.requires) assert.ok(event('card',clue).changed);
      }
      const options = step.choices??(step.type==='deduction'?beat.deduction.options:null);
      const value = options?.find(option=>option.id===preferred)?.id??options?.find(option=>option.correct)?.id;
      assert.ok(event('act',value,step.item).changed,id);
    }
    assert.equal(save.done.at(-1),id);
    assert.equal(event('act').completed,undefined);
  }
  return {get save(){return save;},event,finish};
}

test('both chapters require the previous discovery and work after every serialized step',()=>{
  for (const fork of [['b3_arch','b4_embankment'],['b4_embankment','b3_arch']]) {
    const run = player();
    assert.equal(run.event('go',undefined,undefined,'i1_harbor').changed,undefined);
    run.finish('b1_archive');
    run.finish('b2_coffee');
    run.finish(fork[0]);
    assert.equal(nextBeat(beats,restoreCase(beats,run.save),fork[0]).id,fork[1]);
    assert.equal(run.event('go',undefined,undefined,'b5_workshop').changed,undefined);
    run.finish(fork[1]);
    for (const beat of beats.slice(4)) run.finish(beat.id,beat.id==='b8_table'?'evidence':undefined);
    assert.equal(run.save.archive,'evidence');
    assert.equal(run.save.done.length,16);
    assert.equal(run.event('go',undefined,undefined,'return').save.scene,'return');
    const restored = restoreCase(beats,run.save);
    assert.equal(restored.known.get('tides_scheme').label,'Схема двух приливов');
    assert.equal(restored.save.scene,'return');
    assert.deepEqual(restored.save.work,{});
  }
});

test('a missing item, a partial deduction and an incorrect answer leave the story intact',()=>{
  const run = player();
  run.finish('b1_archive');
  run.event('go',undefined,undefined,'b2_coffee');
  assert.ok(run.event('act').changed);
  assert.equal(run.event('act').changed,undefined);
  assert.ok(run.event('act',undefined,'two_calls').changed);
  run.finish('b3_arch');
  run.finish('b4_embankment');
  run.event('go',undefined,undefined,'b5_workshop');
  run.event('card','arch_rubbing');
  const choices = beats.find(beat=>beat.id==='b5_workshop').deduction.options;
  assert.match(run.event('act',choices.find(option=>option.correct).id).text,/обе улики/);
  run.event('card','water_line_mark');
  const wrong = choices.find(option=>!option.correct);
  assert.equal(run.event('act',wrong.id).text,wrong.feedback);
  assert.deepEqual(beatWork(run.save,'b5_workshop').cards,['arch_rubbing','water_line_mark']);
  run.event('undo');
  assert.deepEqual(beatWork(run.save,'b5_workshop').cards,['arch_rubbing']);
  assert.equal(run.save.done.length,4);
  const invalid = restoreCase(beats,{...run.save,scene:'return',done:['i8_plate']});
  assert.equal(invalid.save.scene,'b1_archive');
  assert.equal(invalid.known.size,0);
});

test('oar correction is consumed once and the next buoy survives a reload',()=>{
  const run = player();
  for (const beat of beats.slice(0,10)) run.finish(beat.id,beat.id==='i1_harbor'?'oar':undefined);
  run.event('go',undefined,undefined,'i3_boat');
  run.event('mode','explore');
  assert.equal(run.save.mode,'explore');
  assert.match(run.event('act','left').text,/поправил курс/);
  assert.equal(beatWork(run.save,'i3_boat').step,1);
  assert.equal(run.event('act','middle').wrong,true);
  assert.equal(beatWork(run.save,'i3_boat').step,1);
  assert.ok(run.event('act','left').changed);
  assert.equal(run.event('act','right').completed,'i3_boat');
  assert.equal(restoreCase(beats,run.save).save.gear,'oar');
});
