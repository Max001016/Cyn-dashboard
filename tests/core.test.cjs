const {test}=require('node:test');
const assert=require('node:assert/strict');
const {trailingAdd,listNamed,repairWatchlist,clockKind,asksToStartTimer,spellDuration,calculate,timerSeconds,explicitTarget,normalizeText}=require('../js/commands.js');
const data=require('../js/data.js');
const brain=require('../js/brain.js');
const {buildContents}=require('../js/ai.js');

for (const [input,want] of Object.entries({'2 + 3 * 4':'14','10 - 4':'6','what is 5x5':'25','(2+3)*4':'20','-2 * 3':'-6','2 / 0':'undefined (division by zero or overflow)','0.1 + 0.2':'0.30000000000000004'}))
  test(`math: ${input}`,() => assert.equal(calculate(input),want));
for (const input of ['what is 2 + 3 apples','2 + 3 +','2**3','1..2+3','(2+3','2 3 + 4','today 2 + 3','this is a hypothesis'])
  test(`no partial math: ${input}`,() => assert.equal(calculate(input),null));
for (const [input,want] of [['start a 30 second rest timer',30],['45 second timer',45],['2 minute timer',120],['60s rest',60],['1 hour 2 minutes 3 seconds countdown',3723],['0.5 minute timer',30],['0s timer',null],['9999999999h timer',null],['sometimes I get tired',null],['what time is it',null],['30 seconds ago',null]])
  test(`timer: ${input}`,() => assert.equal(timerSeconds(input),want));
for (const [input,want] of [
  ['do a one minute and 30 second timer',90],
  ['No, I need a one minute and 30-second timer, one that lasts a minute and 30 seconds.',90],
  ['No, I want a timer that is a minute 30 seconds, about 90 seconds in total',90],
  ['timer for a minute and thirty seconds',90],['set a minute and a half timer',90],['one and a half minute timer',90],
  ['1:30 timer',90],['one minute thirty timer',90],['1m30s timer',90],['a one-minute-thirty-second timer',90],['start a minute timer',60],
  ['minute and 30 second timer',90],['twenty-five minute timer',1500],['half an hour timer',1800],['timer for an hour and a half',5400],['timer for half a minute',30],
  ['one minute timer and 30 seconds',90],['ninety second timer',90],['a hundred and twenty second timer',120],['two hours and five minutes timer',7500],
  ['set a timer, not 30 seconds, 90 seconds',90],['30 second timer, no, I meant 2 minutes',120],['start a 90 second timer for my 10 minute workout',90],
  ['two and a half hour timer',9000],['1.5 minute timer',90],['10 minute 30 second timer',630],['5 minute timer and a 10 minute timer',300],['rest for 2 minutes',120],['start a timer',null],['start a second timer',null],['my timer is for one of them',null]])
  test(`spoken timer: ${input}`,() => assert.equal(timerSeconds(input),want));
