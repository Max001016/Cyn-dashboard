const {test}=require('node:test');
const assert=require('node:assert/strict');
const persona=require('../js/persona.js');
const {buildDeviceMessages}=require('../js/device-ai.js');
test('Cyn wrapper preserves the exact fact, number and saved title',() => {
  for (const text of ['2 + 3 * 4 equals 14.','Added "Jarvis book 42" to your tasks.','You told me: my dog is Zorro.']) {
    assert.equal(persona.reply(text),'Head tilt. '+text);
  }
});
test('action sentences are not doubled',() => {
  for (const action of persona.actions) assert.equal(persona.reply(action+' Hello.'),action+' Hello.');
});
test('local model receives original Cyn manner and honest capability limits',() => {
  const prompt=buildDeviceMessages([{role:'user',text:'Hello'}],[],'Base')[0].content;
  assert.ok(prompt.includes(persona.instruction));
  assert.match(prompt,/Cyn/);assert.match(prompt,/flat, polite, childlike/);
  assert.match(prompt,/not dialogue from the show/);assert.match(prompt,/do not invent/);
  assert.match(prompt,/built-in commands, not you/);
});
test('speech uses a modest system-voice adjustment, not an actor recording',() => {
  assert.equal(persona.voice.pitch,1.1);assert.equal(persona.voice.rate,0.83);
});
