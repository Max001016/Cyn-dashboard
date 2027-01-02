const test=require('node:test'),assert=require('node:assert/strict');
const {tidy,joinHeard,spotter,resample,reader,mel}=require('../js/hearing.js');
const each=(run,pairs) => { for (const [text,want] of pairs) assert.equal(run(text),want,JSON.stringify(text)); };
test('words he trips over are said once',() => each(tidy,[
  ['set a set a timer for two minutes','set a timer for two minutes'],['Set a, set a timer for for two minutes.','Set a timer for two minutes.'],
  ['Can you, can you tell me a, a joke?','Can you tell me a joke?'],['Can you? Can you tell me a joke?','Can you tell me a joke?'],
  ['What what time is it?','What time is it?'],['I want to um, add add milk to my list too.','I want to add milk to my list too.'],
  ['add milk add milk to my list','add milk to my list'],['the the the door','the door'],['s-s-set a t-timer','set a timer'],['I I I love you','I love you']
]));
test('names, titles, numbers and real repeats stay',() => each(tidy,[
  ['Add New York New York to my watch list.','Add New York New York to my watch list.'],['Play Duran Duran','Play Duran Duran'],
  ['No no no','No no no'],['That is very very good','That is very very good'],['My code is 2 2 5 5','My code is 2 2 5 5'],['Bye bye','Bye bye'],
  ['Add Spider-Man: Brand New Day to my watch list.','Add Spider-Man: Brand New Day to my watch list.'],['Ha-ha','Ha-ha'],['Set a timer for twenty-two minutes.','Set a timer for twenty-two minutes.']
]));
test('"too" when it cannot be the number',() => each(tidy,[
  ['add milk to my list two','add milk to my list too'],['Add milk to my shopping list to.','Add milk to my shopping list too.'],['add that to my watch list 2','add that to my watch list too'],
  ['I love you two','I love you too'],['me two','me too'],['That is two loud.','That is too loud.'],['There is two much noise','There is too much noise'],["it's 2 late for that","it's too late for that"]
]));
test('a real two stays two',() => each(tidy,[
  ['set a timer for two minutes','set a timer for two minutes'],['give me two','give me two'],['what is two plus two','what is two plus two'],['add Toy Story two to my watch list','add Toy Story two to my watch list'],
  ['I watched It 2','I watched It 2'],['how are you two','how are you two'],['two big dogs','two big dogs'],['I read chapter two.','I read chapter two.'],['tell me two.','tell me two.'],['I need two small.','I need two small.'],['talk to me','talk to me'],['what should I add it to','what should I add it to']
]));
test('her name',() => each(tidy,[['hey sin what time is it','hey Cyn what time is it'],['Good girl, syn.','Good girl, Cyn.'],['it is a sin','it is a sin']]));
test('a phone that hands over the same words again adds nothing',() => each(joinHeard,[
  [['add milk to my list','add milk to my list'],'add milk to my list'],[['add','add milk','Add milk to my list'],'Add milk to my list'],
  [['add milk to my list','to my list please'],'add milk to my list please'],[['what time','is it'],'what time is it'],[['set a timer for two','two minutes'],'set a timer for two two minutes'],[['','hello'],'hello'],[[],'']
]));
test('speech is told from a quiet room, a noisy room and a knock',() => {
  const noise=level => Float32Array.from({length:2048},(_,i) => level*Math.sin(i*i)),run=(spot,level,times) => Array.from({length:times},() => spot(noise(level))).filter(Boolean).length;
  for (const room of [0.0005,0.01,0.03]) { const spot=spotter();run(spot,room,120);assert.equal(run(spot,room,60),0,`room ${room}`);assert.equal(run(spot,0.3,1),0,'a knock');run(spot,room,10);assert.ok(run(spot,room*6+0.02,20)>=18);run(spot,room,3);assert.equal(run(spot,room,30),0,'quiet again'); }
});
test('sound and word pieces',() => {
  assert.equal(resample(new Float32Array(48000),48000).length,16000);assert.equal(resample(new Float32Array(44100),44100).length,16000);
  const pic=mel(Float32Array.from({length:16000},(_,i) => Math.sin(i/5)));assert.equal(pic.length,240000);assert.ok(pic.every(Number.isFinite));
  assert.equal(reader({'Hey':1,'\u0120Cyn':2,'\u00c3\u00a9':3})([1,2,3]),'Hey Cyné');
});
