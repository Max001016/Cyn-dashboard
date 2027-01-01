const {test}=require('node:test');
const assert=require('node:assert/strict');
const persona=require('../js/persona.js');
const {buildDeviceMessages}=require('../js/device-ai.js');
test('built-in replies keep the exact fact, number and saved title',() => {
  for (const text of ['2 + 3 * 4 equals 14.','Added "Jarvis book 42" to your tasks.','You told me: my dog is Zorro.','Updated "Dune" to page 30.','Something else entirely.']) {
    const said=persona.local(text);
    assert.ok(said.includes(' '+text),said);assert.ok(!said.startsWith(text),said);
  }
});
test('lists with several lines get no extra sentence after them',() => {
  assert.ok(persona.local('You told me: one\ntwo').endsWith('one\ntwo'));
});
test('replies do not open with the same action twice in a row',() => {
  let before='';
  for (let i=0;i<40;i++) { const now=persona.reply('Hello.');assert.notEqual(now,before);before=now; }
});
test('action sentences are not doubled',() => {
  for (const action of persona.actions) {
    assert.equal(persona.reply(action+' Hello.'),action+' Hello.');
    assert.equal(persona.bare(action+' Cyn: Hello.'),'Hello.');
  }
  assert.equal(persona.bare('The ocean wave. It is big.'),'The ocean wave. It is big.');
});
test('small talk answers whole messages only, with or without her name',() => {
  for (const text of ['hi','Hi Cyn!','how are you?','tell me a joke','thats creepy lol','I had a bad day at school','Goodnight, Cyn.','good girl','head pats']) assert.ok(persona.smallTalk(text),text);
  for (const text of ['hi can you add milk','how are volcanoes made','thank you note ideas','']) assert.equal(persona.smallTalk(text),null,text);
  assert.match(persona.smallTalk('who are you'),/Cyn/);
  assert.match(persona.smallTalk('who am i'),/master/);
  assert.match(persona.instruction,/master.*creator/);assert.match(persona.smallInstruction,/master/);
});
test('local model gets her manner, examples and history without action sentences',() => {
  const sent=buildDeviceMessages([{role:'user',text:'Hello'},{role:'ai',text:'Head tilt. Hi.'},{role:'user',text:'Why?'}],['my dog is Rex']);
  assert.ok(sent[0].content.startsWith(persona.smallInstruction));assert.match(sent[0].content,/Rex/);
  assert.match(sent[0].content,/flat, polite, childlike/);
  assert.deepEqual(sent.slice(-3).map(m => m.content),['Hello','Hi.','Why?']);
  sent.slice(1).forEach((m,i) => assert.equal(m.role,i%2 ? 'assistant' : 'user'));
});
test('Gemini keeps original wording and honest limits',() => {
  assert.match(persona.instruction,/flat, polite, childlike/);assert.match(persona.instruction,/not dialogue from the show/);
});
test('speech uses a modest system-voice adjustment, not an actor recording',() => {
  assert.equal(persona.voice.pitch,1.1);assert.equal(persona.voice.rate,0.83);
});
const everyList=() => [...persona.kinds.map(k => typeof k[2] === 'function' ? k[2]() : k[2]).filter(list => list.length),
  ...[...persona.first,...persona.talk].map(row => row[2]).filter(Array.isArray),...Object.values(persona.hellos),...Object.values(persona.chatter),persona.gone];
test('every list has more sweet lines than creepy ones, and comfort is never creepy',() => {
  for (const list of everyList()) {
    const creepy=list.filter(persona.isCreepy).length;
    assert.ok(list.length-creepy > creepy,String(list[0]));assert.equal(new Set(list).size,list.length);
  }
  for (const row of [...persona.first,...persona.talk]) if (row[3] === 'gentle') assert.ok(!row[2].some(persona.isCreepy),row[2][0]);
  assert.ok(!persona.chatter.gentle.some(persona.isCreepy));
});
test('creepy lines are rare, spread out, and do still happen',() => {
  const lists=everyList().filter(list => list.some(persona.isCreepy));let count=0,since=3;
  for (let i=0;i<6000;i++) {
    if (!persona.isCreepy(persona.sayLine(lists[i%lists.length]))) { since++;continue; }
    assert.ok(since >= 3 || count === 0,'at least three other lines in between');since=0;count++;
  }
  assert.ok(count > 6000*0.11 && count < 6000*0.21,String(count));
});
