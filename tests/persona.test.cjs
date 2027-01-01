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
  assert.match(persona.smallTalk('who am i'),/master|Favorite/);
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
test('no list has more creepy lines than sweet ones, and comfort is never creepy',() => {
  for (const list of everyList()) {
    const creepy=list.filter(persona.isCreepy).length;
    assert.ok(list.length-creepy >= creepy,String(list[0]));assert.equal(new Set(list).size,list.length);
  }
  for (const row of [...persona.first,...persona.talk]) if (row[3] === 'gentle') assert.ok(!row[2].some(persona.isCreepy),row[2][0]);
  assert.ok(!persona.chatter.gentle.some(persona.isCreepy));
});
test('about one line in three is creepy, never two in a row',() => {
  const lists=everyList().filter(list => list.some(persona.isCreepy));let count=0,before=false;
  for (let i=0;i<12000;i++) {
    const creepy=persona.isCreepy(persona.sayLine(lists[i%lists.length]));
    assert.ok(!(creepy && before),'two in a row');before=creepy;if (creepy) count++;
  }
  assert.ok(count > 12000*0.30 && count < 12000*0.37,String(count));
});
test('phone AI replies get a creepy aside one time in three, never on a heavy subject or in its memory',() => {
  let count=0;
  for (let i=0;i<12000;i++) if (persona.aside('What is a black hole?','A very heavy star, master.','')) count++;
  assert.ok(count > 12000*0.30 && count < 12000*0.37,String(count));
  for (let i=0;i<200;i++) {
    assert.equal(persona.aside('My grandma died','Oh no, master.',''),'');
    assert.equal(persona.aside('I got bullied today','That is not right, master.',''),'');
    assert.equal(persona.aside('Guess what','I am sorry, master.',''),'');
    assert.equal(persona.aside('Guess what','What is it?','gentle'),'');
  }
  for (const line of persona.asides) assert.equal(persona.withoutAside(`It is a star. ${line}`),'It is a star.');
  assert.equal(persona.withoutAside('It is a star.'),'It is a star.');
});

test('does not repeat a recent line while it still has others',() => {
  const lines=['a1','a2','a3','a4'];
  for (let round=0;round<200;round++) assert.equal(new Set([0,1,2].map(() => persona.sayLine(lines))).size,3);
  assert.equal(persona.sayLine(['only']),'only');assert.equal(persona.sayLine(['only']),'only');
});

const NAMES=/, (?:Favorite|sir|master|creator)(?=[.!?,]|$)/;
test('she calls him something only now and then, mostly her nickname for him, never twice running',() => {
  const lists=everyList().filter(list => typeof list[0] === 'string'),seen={};let named=0,before=false;
  for (let i=0;i<20000;i++) {
    const line=persona.sayLine(lists[i%lists.length]),name=line.match(NAMES)?.[0].slice(2);
    assert.ok(!line.includes('{you}') && !line.includes('\u0000'),line);
    assert.ok(!(name && before),'two in a row');before=Boolean(name);
    if (name) { named++;seen[name]=(seen[name] || 0)+1; }
  }
  assert.ok(named > 20000*0.08 && named < 20000*0.25,String(named));
  assert.ok(seen.Favorite > seen.master+seen.creator && seen.sir > seen.master,JSON.stringify(seen));
  assert.ok(seen.master+seen.creator < 20000*0.05,JSON.stringify(seen));
});
test('every fixed line reads well without a name',() => {
  for (const line of [...everyList().flat(),persona.timerDone,persona.stretch(45),...persona.asides]) if (typeof line === 'string') {
    const said=persona.plain(line);assert.match(said,/^[A-Z]/);assert.ok(!/\{|, [.!?,]/.test(said),said);
  }
});
test('the small AI cannot put a name in every reply',() => {
  let named=0;
  for (let i=0;i<5000;i++) if (NAMES.test(persona.address(persona.places('Hello master. I had tea, master. How are you, master?')))) named++;
  assert.ok(named > 5000*0.15 && named < 5000*0.3,String(named));
  const clean=text => persona.plain(persona.places(text));
  assert.equal(clean('Hello master. I had tea, master. How are you, master?'),'Hello. I had tea. How are you?');
  assert.equal(clean('Master, look at this.'),'Look at this.');
  for (const text of ['He is a chess master.','First, master the basics.','Yes, a master key opens every door.','The creator of Zelda is Miyamoto.']) assert.equal(clean(text),text);
  const sent=buildDeviceMessages([{role:'user',text:'Hi'},{role:'ai',text:'Head tilt. Hello, master.'},{role:'user',text:'Why?'}],[]);
  assert.equal(sent.at(-2).content,'Hello.');
});