test('a timer request is not saved as a list item, but a list item stays one',() => {
  for (const q of ['I need to set a one minute and 30 second timer','put on a 5 minute timer','no, I need to start a 90 second timer']) assert.equal(asksToStartTimer(q),true,q);
  for (const q of ['add 5 minute timer to my materials','I need to buy a 5 minute timer','log bench press with 90 second rest','put a 5 minute timer on my shopping list']) assert.equal(asksToStartTimer(q),false,q);
  assert.deepEqual([90,60,3723,45].map(spellDuration),['1 minute 30 seconds','1 minute','1 hour 2 minutes 3 seconds','45 seconds']);
});
test('clock questions with words around them still use the real clock',() => {
  for (const q of ['what is the current time','what\'s the current time?','Hi Cyn. What time is it?','no, what time is it','I asked what time it is','can I ask what time it is','I want to know what time it is right now','what time is it here','do you have the time','what time is it today'])
    assert.equal(clockKind(q),'time',q);
  for (const q of ['what is the date and time','what time is it? what day is it?']) assert.equal(clockKind(q),'both',q);
  for (const q of ['what is the current time in Japan','what time is it in Tokyo right now','what is the time limit','what time is it when it is noon here in Paris','I had the time of my life']) assert.equal(clockKind(q),null,q);
});
test('clock questions in everyday wording use the real clock',() => {
  for (const q of ['what time is it','What time is it?','hey Cyn, what time is it right now?','can you tell me the time please','do you know what time it is','tell me what time it is','what’s the time','whats the time','current time','time'])
    assert.equal(clockKind(q),'time',q);
  for (const q of ['what day is it','what day is it today?','what is the date','what\'s today\'s date','today\'s date','hey cyn what is the date today','what\'s today','can you tell me what day it is'])
    assert.equal(clockKind(q),'date',q);
  for (const q of ['what time is my belt test','what time is it in Tokyo','time flies','what is time','what day is my exam','date night ideas','hey cyn','now','tell me a joke','what\'s today\'s plan'])
    assert.equal(clockKind(q),null,q);
});
test('target uses words, not party substrings or show verbs',() => {
  assert.equal(explicitTarget('party hats'),null);
  assert.equal(explicitTarget('show my tasks'),'planning');
  assert.equal(explicitTarget('show my books'),'books');
  assert.equal(normalizeText('what’s on my watchlist?'),"what's on my watchlist");
});
test('legacy watchlist and partial backup remain compatible',() => {
  assert.deepEqual(data.validateBackup({watchlist:['Dune'],mode:'night'}),{watchlist:[{title:'Dune',stage:'To Watch'}]});
  assert.deepEqual(data.validateBackup({books:[{title:'Dune',page:30}]}),{books:[{title:'Dune',page:30,total:0}]});
});
for (const backup of [null,[],{}, {tasks:'abc'},{tasks:[null]},{watchlist:[null]},{watchlist:[{title:'X',stage:'bad'}]},{chats:[{role:'system',text:'x'}]},{books:[{title:'X',page:-1}]},{maLogs:[{drill:'A'}]},{facts:[{}]}])
  test(`reject invalid backup ${JSON.stringify(backup)}`,() => assert.throws(() => data.validateBackup(backup)));
test('a single invalid field rejects the complete backup',() => assert.throws(() => data.validateBackup({tasks:['valid'],books:'invalid'})));
test('corrupt saved data has a recoverable original',() => {
  const map=new Map([['jarvis_tasks','{bad'],['jarvis_materials','["steel"]']]);
  global.localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const loaded=data.load();
  assert.deepEqual(loaded.tasks,[]);assert.deepEqual(loaded.materials,['steel']);
  assert.equal(map.get('jarvis_tasks_recovery'),'{bad');
});
test('storage failure rolls back previous fields',() => {
  const map=new Map([['jarvis_tasks','["old"]'],['jarvis_books','[]']]);
  global.localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>{if(k==='jarvis_books')throw Error('full');map.set(k,v);},removeItem:k=>map.delete(k)};
  assert.equal(data.persist({tasks:['new'],books:[]}),false);
  assert.equal(map.get('jarvis_tasks'),'["old"]');
});
test('history includes prior turns with API roles and actual photo bytes',() => {
  const image={mimeType:'image/png',data:'fixture'};
  const contents=buildContents([{role:'ai',text:'orphan',cloud:true},{role:'user',text:'My name is Max',cloud:true},{role:'ai',text:'Hello',cloud:true},{role:'user',text:'Who am I?',cloud:true}],image);
  assert.deepEqual(contents.map(x=>x.role),['user','model','user']);
  assert.equal(contents[0].parts[0].text,'My name is Max');
  assert.deepEqual(contents.at(-1).parts.at(-1),{inlineData:image});
});
test('request history is bounded and adjacent roles consolidated',() => {
  const contents=buildContents(Array.from({length:60},(_,i)=>({role:'user',text:String(i),cloud:true})));
  assert.equal(contents.length,1);assert.equal(contents[0].parts.length,40);
});
test('PR 1 offline brain handles memory, recall, tasks and curly apostrophes',() => {
  assert.deepEqual(brain.parseMemoryCommand('remember that my dog is Zorro'),{type:'remember',text:'my dog is Zorro'});
  assert.deepEqual(brain.parseMemoryCommand('don’t forget to buy milk'),{type:'task',text:'buy milk'});
  assert.deepEqual(brain.bestMatches('dog',[{text:'my dog is Zorro'},{text:'steel'}]),[{text:'my dog is Zorro'}]);
});

