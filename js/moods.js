/* Cyn's sense of time and her moods. The wording lives in persona.js; this file decides when.
   Times come from the phone's own clock. Nothing here uses the internet. */
(function(root) {
  const HOUR=3600000, MINUTE=60000, DAY_STARTS=5;
  const GONE_AFTER=3*HOUR;             // shorter gaps are not worth a fuss
  const HAPPY_FOR=20*MINUTE, GENTLE_FOR=60*MINUTE, STRETCH_AFTER=45;
  const persona=typeof CynPersona !== 'undefined' ? CynPersona : require('./persona.js');
  const isNight=now => ['night','late'].includes(persona.partOfDay(now.getHours()));
  /* A day runs from 5 in the morning, so 1 AM still belongs to the evening before it. */
  function dayKey(now) { const d=new Date(now.getTime()-DAY_STARTS*HOUR);return `${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}`; }
  const greetKey=now => `${dayKey(now)} ${persona.partOfDay(now.getHours())}`;
  function spellGone(ms) {
    const hours=Math.floor(ms/HOUR),days=Math.floor(hours/24),[n,unit]=days ? [days,'day'] : [hours,'hour'];
    return `${n} ${unit}${n === 1 ? '' : 's'}`;
  }
  /* What to say when the dashboard opens, or null when she already said it a moment ago. */
  function greetingFor(now,memory,dimmed) {
    const away=memory.seen ? now.getTime()-memory.seen : 0;
    if (memory.greeted === greetKey(now) && away < GONE_AFTER) return null;
    return persona.greeting(persona.partOfDay(now.getHours()),{gone:away >= GONE_AFTER ? spellGone(away) : '',dimmed});
  }
  function moodAt(now,memory) {
    return memory.mood && now.getTime() < memory.moodUntil ? memory.mood : '';
  }
  const pure={dayKey,greetKey,greetingFor,isNight,moodAt,spellGone};
  if (typeof module !== 'undefined' && module.exports) { module.exports=pure; return; }

  const KEY='jarvis_cyn_day';
  /* seen: last time the page was on screen. greeted: part of the day already greeted.
     lightsOn: the night he switched the lights back on. quiet: he asked her not to chatter. */
  let memory={}, openedAt=Date.now(), stretchedAt=0, bubbleTimer=null, nextTimer=null;
  try { const saved=JSON.parse(CynData.getRaw(KEY) || '{}');if (saved && typeof saved === 'object' && !Array.isArray(saved)) memory=saved; } catch (_) { /* start fresh */ }
  if (!Number.isFinite(memory.seen)) delete memory.seen;
  const save=() => CynData.setRaw(KEY,JSON.stringify(memory));
  const visible=() => !document.hidden;

  /* Night look. It stays on while he moves between panels; Base or the Theme button ends it. */
  let dim=false;
  function syncLights(now) {
    const want=isNight(now) && state.autoMode && memory.lightsOn !== dayKey(now);
    if (want && !dim) {
      dim=true;
      if (state.mode === 'base') setMode('night'); else applyTheme();
    } else if (dim && !isNight(now)) {
      dim=false;
      if (state.mode === 'night') setMode('base'); else applyTheme();
    }
    return dim;
  }
  function modeChosen(mode) {
    const now=new Date();
    if (mode === 'night') { if (isNight(now)) { dim=true;delete memory.lightsOn;save(); } }
    else if (mode === 'base') lightsOn();
  }
  function lightsOn() {
    dim=false;
    const now=new Date();
    if (isNight(now)) { memory.lightsOn=dayKey(now);save(); }
  }

  /* Opening the page, or coming back to it. */
  function arrive() {
    const now=new Date();
    if (memory.seen && now.getTime()-memory.seen > 5*MINUTE) openedAt=now.getTime();
    const dimmed=syncLights(now),hello=greetingFor(now,memory,dimmed);
    if (hello && !sending) {
      // One unanswered hello is enough: a newer one takes its place.
      if (state.chats.at(-1)?.greeting) state.chats.pop();
      state.chats.push({role:'ai',text:hello,greeting:true});
      saveState();
      renderChats();
      memory.greeted=greetKey(now);
    }
    memory.seen=now.getTime();save();
    planChatter();
  }
  function everyMinute() {
    if (!visible()) return;
    const now=new Date();
    // A phone that slept can run this before it reports the page as open again.
    if (memory.seen && now.getTime()-memory.seen > 5*MINUTE) { arrive();return; }
    const dimmedBefore=dim,dimmed=syncLights(now);
    memory.seen=now.getTime();
    if (memory.greeted !== greetKey(now)) {
      memory.greeted=greetKey(now);
      say(persona.greeting(persona.partOfDay(now.getHours()),{gone:'',dimmed:dimmed && !dimmedBefore}));
    }
    save();
  }

  /* Her small speech bubble. It is silent, taps pass through it, and any tap closes it. */
  const bubble=document.getElementById('cyn-bubble');
  /* `asked`: he asked for this one (a timer), so "be quiet" does not hide it. */
  function say(text,asked=false) {
    if (memory.quiet && !asked || sprite.style.display === 'none') return;
    bubble.textContent=text;
    bubble.classList.add('shown');
    applySpritePosition();
    clearTimeout(bubbleTimer);
    bubbleTimer=setTimeout(hush,4000+text.length*55);
  }
  function hush() { clearTimeout(bubbleTimer);bubble.classList.remove('shown'); }
  function busy() {
    return sending || isDragging || micSession?.heard || micSendTimer || posY > GROUND || document.activeElement === document.getElementById('chat-input');
  }
  function chatter() {
    if (!visible()) return;
    if (!busy()) {
      const now=new Date(),minutes=Math.floor((now.getTime()-openedAt)/MINUTE);
      if (minutes-stretchedAt >= STRETCH_AFTER && moodAt(now,memory) !== 'gentle') { stretchedAt=minutes;say(persona.stretch(minutes)); }
      else say(persona.idle(persona.partOfDay(now.getHours()),moodAt(now,memory)));
    }
    planChatter();
  }
  function planChatter() {
    clearTimeout(nextTimer);
    nextTimer=setTimeout(chatter,(75+Math.random()*135)*1000); // every 1 to 3.5 minutes
  }

  /* Called with everything he says, before she answers. */
  function notice(text) {
    const mood=persona.moodOf(text),now=Date.now();
    if (mood === 'quiet') { memory.quiet=true;hush(); }
    else if (mood === 'chatty') delete memory.quiet;
    else if (mood === 'gentle' || (mood === 'happy' && moodAt(new Date(),memory) !== 'gentle')) {
      memory.mood=mood;memory.moodUntil=now+(mood === 'happy' ? HAPPY_FOR : GENTLE_FOR);
      hush();
    }
    if (mood === 'happy') celebrate();
    if (mood) save();
  }
  function start() {
    arrive();
    document.addEventListener('visibilitychange',() => {
      if (visible()) arrive();
      else { memory.seen=Date.now();save();hush(); }
    });
    document.addEventListener('pointerdown',hush);
    setInterval(everyMinute,MINUTE);
  }
  root.CynMoods={...pure,start,notice,modeChosen,lightsOn,say,chatter,everyMinute,dimmed:() => dim,mood:() => moodAt(new Date(),memory)};
})(globalThis);
