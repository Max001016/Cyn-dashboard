const test=require('node:test'),assert=require('node:assert');
const {buildDeviceMessages,plainText}=require('../js/device-ai.js');
const chat=(role,text) => ({role,text});

test('the question is last and related facts reach the model',() => {
  const messages=buildDeviceMessages([chat('user','gift ideas for my dog?')],['my dog is Zorro'],'Base Mode');
  assert.equal(messages[0].role,'system');
  assert.match(messages[0].content,/Zorro/);
  assert.deepEqual(messages.at(-1),{role:'user',content:'gift ideas for my dog?'});
});
test('no related facts means no facts section',() => {
  assert.doesNotMatch(buildDeviceMessages([chat('user','hi')],[],'Base Mode')[0].content,/told you/);
});
test('long history stays bounded, keeps the newest question and starts with the user',() => {
  const chats=[];
  for (let i=0;i<30;i++) chats.push(chat('user',`q${i} ${'x'.repeat(900)}`),chat('ai',`a${i} ${'y'.repeat(900)}`));
  chats.push(chat('user','newest question'));
  const messages=buildDeviceMessages(chats,Array(50).fill('z'.repeat(5000)),'Base Mode');
  assert.ok(messages.reduce((n,m) => n+m.content.length,0) < 4500);
  assert.equal(messages[1].role,'user');
  assert.equal(messages.at(-1).content,'newest question');
});
test('a very long question is cut, not dropped',() => {
  assert.equal(buildDeviceMessages([chat('user','w'.repeat(9000))],[],'Base Mode').at(-1).content.length,2000);
});
test('Markdown marks are removed, ordinary symbols stay',() => {
  assert.equal(plainText('## Plan\n**Jab** 2 * 3 = 6'),'Plan\nJab 2 * 3 = 6');
});
