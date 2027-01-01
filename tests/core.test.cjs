const {test}=require('node:test');
const assert=require('node:assert/strict');
const {clockKind,calculate,timerSeconds,explicitTarget,normalizeText}=require('../js/commands.js');
const data=require('../js/data.js');
const brain=require('../js/brain.js');
const {buildContents}=require('../js/ai.js');

for (const [input,want] of Object.entries({'2 + 3 * 4':'14','10 - 4':'6','what is 5x5':'25','(2+3)*4':'20','-2 * 3':'-6','2 / 0':'undefined (division by zero or overflow)','0.1 + 0.2':'0.30000000000000004'}))
  test(`math: ${input}`,() => assert.equal(calculate(input),want));
for (const input of ['what is 2 + 3 apples','2 + 3 +','2**3','1..2+3','(2+3','2 3 + 4','today 2 + 3','this is a hypothesis'])
  test(`no partial math: ${input}`,() => assert.equal(calculate(input),null));
for (const [input,want] of [['start a 30 second rest timer',30],['45 second timer',45],['2 minute timer',120],['60s rest',60],['1 hour 2 minutes 3 seconds countdown',3723],['0.5 minute timer',30],['0s timer',null],['9999999999h timer',null],['sometimes I get tired',null],['what time is it',null],['30 seconds ago',null]])
  test(`timer: ${input}`,() => assert.equal(timerSeconds(input),want));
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
