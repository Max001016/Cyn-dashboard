/* Web lookups without an API key. Nothing is sent until the person asks for a lookup or a link.
   Wikipedia answers the question, Wikidata knows official websites, and a Google link covers the rest. */
(function(root) {
  const brain=typeof CynBrain !== 'undefined' ? CynBrain : require('./brain.js');
  const WAIT_MS=9000;
  const LEAD=/^(?:(?:please|can you|could you|would you|will you|hey|hi|ok|okay|yes|no|cyn|then|just|i (?:want|need) you to)[,\s]+)+/i;
  const TRAIL=/[\s,]+(?:(?:please|for me|online|cyn|right now|on (?:the )?(?:web|internet|google|wikipedia))|and (?:give|send|show) me (?:the |a )?(?:links?|sources?|website|page))$/i;
  const ASK=/^(?:what(?:'s| is)|where(?:'s| is)|i (?:need|want)(?! to\b)|find|get|give|show|send|open|pull up|look for)(?: me)?\s+/i;
  const SEARCH=/^(?:look up|search (?:up|for|(?:the )?(?:web|internet|online|google|wikipedia)(?: for)?)|search|google|wikipedia)\s+/i;
  const SITE='(?:web ?sites?|sites?)', LINK=`(?:${SITE}|links?|urls?|web ?pages?)`;
  const IT=/^(?:it|that|this|them|one|that one)?$/i;
  const article=text => text.trim().replace(/^(?:(?:the|a|an)\b\s*)?(?:official\s+)?/i,'').trim();
  const owner=text => article(text).replace(/'s$/i,'');

  /* {topic, place?, site} for a lookup, {missing:true} when there is nothing to look up, else null.
     `previous` is the last question, for "look it up" and "give me the link". */
  function lookupRequest(raw,previous) {
    let text=raw.trim().replace(/[\u2018\u2019]/g,"'").replace(/[.!?]+$/,'').replace(LEAD,''), asked=false;
    const online=/\b(?:online|on (?:the )?(?:web|internet|google|wikipedia))$/i.test(text.replace(/[\s,]+(?:please|for me|cyn)$/i,''));
    while (TRAIL.test(text)) text=text.replace(TRAIL,'');
    const split=text.match(/^(?:look|search)\s+(.+?)\s+up$/i);
    if (split) { text=split[1]; asked=true; }
    else if (/^look up (?:at|to)\b|^google (?:is|maps|docs|drive|play|home|pixel)\b/i.test(text)) return null;
    else if (SEARCH.test(text)) { text=text.replace(SEARCH,''); asked=true; }
    else if (ASK.test(text)) { asked=online && /^(?:find|look for)/i.test(text); text=text.replace(ASK,''); }
    else if (new RegExp(`\\s${SITE} (?:link|url)$`,'i').test(text)) asked=true;
    else return null;
    const verb=raw.replace(LEAD,'').trim();
    text=article(text);
    if (/^(?:my|your|our)\b/i.test(text)) return null;
    let m, place='', site=false;
    if ((m=text.match(new RegExp(`^(.+?)\\s+(?:on|from)\\s+(.+?)\\s+${SITE}$`,'i'))) && owner(m[2])) {
      site=true; place=owner(m[2]); text=m[1].replace(/^(?:web ?page|page|link|part|section)\s+(?:for|about|to|with|of)\s+/i,'').replace(/\s+(?:page|link)$/i,'');
      if (/^(?:web ?page|page|link)$/i.test(text)) { text=place; place=''; }
    } else if ((m=text.match(new RegExp(`^(.+?)\\s+${SITE}\\s+(?:page\\s+)?(?:about|for|where)\\s+(.+)$`,'i')))) {
      site=true; place=owner(m[1]).replace(/^(?:page|link) (?:on|to) (?:the )?/i,''); text=m[2];
    } else if ((m=text.match(new RegExp(`^(?:${LINK}|page)(?: link)?\\s+(?:to|for|of|about|on)\\s+(.+)$`,'i')))) {
      // "What is the page for Dune" is about the book tracker; "find me the page for Dune" is not.
      if (/^page/i.test(text) && /^(?:what|where)/i.test(verb) && !asked) return null;
      site=true; text=m[1].replace(new RegExp(`\\s+${SITE}$`,'i'),'');
    } else if ((m=text.match(new RegExp(`^(.+?)\\s+(?:${SITE}\\s+)?${LINK}$`,'i')))) { site=true; text=owner(m[1]); }
    else if (new RegExp(`^${LINK}$`,'i').test(text)) { site=true; text=''; }
    if (!asked && !site) return null;
    text=article(text);
    if (/^(?:my|your|our)\b/i.test(text)) return null;
    if (!IT.test(text)) return {topic:text,site,...(place ? {place} : {})};
    const before=(previous || '').trim().replace(/[.!?]+$/,'').replace(LEAD,'').replace(/^(?:do you know|tell me|what about)\s+/i,'');
    return before ? {topic:before,site} : {missing:true};
  }

  const plain=text => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const FILLER=new Set(['i','many','much','long','you','get','got','need','want','website','site','page','link','inc','ltd','llc','company','corporation']);
  const words=text => brain.keywords(plain(text)).filter(word => !FILLER.has(word));
  const question=text => text.replace(/^(?:who|what|where|when|which)(?:'s|\s+(?:is|are|was|were))\s+/i,'').replace(/^(?:the|a|an)\s+/i,'');
  const isList=page => page.pageprops?.disambiguation !== undefined;
  const bareTitle=title => title.replace(/\s*\([^)]*\)$/,'');

  /* The page that is really about the topic, or null. Wikipedia's first result often is not:
     "how many rivals in Ghost of Yotei" ranks Marvel Rivals above the game. */
  function pickPage(pages,topic) {
    const want=words(topic);
    let best=null;
    for (const page of pages.filter(page => !isList(page))) {
      const have=words(bareTitle(page.title)), shared=have.filter(word => want.includes(word)).length;
      if (!have.length || shared < have.length || !(shared >= 2 || shared/want.length >= 0.5)) continue;
      if (!best || shared > best.shared) best={page,shared,exact:shared === want.length};
    }
    return best;
  }
  /* The opening of an article, ended at a full sentence when one fits. */
  function summary(extract,limit=320) {
    const text=(extract || '').replace(/\s+/g,' ').replace(/\s*\(\s*[;,]?\s*\)/g,'').trim();
    if (text.length <= limit) return text;
    const room=text.slice(0,limit);
    let end=-1;
    for (const m of room.matchAll(/[.!?](?= [A-Z0-9"“])/g)) if (!/\b(?:[A-Z]|Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|No|Inc)$/.test(room.slice(0,m.index))) end=m.index+1;
    return end > 60 ? room.slice(0,end) : room.replace(/\s+\S*$/,'')+'…';
  }
  function officialSite(entity) {
    const claims=(entity?.claims?.P856 || []).filter(claim => claim.rank !== 'deprecated' && !claim.qualifiers?.P582);
    const claim=claims.find(claim => claim.rank === 'preferred') || claims[0];
    return safeUrl(claim?.mainsnak?.datavalue?.value);
  }
  function safeUrl(value) {
    try { const url=new URL(value); return /^https?:$/.test(url.protocol) ? url.href : null; } catch (_) { return null; }
  }
  const host=url => new URL(url).hostname.replace(/^www\./,'');
  const google=query => `https://www.google.com/search?q=${encodeURIComponent(query)}`;
  const short=text => text.length > 60 ? text.slice(0,59).trim()+'…' : text;

  async function call(server,params,signal) {
    const response=await fetch(`https://${server}/w/api.php?${new URLSearchParams({...params,format:'json',formatversion:'2',origin:'*'})}`,{signal,credentials:'omit'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data=await response.json();
    if (data.error) throw new Error(data.error.info || 'lookup failed');
    return data;
  }
  const PAGE={action:'query',prop:'extracts|pageprops|info',exintro:'1',explaintext:'1',exlimit:'max',inprop:'url',ppprop:'wikibase_item|disambiguation'};
  async function pageNamed(name,signal) {
    const clean=name.replace(/[|#<>[\]{}]/g,' ').trim();
    const titled=clean.toLowerCase().replace(/[^\s-]+/g,(word,at) => at && /^(?:of|the|and|in|on|a|an|to|for|at|by)$/.test(word) ? word : word[0].toUpperCase()+word.slice(1));
    const names=[...new Set([clean,titled])];
    const {query={}}=await call('en.wikipedia.org',{...PAGE,titles:names.join('|'),redirects:'1'},signal);
    const follow=(list,title) => list?.find(step => step.from === title)?.to || title;
    const found=names.map(title => (query.pages || []).find(page => page.title === follow(query.redirects,follow(query.normalized,title)) && !page.missing && !page.invalid)).filter(Boolean);
    return found.find(page => !isList(page)) || found[0] || null;
  }
  async function pagesAbout(query,signal) {
    if (!query) return [];
    const data=await call('en.wikipedia.org',{...PAGE,generator:'search',gsrsearch:query,gsrlimit:'6'},signal);
    return (data.query?.pages || []).sort((a,b) => a.index-b.index);
  }
  async function sitesOf(pages,signal) {
    const ids=pages.map(page => page.pageprops?.wikibase_item).filter(Boolean);
    if (!ids.length) return {};
    const {entities={}}=await call('www.wikidata.org',{action:'wbgetentities',ids:ids.join('|'),props:'claims'},signal);
    return entities;
  }
  const siteOf=(page,entities) => officialSite(entities[page?.pageprops?.wikibase_item]);

  /* {page, exact, closest, website}: what Wikipedia and Wikidata have on the topic. */
  async function find(topic,site,signal) {
    const name=question(topic), named=await pageNamed(name,signal);
    let hit=named && !isList(named) ? {page:named,exact:true} : null, pages=[];
    let website=null;
    // A missing website must not lose the answer that was already found.
    const entities=async list => { try { return await sitesOf(list,signal); } catch (_) { return {}; } };
    if (hit) website=siteOf(hit.page,await entities([hit.page]));
    if (!hit || site && !website) {
      const terms=words(name);
      pages=await pagesAbout(terms.join(' '),signal);
      let match=pickPage(pages,name);
      if (!match && !hit && terms.length > 1) { const wider=await pagesAbout(terms.slice(0,8).join(' OR '),signal); match=pickPage(wider,name); pages=pages.length ? pages : wider; }
      if (site) {
        // "Apple website" means the company, not the fruit: take the matching page that has one.
        const known=await entities(pages);
        for (const page of pages) {
          const fits=pickPage([page],name);
          if (fits?.exact && siteOf(page,known)) { hit=fits; website=siteOf(page,known); break; }
        }
        if (!hit && match) { hit=match; website=siteOf(match.page,known); }
      } else if (match) { hit=match; website=siteOf(match.page,await entities([match.page])); }
    }
    return {...(hit || {}),several:named && isList(named) ? named : null,closest:!hit ? pages.find(page => !isList(page)) || null : null,website};
  }
  /* The reply text and its links. Never claims more than was found. */
  function compose(request,found) {
    const {topic,place,site}=request, {page,exact,several,closest,website}=found, links=[];
    const wiki=target => ({label:`Wikipedia: ${short(target.title)}`,url:target.fullurl});
    if (site && website) {
      links.push({label:`Open ${host(website)}`,url:website});
      links.push(place ? {label:`Find it on ${host(website)}`,url:google(`${topic} site:${host(website)}`)} : {label:'Search Google instead',url:google(`${topic} website`)});
      return {text:place ? `I found the website of ${page.title}, master. The second button searches only that website for "${topic}".` : `I found the website of ${page.title}, master. I did not go in without you.`,links};
    }
    const search={label:'Search Google for this',url:google(place ? `${topic} ${place}` : site ? `${topic} website` : topic)};
    if (site) return {text:`I could not find an official website for "${place || topic}", master. Google may know.`,links:[search,...(page ? [wiki(page)] : [])]};
    if (page) {
      links.push(wiki(page));
      if (website) links.push({label:`Open ${host(website)}`,url:website});
      links.push(search);
      const about=summary(page.extract) || `I found a page called ${page.title}.`;
      return {text:`I dug this up on Wikipedia, master.\n${about}${several ? `\n"${several.title}" can mean other things too. Tell me more if this is the wrong one.` : exact ? '' : `\nThat is the general page. If your answer is not in it, try the Google button.`}`,links};
    }
    if (several) return {text:`"${several.title}" can mean more than one thing, master. Pick from the list, or tell me which one.`,links:[wiki(several),search]};
    if (closest) return {text:`I did not find a page for that, master. The closest one is "${closest.title}", and it may be wrong. Google will know more.`,links:[search,wiki(closest)]};
    return {text:'I found nothing on Wikipedia, master. Google will know more.',links:[search]};
  }
  async function answer(request) {
    if (request.missing) return {text:'Look up what, master? Say "look up" and then the thing.'};
    const {topic,place,site}=request;
    const controller=new AbortController(), timeout=setTimeout(() => controller.abort(),WAIT_MS);
    try { return compose(request,await find(place || topic,site,controller.signal)); }
    catch (_) {
      if (root.navigator && root.navigator.onLine === false) return {text:'I cannot reach the internet, master. Ask me again when it is back.'};
      return {text:'Wikipedia did not answer me, master. You can still search Google.',links:[{label:'Search Google for this',url:google(place ? `${topic} ${place}` : site ? `${topic} website` : topic)}]};
    } finally { clearTimeout(timeout); }
  }
  const lookup={lookupRequest,pickPage,summary,officialSite,compose,answer};
  root.CynLookup=lookup;
  if (typeof module !== 'undefined' && module.exports) module.exports=lookup;
})(globalThis);
