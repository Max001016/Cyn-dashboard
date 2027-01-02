const test=require('node:test'),assert=require('node:assert/strict');
/* A small stand-in for the browser's lists, so the AI action tags can be checked without a page. */
globalThis.state={watchlist:[{title:'Dune',stage:'To Watch'}],books:[{title:'The Alchemist',page:5,total:0}],tasks:[],materials:[]};
const log=[];
globalThis.addWatchlistEntry=(title,stage) => {
  const found=state.watchlist.find(w => w.title.toLowerCase() === title.toLowerCase());
  if (found) found.stage=stage; else state.watchlist.unshift({title,stage});
};
globalThis.addOrUpdateBook=(title,page,total) => {
  const found=state.books.find(b => b.title.toLowerCase() === title.toLowerCase());
  if (found) { if (Number.isFinite(page)) found.page=page; if (Number.isFinite(total)) found.total=total; }
  else state.books.unshift({title,page:page || 0,total:total || 0});
};
globalThis.applyListMutation=(target,item,stage) => {
  log.push([target,item,stage]);
  if (target === 'watchlist') { addWatchlistEntry(item,stage || 'To Watch');return `${state.watchlist.some(w => w.title === item && w.stage !== stage) || log.some(([t,i]) => t === 'watchlist' && i === item) ? 'Moved' : 'Added'} "${item}" to ${stage || 'To Watch'}.`; }
  if (target === 'books') { addOrUpdateBook(item);return `Added "${item}" to your books.`; }
  const key=target === 'engineering' ? 'materials' : 'tasks';
  if (!state[key].includes(item)) state[key].unshift(item);
  return `Added "${item}" to your ${key}.`;
};
const {applyAiActionTags,takeAiActionTags,stripAiTags}=require('../js/ai.js');

test('AI tags put a show in the right stage and move it when asked',() => {
  const reply=applyAiActionTags('All done. [ADD_WATCHLIST: Spider-Man: Brand New Day | Have Watched]');
  assert.equal(reply,'All done.\nMoved "Spider-Man: Brand New Day" to Have Watched.');
  assert.deepEqual(state.watchlist[0],{title:'Spider-Man: Brand New Day',stage:'Have Watched'});
  const moved=applyAiActionTags('[MOVE_WATCHLIST: Dune | Going to Watch]');
  assert.equal(moved,'Moved "Dune" to Going to Watch.');
  assert.equal(state.watchlist.find(w => w.title === 'Dune').stage,'Going to Watch');
});

test('an AI add without a stage keeps the stage a show already has',() => {
  state.watchlist.find(w => w.title === 'Dune').stage='Have Watched';
  const reply=applyAiActionTags('[ADD_WATCHLIST: Dune]');
  assert.match(reply,/already on your watchlist/);
  assert.equal(state.watchlist.find(w => w.title === 'Dune').stage,'Have Watched');
  assert.equal(state.watchlist.filter(w => w.title === 'Dune').length,1);
});

test('AI tags update a book page and total, and add a new book',() => {
  const reply=applyAiActionTags('Reading is fun. [BOOK_PAGE: The Alchemist | 20 | 300]');
  assert.match(reply,/Updated "The Alchemist" \(page 20 of 300\)/);
  assert.deepEqual(state.books.find(b => b.title === 'The Alchemist'),{title:'The Alchemist',page:20,total:300});
  applyAiActionTags('[ADD_BOOK: Project Hail Mary | 88]');
  assert.deepEqual(state.books.find(b => b.title === 'Project Hail Mary'),{title:'Project Hail Mary',page:88,total:0});
});

test('the task and material tags still work and none of them leave a raw tag in the reply',() => {
  const reply=applyAiActionTags('Saved. [ADD_TASK: Buy milk] [ADD_MATERIAL: M3 bolts]');
  assert.ok(!reply.includes('[ADD_'));
  assert.deepEqual(state.tasks,['Buy milk']);
  assert.deepEqual(state.materials,['M3 bolts']);
});

test('messy but readable tags still file the right title, stage and page',() => {
  const reply=applyAiActionTags('Logged. [add_watchlist: "Coraline" | already watched] [BOOK_PAGE: the book called The Alchemist | page 20 of 300]');
  assert.ok(!/\[(?:ADD_|MOVE_|BOOK_)/i.test(reply),reply);
  assert.deepEqual(state.watchlist.find(w => w.title === 'Coraline'),{title:'Coraline',stage:'Have Watched'});
  assert.deepEqual(state.books.find(b => b.title === 'The Alchemist'),{title:'The Alchemist',page:20,total:300});
  for (const [said,want] of [['going to watch','Going to Watch'],['want to watch','To Watch'],['finished watching','Have Watched'],['already have watched','Have Watched'],['watching','Going to Watch']]) {
    applyAiActionTags(`[MOVE_WATCHLIST: Coraline | ${said}]`);
    assert.equal(state.watchlist.find(w => w.title === 'Coraline').stage,want,said);
  }
});

test('a move with an unknown stage leaves the show where it is, instead of guessing',() => {
  state.watchlist.find(w => w.title === 'Dune').stage='Going to Watch';
  const reply=applyAiActionTags('[MOVE_WATCHLIST: Dune | somewhere odd]');
  assert.match(reply,/already on your watchlist \(Going to Watch\)/);
  assert.equal(state.watchlist.find(w => w.title === 'Dune').stage,'Going to Watch');
});

test('tags are split from her words, and a half-written tag never shows while streaming',() => {
  const {clean,added}=takeAiActionTags('All done. [ADD_TASK: Water plants]');
  assert.equal(clean,'All done.');
  assert.deepEqual(added,['Added "Water plants" to your tasks.']);
  assert.equal(stripAiTags('I will save it. [BOOK_PAGE: The Alch'),'I will save it.');
  assert.equal(stripAiTags('Done [MOVE_WATCHLIST: Dune | To Watch]'),'Done');
  assert.equal(stripAiTags('1 + 1 = 2'),'1 + 1 = 2');
});