test('unreadable facts are preserved for recovery',() => {
  const map=new Map([['jarvis_facts','{broken']]);
  global.localStorage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  assert.deepEqual(data.load().facts,[]);
  assert.equal(map.get('jarvis_facts_recovery'),'{broken');
});

test('cloud history excludes local, untagged and fallback turns, and merges remaining roles',() => {
  const contents=buildContents([
    {role:'user',text:'OLD_PRIVATE'}, {role:'ai',text:'LOCAL_SECRET'},
    {role:'user',text:'cloud question',cloud:true},
    {role:'ai',text:'visible saved-list confirmation',cloud:true,cloudText:'original cloud answer'},
    {role:'user',text:'device-only question'}, {role:'ai',text:'device-only answer'},
    {role:'user',text:'failed cloud question',cloud:true}, {role:'ai',text:'PRIVATE offline fallback'},
    {role:'user',text:'follow-up',cloud:true}
  ]);
  assert.deepEqual(contents.map(c=>c.role),['user','model','user']);
  assert.deepEqual(contents.at(-1).parts,[{text:'failed cloud question'},{text:'follow-up'}]);
  assert.equal(contents[1].parts[0].text,'original cloud answer');
  assert.doesNotMatch(JSON.stringify(contents),/PRIVATE|LOCAL_SECRET|device-only|saved-list confirmation/);
});
test('cloud provenance survives backup validation; legacy and malformed flags stay local',() => {
  assert.deepEqual(data.validateBackup({chats:[
    {role:'ai',text:'visible',cloud:true,cloudText:'original'},
    {role:'user',text:'legacy'},
    {role:'user',text:'not a boolean',cloud:'true',cloudText:'never send'}
  ]}).chats,[
    {role:'ai',text:'visible',cloud:true,cloudText:'original'},
    {role:'user',text:'legacy'},
    {role:'user',text:'not a boolean'}
  ]);
});

test('a request after the name is not part of the name',() => {
  for (const [said,item,target,stage] of [
    ['Spider-Man: Brand New Day, add to my watch list','Spider-Man: Brand New Day','watchlist',undefined],
    ['I want to watch Spider-Man: Brand New Day, add it to my watch list','Spider-Man: Brand New Day','watchlist',undefined],
    ['add Spider-Man: Brand New Day add to watch list','Spider-Man: Brand New Day','watchlist',undefined],
    ['Steven Universe add to my watched list','Steven Universe','watchlist','Have Watched'],
    ['Steven Universe, put it in my already watched list','Steven Universe','watchlist','Have Watched'],
    ['I already watched Steven Universe, add it to my watched list','Steven Universe','watchlist','Have Watched'],
    ['I need to buy milk, add it to my shopping list','milk','planning',undefined]]) {
    const got=trailingAdd(said);
    assert.deepEqual([got.item,got.target,got.stage],[item,target,stage],said);
  }
  for (const said of ['what should I put on my watch list','don\'t add to my watch list','add Arrival to my watchlist','add milk and add eggs to my tasks','I love Dune, add it to my watch list','Dune'])
    assert.equal(trailingAdd(said),null,said);
});
test('each stage of the watchlist can be named',() => {
  for (const name of ['watched list','already watched list','already watched','have watched','stuff that was already watched','stuff I\'ve already watched','shows I have seen']) assert.equal(listNamed(name).stage,'Have Watched',name);
  assert.equal(listNamed('going to watch list').stage,'Going to Watch');
  assert.equal(listNamed('to watch list').stage,'To Watch');
  assert.deepEqual([listNamed('watch list').target,listNamed('watch list').stage],['watchlist',undefined]);
});
test('titles saved with the request in them are repaired, others are untouched',() => {
  const good=[{title:'The Ones to Watch',stage:'To Watch'},{title:'Dune',stage:'Going to Watch'}];
  assert.deepEqual(repairWatchlist(good),good);
  assert.deepEqual(repairWatchlist([{title:'Steven Universe Add to My Watched List',stage:'To Watch'},{title:'Spider-Man: Brand New Day Add to My Watch List',stage:'Going to Watch'},{title:'Dune add to watch list',stage:'To Watch'},good[1]]),
    [{title:'Steven Universe',stage:'Have Watched'},{title:'Spider-Man: Brand New Day',stage:'Going to Watch'},good[1]]);
});
