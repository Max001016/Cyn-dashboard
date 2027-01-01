/* Deterministic local commands run before either online or offline answers. */
function normalizeText(text) {
  return text.trim().replace(/[\u2018\u2019]/g,"'").replace(/\bwhats\b/gi,"what's").replace(/[.!?]+$/,'');
}
function explicitTarget(text) {
  if (/\b(?:books?|reading|pages?)\b/i.test(text)) return 'books';
  if (/\b(?:tasks?|to[\s-]?do|shopping|grocer(?:y|ies)|planning|schedule|errands?)\b/i.test(text)) return 'planning';
  if (/\b(?:materials?|engineering|parts?|supplies)\b/i.test(text)) return 'engineering';
  if (/\b(?:watch\s*list|movies?|anime|library|libary)\b/i.test(text)) return 'watchlist';
  if (/\b(?:martial arts|training|workout|drills?|capoeira)\b/i.test(text)) return 'martialArts';
  return null;
}
function applyListMutation(targetMode,itemText) {
  const cleaned=normalizeText(itemText);
  if (!cleaned) return null;
  if (targetMode === 'library' || targetMode === 'watchlist') {
    addWatchlistEntry(cleaned,'To Watch');
    return `Added "${cleaned}" to your Library watchlist (To Watch).`;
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
  if (target === 'watchlist') return state.watchlist.length ? 'Watchlist: '+state.watchlist.map(w => `${w.title} [${w.stage}]`).join(', ') : 'Your watchlist is empty.';
  if (target === 'martialArts') return state.maLogs.length ? state.maLogs.map(e => `${e.date}: ${e.drill} (${e.sets}×${e.reps})${e.notes ? ' — '+e.notes : ''}`).join('\n') : 'Your training log is empty.';
  const key=target === 'engineering' ? 'materials' : 'tasks';
  return state[key].length ? `${key}: ${state[key].join(', ')}` : `Your ${key} list is empty.`;
}
function handleListAndModePhrases(rawText) {
  const text=normalizeText(rawText).replace(/^(?:(?:please|can you|could you|hey|jarvis|cyn)[,\s]+)+/i,'');
  let m;
  if ((m=text.match(/^(?:(?:i(?: am|'m|m) (?:on|at)|reached|log|finished)\s+(?:page\s+)?|page\s+)(\d+)\s+(?:of|in|for)\s+(.+)$/i))) {
    addOrUpdateBook(m[2],Number(m[1]));
    return `Updated "${m[2]}" to page ${m[1]}.`;
  }
  if (/^(?:what page|where am i|how far)\b/i.test(text)) return listReply('books',text);
  if ((m=text.match(/^(?:i (?:want|wanna|need) to (?:watch|see)|remind me to watch|keep track of)\s+(.+)$/i))) return applyListMutation('watchlist',m[1]);
  if ((m=text.match(/^(?:i (?:have to|need to|gotta|must)|don't forget to)\s+(.+)$/i))) return applyListMutation('planning',m[1]);
  const suffix=/\s+(?:to|in|on|for|from)\s+(?:my\s+)?(watch\s*list|libary(?: list)?|library(?: list)?|books?|tasks?|task list|to[\s-]?do(?: list)?|(?:shopping|grocery|groceries)(?: list)?|materials?|engineering(?: list)?|training log|workout log|martial arts(?: log)?|list|notes)$/i;
  if ((m=text.match(/^(add|put|save|log|jot(?: down)?|toss|stick|throw|drop|queue|bookmark|record|track|note|write down|append|place|file|store|remove|delete)\s+(.+)$/i))) {
    const tail=m[2].match(suffix);
    const item=tail ? m[2].slice(0,tail.index) : m[2];
    const target=tail ? explicitTarget(tail[1]) : explicitTarget(text);
    const resolved=target || (state.mode === 'library' ? 'watchlist' : state.mode);
    if (/^(remove|delete)$/i.test(m[1])) {
      const key={books:'books',watchlist:'watchlist',library:'watchlist',engineering:'materials',martialArts:'maLogs'}[resolved] || 'tasks';
      const hits=state[key].map((v,i) => ({i,title:typeof v === 'string' ? v : v.title || v.drill})).filter(v => v.title.toLowerCase() === item.toLowerCase());
      if (hits.length !== 1) return hits.length ? 'More than one matching entry; delete the specific entry with its button.' : `"${item}" was not found in ${key}.`;
      state[key].splice(hits[0].i,1); saveState(); initUI();
      return `Removed "${item}" from ${key}.`;
    }
    return applyListMutation(resolved,item);
  }
  const target=explicitTarget(text);
  if (target && /^(?:check|show|list|read|view|what(?:'s| is| are)? (?:on|in)|did i save|is there anything on)\b/i.test(text)) return listReply(target,text);
  return null;
}
function timerSeconds(text) {
  const clean=normalizeText(text).toLowerCase();
  if (!/\b(?:timer|rest|countdown)\b/.test(clean)) return null;
  const units=[...clean.matchAll(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g)];
  if (!units.length) return null;
  const seconds=units.reduce((sum,m) => sum+Number(m[1])*(/^h/.test(m[2]) ? 3600 : /^m/.test(m[2]) ? 60 : 1),0);
  return seconds > 0 && seconds <= 86400 ? Math.max(1,Math.round(seconds)) : null;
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
  try { const value=sum(); return i === tokens.length ? Number.isFinite(value) ? String(value) : 'undefined (division by zero or overflow)' : null; } catch (_) { return null; }
}
function handleLocalCommand(text) {
  const memory=handleMemoryCommand(text);
  if (memory) return memory;
  const list=handleListAndModePhrases(text);
  if (list) return list;
  const seconds=timerSeconds(text);
  if (seconds !== null) {
    startRestTimer(seconds);
    if (state.autoMode) setMode('martialArts');
    return `Starting a ${seconds} second rest timer.`;
  }
  const value=calculate(text);
  if (value !== null) return `${normalizeText(text)} equals ${value}.`;
  return null;
}
/* 'time', 'date' or null. The whole message must be the question: "what time is my belt test" is not. */
function clockKind(text) {
  const question=normalizeText(text).toLowerCase().replace(/,/g,' ').replace(/\s+/g,' ').trim()
    .replace(/^(?:(?:hey|hi|hello|ok|okay|yo|cyn|please|so)\s+)+/,'')
    .replace(/^(?:(?:can|could|would|will) you (?:please )?(?:tell me|check)|do you know|tell me|check)\s+/,'')
    .replace(/(?:\s+(?:right now|now|currently|please|cyn|for me))+$/,'');
  if (/^(?:what time (?:is it|it is)|what's the time|(?:what is )?the time|what the time is|(?:the )?current time|time)$/.test(question)) return 'time';
  if (/^(?:(?:what(?:'s| is) )?(?:the |today's )?(?:current )?date|what (?:day|date) (?:is it|it is|is)|what(?:'s| is) the day|what the date is)(?: today)?$|^what(?:'s| is) today$/.test(question)) return 'date';
  return null;
}
function clockReply(text) {
  const kind=clockKind(text), cue=getRandomCue(state.mode), now=new Date();
  if (kind === 'time') return `${cue} It is ${now.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}.`;
  if (kind === 'date') return `${cue} Today is ${now.toLocaleDateString([],{weekday:'long',month:'long',day:'numeric',year:'numeric'})}.`;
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
  if (matches.length) return `${cue} Closest offline matches:\n`+matches.map(m => `${m.text} — ${m.nextAction}`).join('\n');
  return `${cue} I don't know that one offline. Say "remember that..." to save a fact, or ask about your lists, time, date, math or a timer.`;
}
if (typeof module !== 'undefined' && module.exports) module.exports={clockKind,normalizeText,explicitTarget,timerSeconds,calculate};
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
