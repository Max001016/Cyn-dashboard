const {test}=require('node:test');
const assert=require('node:assert/strict');
const L=require('../js/lookup.js');
const data=require('../js/data.js');
const ask=(text,previous) => L.lookupRequest(text,previous);

for (const [input,want] of [
  ['look up Ghost of Yotei',{topic:'Ghost of Yotei',site:false}],
  ['Can you search up murder drones please?',{topic:'murder drones',site:false}],
  ['look murder drones up',{topic:'murder drones',site:false}],
  ['Hey Cyn, google the capital of Australia',{topic:'capital of Australia',site:false}],
  ['search the web for black holes',{topic:'black holes',site:false}],
  ['find the height of Everest online',{topic:'height of Everest',site:false}],
  ['look up a 5 minute rest workout',{topic:'5 minute rest workout',site:false}],
  ['give me the link to the Nike website',{topic:'Nike',site:true}],
  ['whats the website for YouTube',null],
  ["what's the website for YouTube?",{topic:'YouTube',site:true}],
  ['I need the official website for PlayStation',{topic:'PlayStation',site:true}],
  ['send me Nike’s website',{topic:'Nike',site:true}],
  ['apple website link please',{topic:'apple',site:true}],
  ['find the returns page on the Nike website',{topic:'returns',site:true,place:'Nike'}],
  ['find me the page about refunds on the Steam site',{topic:'refunds',site:true,place:'Steam'}]
]) test(`lookup: ${input}`,() => assert.deepEqual(ask(input),want));
for (const input of ['add Dune to my watchlist','show my tasks','show my books','search my tasks','find my book','what page am I on in Dune','what is the page for Dune','look at this','look up at the sky','google is weird','what time is it','start a 90 second timer','I need to fix my website','find me a joke','what is a volcano','I want a website for my band','remember that my site is blue','open library mode'])
  test(`not a lookup: ${input}`,() => assert.equal(ask(input),null));
test('"look it up" uses the last question, and asks when there is none',() => {
  assert.deepEqual(ask('look it up','Do you know who made Murder Drones?'),{topic:'who made Murder Drones',site:false});
  assert.deepEqual(ask('give me the link','Who made Murder Drones?'),{topic:'Who made Murder Drones',site:true});
  assert.deepEqual(ask('look it up'),{missing:true});
});
test('a page is used only when its whole title was asked about',() => {
  const pages=['Marvel Rivals','Ghost of Yōtei','Ghost of Tsushima'].map(title => ({title,pageprops:{}}));
  assert.equal(L.pickPage(pages,'how many rivals in ghost of yotei').page.title,'Ghost of Yōtei');
  assert.equal(L.pickPage(pages,'chocolate cake'),null);
  assert.equal(L.pickPage([{title:'Mercury',pageprops:{disambiguation:''}}],'mercury'),null);
});
test('summaries stop at a sentence, not at an initial',() => {
  const text='J. R. R. Tolkien was an English writer who wrote a great many books about hobbits and rings. '+'He also liked trees '.repeat(30)+'.';
  assert.equal(L.summary(text),'J. R. R. Tolkien was an English writer who wrote a great many books about hobbits and rings.');
  assert.ok(L.summary('word '.repeat(200)).endsWith('…'));
});
test('official sites skip old, deprecated and unsafe addresses',() => {
  const claim=(value,more={}) => ({rank:'normal',mainsnak:{datavalue:{value}},...more});
  assert.equal(L.officialSite({claims:{P856:[claim('https://old.example',{qualifiers:{P582:[{}]}}),claim('https://bad.example',{rank:'deprecated'}),claim('https://good.example')]}}),'https://good.example/');
  assert.equal(L.officialSite({claims:{P856:[claim('javascript:alert(1)')]}}),null);
  assert.equal(L.officialSite(undefined),null);
});
test('saved links survive a backup, unsafe ones are dropped',() => {
  const link={label:'Open',url:'https://example.com/'};
  const [chat]=data.normalize('chats',[{role:'ai',text:'x',links:[link,{label:'bad',url:'javascript:alert(1)'},{url:'https://x.example'}]}]);
  assert.deepEqual(chat.links,[link]);
  assert.equal('links' in data.normalize('chats',[{role:'ai',text:'x',links:'no'}])[0],false);
});
