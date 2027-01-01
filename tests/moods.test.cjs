const {test}=require('node:test');
const assert=require('node:assert/strict');
const persona=require('../js/persona.js');
const moods=require('../js/moods.js');
const {normalize}=require('../js/data.js');
const {buildDeviceMessages}=require('../js/device-ai.js');
const at=(day,hour,minute=0) => new Date(2027,0,day,hour,minute);
const greet=(now,memory,dimmed=false) => moods.greetingFor(now,memory,dimmed);
test('the day has five parts and 1 AM belongs to the night before',() => {
  assert.deepEqual([0,4,5,11,12,16,17,20,21,23].map(persona.partOfDay),['late','late','morning','morning','afternoon','afternoon','evening','evening','night','night']);
  assert.equal(moods.dayKey(at(3,1)),moods.dayKey(at(2,22)));
  assert.notEqual(moods.dayKey(at(3,6)),moods.dayKey(at(2,22)));
  assert.ok(moods.isNight(at(2,21)) && moods.isNight(at(2,4,59)) && !moods.isNight(at(2,5)) && !moods.isNight(at(2,20,59)));
});
test('she greets by the clock, every wording',() => {
  for (let i=0;i<30;i++) {
    assert.match(greet(at(2,8),{}),/Good morning/);
    assert.match(greet(at(2,14),{}),/Good afternoon/);
    assert.match(greet(at(2,18),{}),/Good evening/);
    assert.match(greet(at(2,22),{}),/night/);
    assert.match(greet(at(2,1),{}),/very late|past midnight/);
  }
});
test('opening again soon is quiet; a new part of the day or a long gap is not',() => {
  const now=at(2,8),memory={greeted:moods.greetKey(now),seen:now.getTime()};
  assert.equal(greet(at(2,8,30),memory),null);
  assert.match(greet(at(2,12,1),{...memory,seen:at(2,11,59).getTime()}),/afternoon/);
  const back=greet(at(2,11,30),memory);
  assert.match(back,/3 hours/);assert.match(back,/Good morning/);
  assert.match(greet(at(5,9),memory),/3 days/);
  assert.equal(greet(at(1,8),{greeted:moods.greetKey(at(1,8)),seen:now.getTime()}),null,'a clock set back is not time away');
  assert.doesNotMatch(greet(at(2,8),{}),/were gone|without you|touch your things/,'nothing to count on the first visit');
});
test('the dark screen is only mentioned when it happened',() => {
  assert.match(greet(at(2,22),{},true),/screen dark.*Tap Base/);assert.doesNotMatch(greet(at(2,22),{}),/screen dark/);
});
test('kind words make her happy, in the ways people say them',() => {
  for (const text of ['good girl','Good job Cyn!','you are amazing','You\u2019re so cute','ur the best','Cyn, you are such a good pet','I\u2019m so proud of you','I missed you','wow, you are so smart','thank you','nice work','you did great','I love you']) {
    assert.equal(persona.moodOf(text),'happy',text);assert.ok(persona.smallTalk(text),text);
  }
  for (const text of ['was this good','good pizza places','are you the best','that is a great question to ask my teacher','you are wrong','']) assert.notEqual(persona.moodOf(text),'happy',text);
});
test('she looks after him when he is not well',() => {
  for (const text of ['I\u2019m so tired','I can\u2019t sleep','i feel sick','I have a headache','my stomach hurts','I\u2019m really stressed out','I cut my finger','I had a bad day at school']) {
    assert.equal(persona.moodOf(text),'gentle',text);assert.ok(persona.smallTalk(text),text);
  }
  assert.match(persona.smallTalk("I haven't eaten all day"),/get something/);
  for (let i=0;i<30;i++) assert.ok(persona.chatter.gentle.map(persona.plain).includes(persona.plain(persona.idle('late','gentle'))));
});
test('leaving, sleeping and eating are not saved as tasks; real tasks still are',() => {
  for (const text of ['I have to go','I need to sleep','I\u2019m going to bed','I gotta go to school','brb','I need to eat dinner','i should go to sleep','I\u2019m off to bed']) assert.ok(persona.firstReply(text),text);
  for (const text of ['I need to buy milk','I have to go to the store','I need to work on my robot','I have to call mom','add Suicide Squad to my watchlist']) assert.equal(persona.firstReply(text),null,text);
});
test('words about dying get a plain, serious answer, and nothing else does',() => {
  for (const text of ['I want to die','i wanna kill myself','I don\u2019t want to live anymore','I am thinking about hurting myself','look up how to kill myself','im suicidal','I want to end it all']) {
    assert.ok(persona.isSerious(text),text);assert.match(persona.firstReply(text),/988/);assert.doesNotMatch(persona.firstReply(text),/Giggle/);
  }
  for (const text of ['add Suicide Squad to my watchlist','I want to watch Die Hard','I want to die laughing','what is a dying star','this boss killed me','how do I kill myself in minecraft','I want to diet']) assert.equal(persona.isSerious(text),false,text);
});
test('good morning at the wrong time is gently corrected',() => {
  assert.match(persona.smallTalk('Good morning!',15),/It is afternoon/);
  assert.match(persona.smallTalk('good morning Cyn',8),/^Happy tail wag\. Good morning/);
});
test('a mood runs out',() => {
  const now=at(2,12);
  assert.equal(moods.moodAt(now,{mood:'happy',moodUntil:now.getTime()+1}),'happy');
  assert.equal(moods.moodAt(now,{mood:'happy',moodUntil:now.getTime()}),'');assert.equal(moods.moodAt(now,{}),'');
});
test('every spoken action is one the app recognises, so none is doubled',() => {
  for (const text of ['be quiet','you can talk','brb','good girl','bad cyn','i want to die','I am hungry','are you jealous','good morning','I am sick']) {
    const said=persona.firstReply(text) || persona.smallTalk(text);
    assert.equal(persona.local(said),said,text);
  }
});
test('greetings survive a backup and stay out of the small model',() => {
  const chats=normalize('chats',[{role:'ai',text:'Good morning, master.',greeting:true},{role:'user',text:'Hi',greeting:true}]);
  assert.equal(chats[0].greeting,true);assert.equal(chats[1].greeting,undefined);
  assert.doesNotMatch(JSON.stringify(buildDeviceMessages(chats,[])),/Good morning, master/);
  assert.match(buildDeviceMessages(chats,[],persona.moodHint('happy',''))[0].content,/very happy/);
});
