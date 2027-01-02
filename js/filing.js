/* Understands what he says about books and shows: which one, what to do, which list, which stage, which page.
   It only reads the words and decides; js/commands.js carries it out. Speech has no quote marks and
   says things in any order, so parts are taken out one by one and what is left is the title. */
(function(root) {
  const numbers=typeof spokenNumbers === 'function' ? spokenNumbers : text => root.spokenNumbers(text);
  const ONES='one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen',TENS='twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety';
  const NUM=`(?:\\d+|(?:(?:a|${ONES}) hundred(?: (?:and )?)?)?(?:(?:${TENS})(?:[- ](?:${ONES}))?|${ONES})|(?:a|${ONES}) hundred)`;
  const LEAD=/^(?:(?:please|hey|hi|yo|bro|dude|alright|oh|let me|let's|i (?:want|need|would like|wanna|'d like)(?: to)?(?= (?:add|log|put|save|track|move|update|remove|delete|mark|change)\\b)|i'd like to(?= (?:add|log|put|save|track|move|update|remove|delete|mark|change)\\b)|ok(?:ay)?|so|um|uh|well|yes|yeah|no|also|actually|and|then|now|jarvis|cyn|favorite|can you|could you|would you|will you|go ahead and|i (?:want|need|would like|'d like) you to|i'd like you to|i (?:said|meant)(?: to)?)\\b[,.\\s]*)+/i;
  const QUOTE_WORD=/[\\s,]*\\b(?:(?:open|close|end|un|begin|start)[\\s-]*)?quot(?:e|ation)s?(?:\\s+marks?)?\\b[\\s,]*/gi;
  /* Where it should go, at the end: "to my list of books to read", "under the already have watched section". */
  const PLACE_WORD="(?:list|lists|section|category|stage|pile|tab|part|area|column|stuff|shows?|series|movies?|films?|anime|things?|ones?|of|that|which|i|i've|ive|i'm|im|i'll|have|had|haven't|not|yet|already|been|was|were|am|are|done|finished|completed|watched|seen|watch|see|unwatched|watching|to|going|gonna|want|wanna|plan|planning|need|currently|the|my|library|libary|watch-?list|to-watch|books?|novels?|read|reading|tracker|log|page|for|with|and|later|next)";
  const PLACE=new RegExp(`(?:^|[\\s,]+)(?:to|in|into|on|onto|under|inside|with|among|from|off|off of|out of|as)\\s+((?:${PLACE_WORD}[\\s-]*)+)$`,'i');
  const A_PLACE=/\\b(?:list|lists|section|category|stage|pile|tab|column|stuff|library|libary|watch-?list|to[\\s-]?watch|books?|tracker|log|watched|seen|finished|completed|unwatched|going to watch)\\b/i;
  const BOOKISH=/\\b(?:books?|novels?|reading|read|tracker|pages?)\\b/i, SHOWISH=/\\b(?:watch-?list|watch|watched|watching|unwatched|seen|shows?|series|movies?|films?|anime|library|libary)\\b/i;
  const KIND='(?:the |a |an |this |that |my )?(?:(tv show|tv series|show|series|movie|film|anime|cartoon)|(book|novel|manga))(?: (?:called|named|titled))?';
  const ADD='add|put|save|log|jot(?: down)?|toss|stick|throw|drop|queue|bookmark|record|track|note(?: down)?|write down|append|place|file|store|include|start tracking';
  const MOVE='move|change|switch|mark|set|count|update|shift|transfer', REMOVE='remove|delete|erase|get rid of|take|clear|drop|cross';
  const QUESTION=/^(?:what|what's|who|when|where|why|how|which|is|are|do|does|did|was|were|have i|should|show|tell|list|read me|check)\\b/i;
  const PAGE=new RegExp(`[\\s,]*(?:(?:and|but|then|also|because|since|so)\\s+)*(?:(?:please\\s+)?(?:follow|log|note|track|save|record|remember|include|put|say|mark|update)(?: down| it)?(?:\\s+with)?\\s+(?:the fact\\s+)?(?:that\\s+)?)?(?:the fact that\\s+)?(?:(?:i'm|im|i am|i've|ive|i have|i|we're|it's|its|is)\\s+(?:(?:currently|now|already|just|only|up)\\s+)*(?:on|at|to|got (?:up )?to|gotten to|reached|made it to|read(?: up)?(?: to)?|finished|stopped (?:on|at)|left off (?:on|at))?\\s*)?(?:(?:up )?to |on |at |reached |finished |with )?(?:the )?(?:page|pg\\.?|p\\.)\\s*(?:number\\s+)?(${NUM})(?:\\s*(?:of|out of|/)\\s*(?:the\\s+)?(${NUM})(?:\\s+pages)?(?![\\w]))?`,'i');
  const PAGES_IN=new RegExp(`^(?:(?:i'm|im|i am|i've read|i have read|i read)\\s+)?(?:about\\s+)?(${NUM})\\s+pages?\\s+(?:in|into|of|through)\\s+`,'i');
  const SMALL=new Set('a an the and but or nor of in on at to for with from by as vs'.split(' '));

  const number=text => text === undefined ? undefined : Number(numbers(text).replace(/^a /,'1 ').match(/\\d+/)?.[0]);
  const plain=title => title.toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim().replace(/^(?:the|a|an) /,'');
  /* Speech often comes in small letters. Words that already have a capital are left alone. */
  function titleCase(title) {
    const words=title.split(' ');
    return words.map((word,i) => /[A-Z]/.test(word) || (i && i < words.length-1 && SMALL.has(word) && !/[:.!?-]$/.test(words[i-1])) ? word : word.replace(/^([^a-z0-9]*)([a-z])/,(_,before,first) => before+first.toUpperCase())).join(' ');
  }
  function cleanTitle(text) {
    let title=text.trim(),was;
    do {
      was=title;
      title=title.replace(/^[\\s,;:"'\\u201c\\u201d-]+(?=\\S)|[\\s,;:"\\u201c\\u201d-]+$/g,'').replace(/\\s*\\.$/,'')
        .replace(/^(?:that|of|for|in|to|as|with)\\s+(?=the book\\b|the novel\\b|the show\\b|the movie\\b)/i,'')
        .replace(new RegExp(`^(?:${KIND})[\\s,:]+(?=\\S)`,'i'),'')
        // "that I'm reading The Alchemist", "I'm reading, The Alchemist", "reading The Alchemist"
        .replace(/^(?:that\\s+)?(?:(?:i(?:'m| am)|im)\\s+(?:(?:currently|now|still|also|just|slowly)\\s+)*reading\\s*[,:]?\\s*|reading\\s+)(?=\\S)/i,'')
        // "The Alchemist as reading" / "The Alchemist as" left after the page was taken out
        .replace(/[\\s,]+as\\s*(?:reading|read|currently reading|in progress|finished|done|a (?:book|novel))?(?=$|[\\s,])/i,'')
        .replace(/[\\s,]+(?:please|for me|thanks|thank you)$/i,'').replace(/,\\s*(?:the (?:book|movie|show|anime|series)|it|too|also)$/i,'');
    } while (title !== was);
    return title;
  }
  function stageOf(place) {
    if (/\\b(?:haven't|not|unwatched)\\b/i.test(place)) return 'To Watch';
    if (/\\b(?:going to|gonna|plan(?:ning)?|currently|watching)\\b/i.test(place)) return 'Going to Watch';
    if (/\\b(?:watched|seen|finished|completed|done)\\b/i.test(place)) return 'Have Watched';
    if (/\\b(?:to|want to|need to|wanna)[\\s-]+(?:watch|see)\\b/i.test(place)) return 'To Watch';
    return undefined;
  }
  /* Small words around a title that are about him or about now, not part of the name. */
  const AROUND=/^(?:(?:me|just|(?:a )?new book|for|in|on|of|to|with|so far|my (?:spot|place|progress|bookmark|page)(?: (?:in|for|of|on))?)[\\s,]+)+(?=\\S)|[\\s,]+(?:right now|now|currently|today|tonight|last night|yesterday|this morning|so far|at the moment|already|next)$/gi;
  const SAW="i(?:'ve| have|'m| am)?\\s+(?:(?:already|just|finally|also|going to|gonna|want to|wanna|need to|started|finished|done|love|loved|like|liked)\\s+)*(?:watched|watching|watch|seen|saw|see|reading|read|finished)";
  const SAW_IT=new RegExp(`^${SAW}\\s+(.+)$`,'i'), SEEN=/^i(?:'ve| have)?\\s+(?:(?:already|just|finally)\\s+)*(?:watched|seen|saw|finished(?: watching)?|done watching)\\s+(.+?)(?:\\s+already)?$/i, IS_SEEN=/^(.+?)(?:\\s+is|\\s+was|'s)\\s+(?:(?:already|now)\\s+)?(?:watched|seen|finished|done|completed)$/i;
  const around=title => title.replace(AROUND,'').replace(AROUND,'');
  /* The saved entry he means, if any: "the alchemist" and "Alchemist" are the same one. */
  const find=(title,entries) => entries.find(entry => plain(entry.title) === plain(title));

  function parse(raw,{books=[],shows=[],library=false}={}) {
    let text=raw.trim().replace(/[\\u2018\\u2019]/g,"'").replace(/[.!?]+$/,'').replace(LEAD,'').replace(/[\\s,]+(?:please|for me|thanks|thank you)(?: cyn)?$/i,'').trim(), quoted='', extra='';
    if (QUESTION.test(text)) return null;
    text=text.replace(/^update[,:]?\\s+(?=(?:that\\s+)?(?:i'm|im|i am|i've|i)\\b)/i,'');
    // Other ways to say the same, turned into the usual order.
    text=text.replace(new RegExp(`^(?:(?:${MOVE})\\s+)?(?:my|the) page (?:number )?(?:in|for|of|on) (.+?) (?:is|to|is now|as)(?: now)?(?: at)? (?:page )?(${NUM})$`,'i'),'page $2 of $1')
      .replace(/^(.+?)\\s+(?:should (?:be|go)|goes|go|belongs|needs to (?:be|go)|can go)\\s+(?=(?:in|into|under|on|to)\\s)/i,(whole,name) => /^(?:i|we|he|she|they|it|that|this|what)\\b/i.test(name) ? whole : `put ${name} `)
      .replace(/^(?:i(?:'m|'ve| am| have)?|im)\\s+(?:(?:just|currently|now|still|also)\\s+)*(?:(?:started|been|began|start)\\s+)?(?:to\\s+)?(?:reading|read)\\s+(?=.*\\b(?:page|pg)\\b)(?!up\\b|to\\b|page\\b|about\\b|\\d)/i,'');
    text=text.replace(/\\s+as (?:a|an|my) (book|novel|show|series|movie|film|anime)(?=$|[\\s,])/i,(whole,kind,at) => { extra=kind;return ''; });
    if (extra) text=text.replace(/^(\\w+)\\s+/,`$1 the ${extra} `);
    text=text.replace(/^(?:log|note|record|save|remember)(?: down)? (?:the fact )?that (?=i(?:'ve| have)? (?:\\w+ )?(?:watched|seen|finished)\\b)/i,'');
    const seen=text.match(SEEN) || text.match(IS_SEEN);
    if (seen && find(cleanTitle(seen[1]),shows)) return {act:'save',kind:'show',title:find(cleanTitle(seen[1]),shows).title,stage:'Have Watched'};
    // "I've seen Coraline, add it to my watched list"
    const told=text.match(/^(.+?)[\\s,.;]+(?:(?:and|so|then|please|can you|could you)\\s+)*(add|put|move|save|stick|log|mark)\\s+(?:it|that|this|them)\\s+(.+)$/i);
    if (told) { const name=around(told[1].match(SAW_IT)?.[1] || told[1]);if (!/^(?:i|i'm|i've|we|you|he|she|they|it|there)\\b/i.test(name)) text=`${told[2]} ${name} ${told[3]}`; }
    text=text.replace(/^((?:add|put|save|log|move)\\s.+?)[,:]\\s*(?=(?:already |have |going |to )*(?:watched|watch|seen)$)/i,'$1 to ');
    text=text.replace(/(?<=\\b(?:watched|watch|seen|list|section)),?\\s+(?:and )?not\\s+(?:(?:in|under|on)\\s+)?(?:(?:the|my)\\s+)?(?:to|going to|have|already)[\\s-](?:watch|watched)(?: list| section)?$/i,'')
      .replace(/^((?:mark|set|count)\\s.+?)\\s+(?<!\\bas\\s|\\bto\\s|\\bhave\\s|\\balready\\s)((?:already |have )?(?:watched|seen))$/i,'$1 as $2');
    // Said or typed quote marks settle the title.
    const spokenQuotes=text.match(QUOTE_WORD) || [];
    if (spokenQuotes.length > 1) text=text.replace(QUOTE_WORD,' " ').trim(); else if (spokenQuotes.length && !/^quot/i.test(text)) text=text.replace(/,?\\s*\\b(?:unquote|end quote|quotation marks?)\\b,?/i,' ').trim();
    text=text.replace(/["\\u201c]\\s*([^"\\u201c\\u201d]+?)[\\s,.]*["\\u201d]/,(_,inside) => { quoted=inside.trim();return ' \\u0001 '; }).replace(/\\s+/g,' ').trim();

    let page,total,m;
    if ((m=text.match(PAGES_IN))) { page=number(m[1]);text=text.slice(m[0].length); }
    else if ((m=text.match(PAGE))) {
      page=number(m[1]);total=number(m[2]);
      const before=text.slice(0,m.index),after=text.slice(m.index+m[0].length);
      text=`${before} ${after.replace(/^\\s*(?:of|in|for|on)\\b/i,'')}`.replace(/\\s+/g,' ').trim();
    }
    // "and there are 300 pages", "it has 300 pages", "300 pages total"
    if ((m=text.match(new RegExp(`(?:^|\\s)(?:and\\s+)?(?:there are|it has|has|contains|total(?: of)?|about)\\s+(${NUM})\\s+pages?(?:\\s+total)?\\b`,'i')))
      || (m=text.match(new RegExp(`(?:^|\\s)(${NUM})\\s+pages?\\s+(?:total|in all|altogether)\\b`,'i')))) {
      if (total === undefined) total=number(m[1]);
      text=(text.slice(0,m.index)+' '+text.slice(m.index+m[0].length)).replace(/\\s+/g,' ').trim();
    }
    const verb=text.match(new RegExp(`^(?:(${REMOVE})|(${MOVE})|(${ADD}))\\b(?:\\s+(?:out|down|up)|(?<=mark|check)\\s+off)?[\\s,:]*`,'i'));
    let act=verb ? verb[1] && !(/^drop$/i.test(verb[1]) && !/\\b(?:from|off)\\b/i.test(text)) ? 'remove' : verb[2] ? 'move' : 'add' : '';
    if (verb) text=text.slice(verb[0].length).trim();
    if (page === undefined && !verb) return null;

    let place='',from='';
    if (/^(?:to|in|on|under|into)\\s+my\\b/i.test(text) && (m=text.match(new RegExp(`^(?:to|in|on|under|into)\\s+((?:${PLACE_WORD}[\\s-]*)+?)[:,]\\s*(.+)$`,'i')))) { place=m[1];text=m[2]; }
    // "from to watch to have watched": where it was does not matter.
    if (act === 'move' && (m=text.match(new RegExp(`^(.+?)\\s+from\\s+(?:${PLACE_WORD}[\\s-]+)+?((?:to|into)\\s+(?:${PLACE_WORD}[\\s-]*)+)$`,'i'))) && stageOf(m[2])) text=`${m[1]} ${m[2]}`;
    for (let i=0;i<3 && (m=text.match(PLACE));i++) {
      // "Back to the Future" ends in no list; "as watched" is a stage even without the word list.
      if (!A_PLACE.test(m[1]) && !stageOf(m[1]) && !/\\bmy\\b/i.test(m[1])) break;
      if (!m.index) { if (!place) place=m[1];text='';break; }
      if (/^[\\s,]*(?:from|off|out)/i.test(m[0])) from=m[1]; else if (!place || stageOf(m[1]) && !stageOf(place)) place=m[1];
      text=text.slice(0,m.index).trim();
    }
    if (act === 'move' && place && !find(text,shows) && !find(text,books)) text=text.replace(/\\s+(?:over|back|up|down)$/i,'');
    const where=`${place} ${from}`,kindWord=text.match(new RegExp(`^${KIND}\\b`,'i'));
    const all=act === 'remove' && /^(?:all|both|every)(?: of)?(?: the)?\\s+/i.test(text);
    if (all) text=text.replace(/^(?:all|both|every)(?: of)?\\s+/i,'').replace(/\\s+(?:books?|entries|ones)$/i,'');
    // "the book" or "it" is not a title: it means the one he is reading.
    const vague=!quoted && /^(?:(?:the|my|this|that)\\s+(?:book|novel)|it|that|this|my page|the page|page|book)?$/i.test(text);
    let title=quoted || (vague ? '' : cleanTitle(text));
    if (/\\u0001/.test(title)) title='';
    if (title && !quoted && !find(title,books) && !find(title,shows) && (page !== undefined || find(around(title),[...books,...shows]))) title=cleanTitle(around(title)) || title;
    if (page !== undefined && title && !quoted && !find(title,books)) {
      // "Bump Dune up to page 150": a book he has, with a word or two in front that are not its name.
      const own=books.filter(b => plain(b.title) && new RegExp(`^(?:\\w+ ){1,2}${plain(b.title)}$`).test(plain(title)) && !/\\b(?:of|and|the|beyond|after)$/.test(plain(title).slice(0,-plain(b.title).length).trim()));
      if (own.length === 1) title=own[0].title;
    }
    const book=find(title,books),show=find(title,shows);
    let kind='';
    if (page !== undefined) kind='book';
    else if (kindWord?.[2]) kind='book'; else if (kindWord?.[1]) kind='show';
    if (place || from) {
      if (/\\b(?:watch-?list|watched|watch|watching|unwatched|seen|shows?|movies?|anime|films?|library|libary)\\b/i.test(where) && !/\\b(?:books?|read)\\b/i.test(where)) kind='show';
      else if (/\\b(?:books?|novels?|read|reading|tracker)\\b/i.test(where)) kind='book';
      else if (stageOf(where)) kind=kind || (book && !show ? 'book' : 'show');
    } else if (!kind && act !== 'add' && (book || show)) kind=show ? 'show' : 'book';
    if (!kind && library && (place || from) && !/\\b(?:log|tab|page)\\b/i.test(where)) kind='show';
    if (!kind) return null;
    const stage=kind === 'show' ? stageOf(place) : undefined;
    if (act === 'move' && kind === 'show' && !stage) return null;
    if (act === 'move' && kind === 'book' && page === undefined) return null;
    if (!title) {
      if (kind !== 'book' || page === undefined) return null;
      if (books.length !== 1) return {act:'which',kind,page,total};
      title=books[0].title;
    }
    if (page !== undefined && !verb && (/^(?:i|we|you|he|she|they|it|there|that|remember|tell|ask|say|my)\\b/i.test(title) || title.split(' ').length > 9) && !book) return null;
    const known=kind === 'book' ? book : show;
    return {act:act === 'remove' ? 'remove' : 'save',kind,title:known ? known.title : titleCase(title),...(page !== undefined ? {page} : {}),...(total ? {total} : {}),...(stage ? {stage} : {}),...(all ? {all} : {})};
  }

  /* Entries a removal means: the exact one, else the ones that contain the words. */
  function matches(title,entries,all) {
    const want=plain(title),exact=all ? [] : entries.filter(entry => plain(entry.title) === want);
    return exact.length ? exact : entries.filter(entry => want && ` ${plain(entry.title)} `.includes(` ${want} `));
  }
  /* Earlier versions saved the whole request as the show title. Cleans up those; leaves the others alone. */
  function repairShows(shows) {
    const fixed=[];
    for (const entry of shows) {
      const wordy=/\\b(?:into|to|in|on|under)\\s+(?:my\\s+|the\\s+)?(?:\\w+\\s+){0,4}(?:list|section|watchlist|library|tracker)\\b/i.test(entry.title);
      const said=wordy ? parse(`add ${entry.title}`,{books:[],shows:fixed}) : null;
      const better=said?.kind === 'show' && said.act === 'save' ? {...entry,title:said.title,stage:said.stage || entry.stage} : null;
      if (!better) { fixed.push(entry);continue; }
      const twin=fixed.find(w => plain(w.title) === plain(better.title));
      if (twin) { if (better.stage && (entry.stage === 'To Watch' || !entry.stage)) twin.stage=better.stage; }
      else fixed.push(better);
    }
    return fixed;
  }
  /* Earlier versions saved the whole request as the title, at page 0. Cleans up those; leaves the others alone. */
  function repairBooks(books) {
    const fixed=[];
    for (const entry of books) {
      const wordy=/\\b(?:to|in|into|on) my (?:\\w+ ){0,2}?(?:books?|tracker|list)\\b|\\bi(?:'m| am) on page \\d/i.test(entry.title),said=wordy ? parse(`add ${entry.title}`,{books:fixed}) : null;
      const better=said?.kind === 'book' && said.act === 'save' ? {...entry,title:said.title,page:entry.page || said.page || 0,total:entry.total || said.total || 0} : entry;
      const twin=find(better.title,fixed);
      if (!twin || better === entry && !wordy && !twin.repaired) fixed.push(better === entry ? entry : {...better,repaired:true});
      else { twin.page=Math.max(twin.page || 0,better.page || 0);twin.total=twin.total || better.total; }
    }
    return fixed.map(({repaired,...entry}) => entry);
  }
  const MODES={base:'base',home:'base',night:'night',planning:'planning',planner:'planning',engineering:'engineering',library:'library',libary:'library','martial arts':'martialArts','offline index':'index',index:'index'};
  /* "Go to library mode", "switch over to the planning section". */
  function modeRequest(raw) {
    const text=raw.trim().replace(/[.!?]+$/,'').replace(LEAD,''),names=Object.keys(MODES).join('|');
    const m=text.match(new RegExp(`^(?:(?:go|switch|change|swap|move|jump|head|turn|take me|bring me|get me|bring up|pull up|open|show me|enter|activate|start|use|put it|turn on)(?: (?:over|back|up|it|me))*(?: (?:to|into|in|on))?\\s+)?(?:the |my )?(${names})(?:\\s+(mode|section|tab|screen|panel))?(?: please)?$`,'i'));
    return m && (m[2] || m[0].toLowerCase().trim() !== m[1].toLowerCase()) ? MODES[m[1].toLowerCase()] : null;
  }
  const api={parse,matches,repairBooks,repairShows,modeRequest,titleCase};
  root.CynFiling=api;
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
})(globalThis);
