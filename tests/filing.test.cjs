const test=require('node:test'),assert=require('node:assert/strict');
globalThis.spokenNumbers=require('../js/commands.js').spokenNumbers;
const {parse,matches,repairBooks,repairShows,modeRequest}=require('../js/filing.js');
const books=[{title:'The Alchemist',page:5}],shows=[{title:'Spider-Man: Brand New Day',stage:'To Watch'},{title:'Steven Universe',stage:'To Watch'}];
const say=(text,known={books,shows}) => { const r=parse(text,known);return r ? [r.act,r.kind,r.title,r.page,r.stage].map(v => v ?? '').join('|').replace(/\|+$/,'') : null; };
const SAID=[
  // What he really said.
  ['Add the alchemist to my list of books to read','save|book|The Alchemist'],
  ['Update I am on page 20 of the alchemist','save|book|The Alchemist|20'],
  ['Add the alchemist to my book tracker I am on page 20','save|book|The Alchemist|20'],
  ["Add the book quotation, the alchemist quotation, to my list of read books and follow the fact that I'm on page 20.",'save|book|The Alchemist|20'],
  ["I'm on page 20 of the book 'The Alchemist'",'save|book|The Alchemist|20'],
  ["log the book I'm reading, I'm on page 20 of The Alchemist",'save|book|The Alchemist|20'],
  ["log that I'm reading The Alchemist and I'm on page 20",'save|book|The Alchemist|20'],
  ['log The Alchemist as reading, page 20','save|book|The Alchemist|20'],
  ['mark The Alchemist as page 20','save|book|The Alchemist|20'],
  ['reading The Alchemist page 20','save|book|The Alchemist|20'],
  ["Put Spider-Man: Brand New Day into my already have watched list",'save|show|Spider-Man: Brand New Day||Have Watched'],
  ['Move Spider-Man: Brand New Day from to watch to already have watched','save|show|Spider-Man: Brand New Day||Have Watched'],
  ['Put Spider-Man: Brand New Day into my already have watched list','save|show|Spider-Man: Brand New Day||Have Watched'],
  ['Add Steven Universe to my already watched list','save|show|Steven Universe||Have Watched'],
  // Books.
  ["I'm on page twenty of Dune",'save|book|Dune|20'],['I am at page one hundred and five in Dune','save|book|Dune|105'],
  ['page 42 of the hobbit','save|book|The Hobbit|42'],["I'm on page 50 out of 300 of the hobbit",'save|book|The Hobbit|50'],
  ['Log that I read up to page 88 in Project Hail Mary','save|book|Project Hail Mary|88'],['set the alchemist to page 31','save|book|The Alchemist|31'],
  ['update my book to page 33','save|book|The Alchemist|33'],["I'm on page 40",'save|book|The Alchemist|40'],
  ['add the book 1984 to my books','save|book|1984'],['put "Of Mice and Men" in my book tracker','save|book|Of Mice and Men'],
  ['track the book called the giver, I am on page 12','save|book|The Giver|12'],['I am 60 pages into dune','save|book|Dune|60'],
  ['add a book called holes','save|book|Holes'],['remove the alchemist from my books','remove|book|The Alchemist'],
  ['delete the book the alchemist','remove|book|The Alchemist'],['take the alchemist off my book tracker','remove|book|The Alchemist'],
  ['Hey Cyn, can you please add catching fire to my reading list','save|book|Catching Fire'],
  // Shows and stages.
  ['move Steven Universe to have watched','save|show|Steven Universe||Have Watched'],['move steven universe from to watch to have watched','save|show|Steven Universe||Have Watched'],
  ['mark Steven Universe as watched','save|show|Steven Universe||Have Watched'],['put Dune in the watched section','save|show|Dune||Have Watched'],
  ['add Arcane to the list of shows I have already seen','save|show|Arcane||Have Watched'],['add Arcane to my finished list','save|show|Arcane||Have Watched'],
  ['add Arcane to going to watch','save|show|Arcane||Going to Watch'],['put Arcane under to watch','save|show|Arcane||To Watch'],
  ['add Back to the Future to my watchlist','save|show|Back to the Future'],['add back to the future to my already watched list','save|show|Back to the Future||Have Watched'],
  ['put the movie The Iron Giant on my watchlist','save|show|The Iron Giant'],['add The Lord of the Rings to movies I want to watch','save|show|The Lord of the Rings||To Watch'],
  ['remove Steven Universe from my watchlist','remove|show|Steven Universe'],['add the show murder drones to my have watched list please','save|show|Murder Drones||Have Watched'],
  ['change Steven Universe to already watched','save|show|Steven Universe||Have Watched'],['add to my watched list: Arcane','save|show|Arcane||Have Watched'],
  // Not about books or shows.
  ['what page am I on in The Alchemist',null],['add milk to my shopping list',null],['I feel sad today',null],['set a timer for 20 minutes',null],['tell me a story about a book',null],['add 20 and 30',null],['move my bike to the garage',null],['do you like The Alchemist',null],['save my progress',null],['put a page marker on my desk',null],['mark is my friend',null],['take a break',null],['remember that my sister is on page 3 of her essay',null]
];
for (const [text,want] of SAID) test(`filing: ${text}`,() => assert.equal(say(text),want));
test('asks which book when it cannot know',() => assert.equal(parse("I'm on page 9",{books:[{title:'A'},{title:'B'}]}).act,'which'));
test('repairs the two broken books he has, and leaves good ones alone',() => {
  const broken=[{title:"the book quotation, the alchemist quotation, to my list of read books and follow the fact that I'm on page 20",page:0,total:0},{title:'the alchemist to my book tracker I am on page 20',page:0,total:0}];
  assert.deepEqual(repairBooks(broken),[{title:'The Alchemist',page:20,total:0}]);
  const good=[{title:'On My Way to the Books',page:3,total:0},{title:'dune',page:30,total:0}];assert.deepEqual(repairBooks(good),good);
});
test('repairs broken show titles and their stage, and leaves good ones alone', () => {
  const broken=[{title:'Spider-Man: Brand New Day into my already have watched list',stage:'To Watch'},{title:'Dune to my going to watch list',stage:'To Watch'}];
  assert.deepEqual(repairShows(broken),[{title:'Spider-Man: Brand New Day',stage:'Have Watched'},{title:'Dune',stage:'Going to Watch'}]);
  const good=[{title:'Back to the Future',stage:'To Watch'},{title:'The Iron Giant',stage:'Have Watched'}];assert.deepEqual(repairShows(good),good);
});
test('finds what to remove',() => { assert.equal(matches('alchemist',[{title:'The Alchemist'},{title:'the alchemist to my list'}]).length,1);assert.equal(matches('dune',[{title:'Dune Messiah'}]).length,1);assert.equal(matches('un',[{title:'Dune'}]).length,0); });
test('modes by voice',() => {
  for (const [text,mode] of [['Go to library mode.','library'],['switch over to planning','planning'],['take me to martial arts mode','martialArts'],['night mode','night'],['open the engineering section please','engineering'],['go back to base','base'],['library',null],['go to the library to get a book',null],['start planning my week',null]]) assert.equal(modeRequest(text),mode,text);
});
