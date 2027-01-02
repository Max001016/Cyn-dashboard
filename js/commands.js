/* Deterministic local commands run before either online or offline answers. */
function normalizeText(text) {
  return text.trim().replace(/[\u2018\u2019]/g,"'").replace(/\bwhats\b/gi,"what's").replace(/[.!?]+$/,'');
}
/* The ways people name a list. Watched, going-to-watch and plain watchlist are one list with three stages. */
const WATCHED_LIST="(?:(?:i(?:'ve| have)? )?already |have |i(?:'ve| have) )?(?:watched|seen)(?: (?:list|section|category|stuff|shows?|movies?))?|(?:stuff|things|shows|movies) (?:that )?(?:(?:i(?:'ve| have)?|was|were|is) )?(?:already )?(?:watched|seen)(?: list)?";
const LIST_NAMES=`${WATCHED_LIST}|going to watch(?: list| section)?|to[\\s-]?watch(?: list| section)?|watch[\\s-]*list|libary(?: list)?|library(?: list)?|books?(?: list)?|tasks?|task list|to[\\s-]?do(?: list)?|(?:shopping|grocery|groceries)(?: list)?|materials?|engineering(?: list)?|training log|workout log|martial arts(?: log)?|list|notes`;
const LIST_SUFFIX=new RegExp(`\\s+(?:to|in|into|on|under|for|from|as)\\s+(?:my\\s+|the\\s+)?(${LIST_NAMES})$`,'i');
/* "Dune, add it to my watchlist": the words after the name are the request, not part of the name. */
const TRAILING_ADD=new RegExp(`^(.+?)[\\s,.;:!-]+(?:(?:and|then|please|can you|could you)\\s+)*(?:add|put|save|stick|throw|log|move)(?:\\s+(?:it|that|this|them))?\\s+(?:to|in|into|on|under)\\s+(?:my\\s+|the\\s+)?(${LIST_NAMES})$`,'i');
function listNamed(name) {
  const clean=name.toLowerCase();
  if (new RegExp(`^(?:${WATCHED_LIST})$`).test(clean)) return {target:'watchlist',stage:'Have Watched'};
  if (/^going to watch/.test(clean)) return {target:'watchlist',stage:'Going to Watch'};
  if (/^to[\s-]?watch/.test(clean)) return {target:'watchlist',stage:'To Watch'};
  return {target:explicitTarget(clean)};
}
function bareTitle(text) { return text.trim().replace(/^["'\u201c]+(?=.*["'\u201d]$)|["'\u201d]+$/g,'').replace(/[\s,;:-]+$/,'').trim(); }
/* Splits "NAME, add it to my LIST" into the name and the list, or null when that is not what was said. */
function trailingAdd(text) {
  const m=text.match(TRAILING_ADD);
  if (!m) return null;
  const item=bareTitle(m[1].replace(/^(?:i (?:want|wanna|need|have|would like) to (?:watch|see|read|buy|get|do)|i wanna (?:watch|see)|i(?:'ve| have)? (?:(?:already|just|finished) )*(?:watched|watching|seen)|add|put|save)\s+/i,''));
  if (!item || /(?:^|\s)(?:i|you|we|to|should|not|don't|never)$/i.test(item)) return null;
  if (/^i (?:love|like|think|heard|just|really|saw|have|had|was|should|can|could|don't|will|would|want|need|already)\b/i.test(item)) return null;
  return {item,...listNamed(m[2])};
}
/* Earlier versions saved the request as part of the title. Repairs those entries; leaves every other one alone. */
function repairWatchlist(entries) {
  const titles=new Set(entries.filter(e => !trailingAdd(e.title)).map(e => e.title.toLowerCase())), fixed=[];
  for (const entry of entries) {
    const said=trailingAdd(entry.title);
    if (!said || said.target !== 'watchlist') { fixed.push(entry); continue; }
    if (titles.has(said.item.toLowerCase())) continue;
    titles.add(said.item.toLowerCase());
    fixed.push({...entry,title:said.item,stage:said.stage && entry.stage === 'To Watch' ? said.stage : entry.stage});
  }
  return fixed;
}
function explicitTarget(text) {
  if (/\b(?:books?|reading|pages?)\b/i.test(text)) return 'books';
  if (/\b(?:tasks?|to[\s-]?do|shopping|grocer(?:y|ies)|planning|schedule|errands?)\b/i.test(text)) return 'planning';
  if (/\b(?:materials?|engineering|parts?|supplies)\b/i.test(text)) return 'engineering';
  if (/\b(?:watch[\s-]*list|(?:already|have) watched|watched (?:list|section)|movies?|anime|library|libary)\b/i.test(text)) return 'watchlist';
  if (/\b(?:martial arts|training|workout|drills?|capoeira)\b/i.test(text)) return 'martialArts';
  return null;
}
function applyListMutation(targetMode,itemText,stage) {
  const cleaned=bareTitle(normalizeText(itemText));
  if (!cleaned) return null;
  if (targetMode === 'library' || targetMode === 'watchlist') {
    const known=state.watchlist.find(w => w.title.toLowerCase() === cleaned.toLowerCase());
    if (known && (!stage || known.stage === stage)) return `"${known.title}" is already on your watchlist (${known.stage}).`;
    addWatchlistEntry(cleaned,stage || 'To Watch');
    return known ? `Moved "${known.title}" to ${stage}.` : `Added "${cleaned}" to your Library watchlist (${stage || 'To Watch'}).`;
  }
  if (targetMode === 'books') {
    addOrUpdateBook(cleaned);
    return `Added "${cleaned}" to your books.`;
  }
  if (targetMode === 'martialArts') {
    state.maLogs.unshift({date:new Date().toLocaleDateString(),drill:cleaned,sets:1,reps:1,notes:'Added via chat'});
    saveState(); renderTrainingLogs();
    return `Logged "${cleaned}" in your training log.`;
  }
  const key=targetMode === 'engineering' ? 'materials' : 'tasks';
  if (!state[key].some(x => x.toLowerCase() === cleaned.toLowerCase())) state[key].unshift(cleaned);
  saveState(); renderList(key,key === 'tasks' ? 'task-list' : 'mat-list');
  return `Added "${cleaned}" to your ${key}.`;
}
function listReply(target,text) {
  if (target === 'books') {
    const match=state.books.find(b => text.toLowerCase().includes(b.title.toLowerCase()));
    const books=match ? [match] : state.books;
    return books.length ? books.map(b => `${b.title}: page ${b.page}${b.total ? ' of '+b.total : ''}`).join('\n') : 'Your book tracker is empty.';
  }
  if (target === 'watchlist' && /\b(?:already|have) watched\b|\bwatched (?:list|section)\b/i.test(text)) {
    const seen=state.watchlist.filter(w => w.stage === 'Have Watched');
    return seen.length ? 'Watchlist, Have Watched: '+seen.map(w => w.title).join(', ') : 'You have nothing under Have Watched yet.';
  }
  if (target === 'watchlist') return state.watchlist.length ? 'Watchlist: '+state.watchlist.map(w => `${w.title} [${w.stage}]`).join(', ') : 'Your watchlist is empty.';
  if (target === 'martialArts') return state.maLogs.length ? state.maLogs.map(e => `${e.date}: ${e.drill} (${e.sets}×${e.reps})${e.notes ? ' — '+e.notes : ''}`).join('\n') : 'Your training log is empty.';
  const key=target === 'engineering' ? 'materials' : 'tasks';
  return state[key].length ? `${key}: ${state[key].join(', ')}` : `Your ${key} list is empty.`;
}
/* Carries out what js/filing.js understood, and says back exactly what was saved. */
function fileIt({act,kind,title,page,total,stage,all}) {
  if (act === 'which') return state.books.length ? `Which book is on page ${page}? You have ${state.books.map(b => b.title).join(', ')}.` : `Page ${page} of which book? Say "I am on page ${page} of" and its name.`;
  const key=kind === 'book' ? 'books' : 'watchlist',where=kind === 'book' ? 'your books' : 'your watchlist';
  if (act === 'remove') {
    const hits=CynFiling.matches(title,state[key],all);
    if (!hits.length) return `I could not find "${title}" in ${where}.`;
    if (hits.length > 1 && !all) return `I found ${hits.length}: ${hits.map(hit => `"${hit.title}"`).join(', ')}. Say the whole name, or "remove all ${title}".`;
    state[key]=state[key].filter(entry => !hits.includes(entry));saveState();initUI();
    return `Removed ${hits.map(hit => `"${hit.title}"`).join(', ')} from ${where}.`;
  }
  if (kind === 'show') return applyListMutation('watchlist',title,stage);
  const known=state.books.find(b => b.title === title);
  addOrUpdateBook(title,page,total);
  const at=page === undefined ? '' : ` ${known ? 'to' : 'at'} page ${page}${total ? ` of ${total}` : ''}`;
  return !known ? `Added "${title}" to your books${at}.` : at ? `Updated "${title}"${at}.` : `"${title}" is already in your books, on page ${known.page}.`;
}
function handleListAndModePhrases(rawText) {
  const text=normalizeText(rawText).replace(/^(?:(?:please|can you|could you|hey|jarvis|cyn)[,\s]+|(?:no|ok|okay|also|actually),\s*|i (?:said|meant)(?: to)?[,\s]+(?=add|put|save|move|mark))+/i,'');
  let m;
  const mode=CynFiling.modeRequest(rawText);
  if (mode) { setMode(mode);return `${document.getElementById('mode-title').textContent.trim().toLowerCase().replace(/^./,c => c.toUpperCase())} is open.`; }
  const filed=CynFiling.parse(rawText,{books:state.books,shows:state.watchlist,library:state.mode === 'library'});
  if (filed) return fileIt(filed);
  const said=trailingAdd(text);
  if (said) return applyListMutation(said.target || (state.mode === 'library' ? 'watchlist' : state.mode),said.item,said.stage);
  if ((m=text.match(/^(?:mark|set|count)\s+(.+?)\s+(?:as|to)\s+(?:already\s+)?(?:watched|seen)$/i))) return applyListMutation('watchlist',m[1],'Have Watched');
  // "I already watched Dune" moves Dune only when it is on the list; otherwise it is just conversation.
  if ((m=text.match(/^i(?:'ve| have)? (?:already|finished|just)\s*(?:finished\s+)?(?:watched|watching|seen|saw)\s+(.+)$/i)) && state.watchlist.some(w => w.title.toLowerCase() === bareTitle(m[1]).toLowerCase())) return applyListMutation('watchlist',m[1],'Have Watched');
  if ((m=text.match(new RegExp(`^(?:add|put|save)\\s+(?:to|in|on)\\s+(?:my\\s+|the\\s+)?(${LIST_NAMES})\\s*[:,]?\\s+(.+)$`,'i')))) {
    const named=listNamed(m[1]);
    if (named.target) return applyListMutation(named.target,m[2],named.stage);
  }
  if ((m=text.match(/^(?:(?:i(?: am|'m|m) (?:on|at)|reached|log|finished)\s+(?:page\s+)?|page\s+)(\d+)\s+(?:of|in|for)\s+(.+)$/i))) {
    addOrUpdateBook(m[2],Number(m[1]));
    return `Updated "${m[2]}" to page ${m[1]}.`;
  }
  if (/^(?:what page|where am i|how far)\b/i.test(text)) return listReply('books',text);
  if ((m=text.match(/^(?:i (?:want|wanna|need) to (?:watch|see)|remind me to watch|keep track of)\s+(.+)$/i))) return applyListMutation('watchlist',m[1]);
  if ((m=text.match(/^(?:i (?:have to|need to|gotta|must)|don't forget to)\s+(.+)$/i))) return applyListMutation('planning',m[1]);
  if ((m=text.match(/^(add|put|save|log|jot(?: down)?|toss|stick|throw|drop|queue|bookmark|record|track|note|write down|append|place|file|store|move|remove|delete)\s+(.+)$/i))) {
    const tail=m[2].match(LIST_SUFFIX);
    const item=bareTitle(tail ? m[2].slice(0,tail.index) : m[2]), named=tail ? listNamed(tail[1]) : {target:explicitTarget(text)}, target=named.target;
    if (/^move$/i.test(m[1]) && target !== 'watchlist') return null;
    const resolved=target || (state.mode === 'library' ? 'watchlist' : state.mode);
    if (/^(remove|delete)$/i.test(m[1])) {
      const key={books:'books',watchlist:'watchlist',library:'watchlist',engineering:'materials',martialArts:'maLogs'}[resolved] || 'tasks';
      const hits=state[key].map((v,i) => ({i,title:typeof v === 'string' ? v : v.title || v.drill})).filter(v => v.title.toLowerCase() === item.toLowerCase());
      if (hits.length !== 1) return hits.length ? 'More than one matching entry; delete the specific entry with its button.' : `"${item}" was not found in ${key}.`;
      state[key].splice(hits[0].i,1); saveState(); initUI();
      return `Removed "${item}" from ${key}.`;
    }
    return applyListMutation(resolved,item,named.stage);
  }
  const target=explicitTarget(text);
  if (target && /^(?:check|show|list|read|view|what(?:'s| is| are)? (?:on|in)|did i save|is there anything on)\b/i.test(text)) return listReply(target,text);
  return null;
}
/* Spoken numbers to digits, so "twenty-five" and "a minute and a half" read like typed ones. */
const NUMBER_WORDS={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
function spokenNumbers(text) {
  const words=Object.keys(NUMBER_WORDS).join('|');
  return text.toLowerCase().replace(/[\u2010-\u2015-]/g,' ').replace(/(\d)([a-z])/g,'$1 $2').replace(/([a-z])(\d)/g,'$1 $2')
    .replace(new RegExp(`\\b(${words})\\b`,'g'),word => NUMBER_WORDS[word])
    .replace(/\b([2-9]0) ([1-9])\b(?!\.)/g,(_,tens,ones) => Number(tens)+Number(ones))
    .replace(/\b(?:(\d)|an?) hundred(?: (?:and )?(\d{1,2})\b)?/g,(_,hundreds,rest) => Number(hundreds || 1)*100+Number(rest || 0));
}
/* Every duration in the text, in seconds. Neighbouring units add up ("a minute and 30 seconds"
   is 90); a unit that repeats starts a new duration ("..., about 90 seconds in total"). */
function durations(text) {
  const clean=spokenNumbers(text)
    .replace(/\b(\d{1,2}):([0-5]\d)(?::([0-5]\d))?\b/g,(_,a,b,c) => c ? `${a} hours ${b} minutes ${c} seconds` : `${a} minutes ${b} seconds`)
    .replace(/\b(\d+) and a half (hours?|minutes?|mins?|seconds?)\b/g,'$1.5 $2')
    .replace(/\b(?:an? )?half (?:an? )?(hour|minute)\b/g,'0.5 $1')
    .replace(/\b(?:(\d+)|an?) (hour|minute)s? and a half\b/g,(_,n,unit) => `${n || 1}.5 ${unit}`)
    .replace(/(^|[^\d.\s]\s*|\s)an? (hour|minute)\b/g,'$1 1 $2')
    .replace(/(^|[a-z,] *)(minute)( (?:and )?\d+ sec|\s+(?:timer|countdown))/g,(all,before,unit,after) => /\d\s*$/.test(before) ? all : `${before} 1 ${unit}${after}`)
    .replace(/\b(\d+ (?:minutes?|mins?|m)) (?:and )?(\d{1,2})(?= (?:timer|countdown|rest)\b|\s*$)/g,'$1 $2 seconds');
  const found=[];
  for (const m of clean.matchAll(/(\d+(?:\.\d+)?|\.\d+)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g)) {
    const unit=/^h/.test(m[2]) ? 3600 : /^m/.test(m[2]) ? 60 : 1, last=found[found.length-1];
    const gap=last ? clean.slice(last.end,m.index) : '', end=m.index+m[0].length;
    const joined=last && !last.units.includes(unit) && (/^[\s,]*(?:(?:timer )?(?:and|plus)\s+)?$/.test(gap));
    if (joined) { last.seconds+=Number(m[1])*unit; last.units.push(unit); last.end=end; }
    else found.push({seconds:Number(m[1])*unit,units:[unit],gap:last ? gap : clean.slice(0,m.index),end});
  }
  return found;
}
function timerSeconds(text) {
  const clean=normalizeText(text).toLowerCase();
  if (!/\b(?:timer|rest|countdown)\b/.test(clean)) return null;
  // "not 30 seconds, 90 seconds": skip what was refused, and let a correction replace the first.
  const wanted=durations(clean).filter(d => !/\bnot (?:for )?(?:an? )?\s*$/.test(d.gap));
  if (!wanted.length) return null;
  const corrected=wanted.slice(1).reverse().find(d => /\b(?:i (?:mean|meant|said|want|wanted|need)|instead|actually|sorry|make it|make that)\b|\bno,/.test(d.gap));
  const {seconds}=corrected || wanted[0];
  return seconds > 0 && seconds <= 86400 ? Math.max(1,Math.round(seconds)) : null;
}
function spellDuration(seconds) {
  return [[Math.floor(seconds/3600),'hour'],[Math.floor(seconds/60)%60,'minute'],[seconds%60,'second']]
    .filter(([n]) => n).map(([n,unit]) => `${n} ${unit}${n === 1 ? '' : 's'}`).join(' ');
}
/* "I need to set a 5 minute timer" and "put on a 5 minute timer" start one; they are not list items. */
function asksToStartTimer(text) {
  return timerSeconds(text) !== null && /\b(?:timer|countdown)\b/i.test(text) && !explicitTarget(text)
    && /^(?:(?:please|can you|could you|hey|cyn|no|ok|okay)[,\s]+)*(?:i (?:have to|need to|gotta|must) (?:set|start|run|do|make|have|get)\b|(?:put|throw|stick)\b)/i.test(normalizeText(text));
}
/* 'stop', 'left' or null, for a timer that is already running. */
function timerRequest(text) {
  const clean=normalizeText(text).toLowerCase().replace(/^(?:(?:please|can you|could you|hey|cyn|ok|okay|no)[,\s]+)+/,'').replace(/[,\s]+(?:please|cyn|now|right now)$/,'');
  if (/^(?:stop|cancel|end|clear|reset|delete|remove|turn off|kill) (?:the |my |that |this )?(?:rest )?(?:timer|countdown)$/.test(clean)) return 'stop';
  if (/^(?:how (?:much time|long|many (?:minutes|seconds))(?: is| are|'s)? (?:left|remaining)|how (?:much time|long|many (?:minutes|seconds)) (?:do i have )?left|(?:how much )?time left|(?:check|show)(?: me)? (?:the |my )?timer)(?: (?:on|for|in) (?:the |my )?(?:timer|countdown))?$/.test(clean)) return 'left';
  return null;
}
function stopTimerReply() {
  // Typing these words already quiets the alarm, so one that just rang still counts.
  if (!restDeadline && !alarm && Date.now()-alarmEndedAt > 15000) return 'There is no timer running.';
  stopRestTimer();
  return 'I stopped the timer.';
}
function timeLeftReply() {
  const left=Math.ceil((restDeadline-Date.now())/1000);
  return restDeadline && left > 0 ? `Your timer has ${spellDuration(left)} left.` : 'There is no timer running.';
}
/* Recursive descent, never eval: entire expression with normal precedence or no answer. */
function calculate(raw) {
  const expr=normalizeText(raw).toLowerCase().replace(/^(?:what is|what's|calculate|solve)\s+/,'').replace(/[x×]/g,'*').replace(/÷/g,'/');
  if (!/^[\d\s.+*/()\-]+$/.test(expr) || !/[+*/\-]/.test(expr)) return null;
  const tokens=expr.match(/\d+(?:\.\d+)?|\.\d+|[()+*/\-]/g) || [];
  if (tokens.join('') !== expr.replace(/\s/g,'')) return null;
  let i=0,depth=0;
  function atom() {
    if (++depth > 64) throw Error();
    let value;
    const t=tokens[i++];
    if (t === '+' || t === '-') value=(t === '-' ? -1 : 1)*atom();
    else if (t === '(') { value=sum(); if (tokens[i++] !== ')') throw Error(); }
    else { if (!t || !/^(?:\d|\.)/.test(t)) throw Error(); value=Number(t); }
    depth--; return value;
  }
  function product() { let v=atom(); while (['*','/'].includes(tokens[i])) { const op=tokens[i++],n=atom(); v=op === '*' ? v*n : v/n; } return v; }
  function sum() { let v=product(); while (['+','-'].includes(tokens[i])) { const op=tokens[i++],n=product(); v=op === '+' ? v+n : v-n; } return v; }
  try { const value=sum(); return i === tokens.length ? Number.isFinite(value) ? String(Number(value.toPrecision(15))) : 'undefined (division by zero or overflow)' : null; } catch (_) { return null; }
}
function handleLocalCommand(text) {
  const memory=handleMemoryCommand(text);
  if (memory) return memory;
  const timer=timerRequest(text);
  if (timer) return timer === 'stop' ? stopTimerReply() : timeLeftReply();
  const list=asksToStartTimer(text) ? null : handleListAndModePhrases(text);
  if (list) return list;
  const seconds=timerSeconds(text);
  if (seconds !== null) {
    startRestTimer(seconds);
    if (state.autoMode) setMode('martialArts');
    return `Starting a timer for ${spellDuration(seconds)}.`;
  }
  const value=calculate(text);
  if (value !== null) return `${normalizeText(text)} equals ${value}.`;
  return null;
}
/* 'time', 'date', 'both' or null. Words may come before the question, but only filler after it:
   "what time is my belt test" and "what time is it in Tokyo" are not for the phone clock. */
function clockKind(text) {
  const kinds=text.split(/[.?!;\n]+/).map(sentence => {
    const question=normalizeText(sentence).toLowerCase().replace(/,/g,' ').replace(/\s+/g,' ').trim()
      .replace(/^(?:(?:hey|hi|hello|no|ok|okay|yo|cyn|please|so|um|uh|and)\s+)+/,'')
      .replace(/^(?:(?:can|could|would|will) you (?:please )?(?:tell me|check)|do you know|(?:please )?tell me|check)\s+/,'')
      .replace(/(?:\s+(?:right now|now|currently|please|cyn|for me|here|at the moment|exactly|again|on my phone|then))+$/,'');
    const what="(?:what(?:'s| is) )";
    if (new RegExp(`^${what}?(?:the |today's )?(?:current )?(?:date and (?:the )?time|time and (?:the )?date)$`).test(question)) return 'both';
    if (/\b(?:what time (?:is it|it is)|what the (?:current )?time is)(?: today)?$/.test(question)
      || new RegExp(`\\b${what}the (?:current |exact )?time$`).test(question)
      || /^(?:(?:the )?(?:current |exact )?time|(?:do you )?have the time|what time (?:do )?you (?:have|got)|(?:i (?:want|need|would like|'d like) to |can i )know the time|time check)$/.test(question)) return 'time';
    if (/^(?:(?:what(?:'s| is) )?(?:the |today's )?(?:current )?date|what (?:day|date) (?:is it|it is|is)|what(?:'s| is) the day|what the date is)(?: today)?$|^what(?:'s| is) today$/.test(question)) return 'date';
    return null;
  }).filter(Boolean);
  return kinds.includes('both') || (kinds.includes('time') && kinds.includes('date')) ? 'both' : kinds[0] || null;
}
function clockReply(text) {
  const kind=clockKind(text), cue=getRandomCue(state.mode), now=new Date();
  const time=`It is ${now.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}.`;
  const date=`Today is ${now.toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'})}.`;
  if (kind) return `${cue} ${kind === 'time' ? time : kind === 'date' ? date : `${time} ${date}`}`;
  return null;
}
function generateSmartReply(text) {
  const lower=normalizeText(text).toLowerCase(), cue=getRandomCue(state.mode), clock=clockReply(text);
  if (clock) return clock;
  const recalled=recallFromMemory(text);
  if (recalled) return recalled;
  const chat=CynPersona.smallTalk(text);
  if (chat) return chat;
  const matches=findMatchingCapabilities(text);
  if (matches.length) return `${cue} Closest offline matches:\n`+matches.map(m => `${m.text} — ${m.nextAction}`).join('\n')+'\nNot that? Say "look it up" and I will search Wikipedia.';
  return `${cue} I don't know that one offline. Say "look it up" and I will search Wikipedia. Or say "remember that..." to save a fact, or ask about your lists, time, date, math or a timer.`;
}
if (typeof module !== 'undefined' && module.exports) module.exports={spokenWords:spokenNumbers,timerRequest,trailingAdd,listNamed,repairWatchlist,clockKind,asksToStartTimer,spellDuration,normalizeText,explicitTarget,timerSeconds,calculate};
    /* Everything Cyn can look things up in, each with the words used to introduce it */
    function memoryEntries() {
      return [
        ...state.facts.map(f => ({ text: f.text, say: `You told me: ${f.text}` })),
        ...state.tasks.map(t => ({ text: t, say: `On your Planning tasks: ${t}` })),
        ...state.materials.map(t => ({ text: t, say: `In your Engineering materials: ${t}` })),
        ...state.watchlist.map(w => ({ text: w.title, say: `On your Library watchlist: ${w.title} (${w.stage})` })),
        ...state.books.map(b => ({ text: b.title, say: `In your Book Tracker: ${b.title}, page ${b.page}${b.total ? ' of ' + b.total : ''}` })),
        ...state.maLogs.map(e => ({
          text: `${e.drill} ${e.notes || ''}`,
          say: `Training log, ${e.date}: ${e.drill} (${e.sets}×${e.reps})${e.notes ? ', ' + e.notes : ''}`
        }))
      ];
    }

    function recallFromMemory(question, minCoverage) {
      // "I'm on 50 in Dune" or "I need to call mom" is news to act on, not a question
      if (/^(?:i|i['’]?m|reached|finished|remind|keep track)\b/i.test(question.trim())) return null;
      const hits = CynBrain.bestMatches(question, memoryEntries(), minCoverage).slice(0, 3);
      return hits.length ? `${getRandomCue(state.mode)} ${hits.map(h => h.say).join('. ')}.` : null;
    }

    function handleMemoryCommand(text) {
      const cmd = CynBrain.parseMemoryCommand(text);
      if (!cmd) return null;
      const cue = getRandomCue(state.mode);

      if (cmd.type === 'task') return applyListMutation('planning', cmd.text);
      if (cmd.type === 'recall') return recallFromMemory(cmd.text) || `${cue} I don't have anything saved about that.`;
      if (cmd.type === 'list') {
        if (!state.facts.length) return `${cue} Nothing yet. Say "remember that..." and I will keep it on this device.`;
        return `${cue} You told me: ${state.facts.map(f => f.text).join('. ')}.`;
      }
      if (cmd.type === 'remember') {
        if (!state.facts.some(f => f.text.toLowerCase() === cmd.text.toLowerCase())) {
          state.facts.unshift({ text: cmd.text, at: new Date().toISOString() });
          saveState();
        }
        return `${cue} I will remember: ${cmd.text}.`;
      }

      const hits = CynBrain.bestMatches(cmd.text, state.facts, 1);
      if (!hits.length) return `${cue} I don't have that saved, so there is nothing to forget.`;
      if (hits.length > 1) return `${cue} That matches ${hits.length} things: ${hits.map(f => f.text).join('. ')}. Which one?`;
      state.facts = state.facts.filter(f => f !== hits[0]);
      saveState();
      return `${cue} Forgotten: ${hits[0].text}.`;
    }
