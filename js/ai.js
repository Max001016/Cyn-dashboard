/* The API key never enters the saved transcript or exported memory.
   Images are sent for this request only; large binaries never enter localStorage. */
let sending=false;
function buildContents(chats,image) {
  const contents=[];
  // Bound requests without changing the saved chat history.
  for (const message of chats.filter(message => message.cloud === true).slice(-40)) {
    const role=message.role === 'ai' ? 'model' : 'user';
    if (!contents.length && role !== 'user') continue;
    const parts=[{text:message.cloudText ?? message.text}];
    if (contents.at(-1)?.role === role) contents.at(-1).parts.push(...parts);
    else contents.push({role,parts});
  }
  if (image && contents.at(-1)?.role === 'user') contents.at(-1).parts.push({inlineData:image});
  return contents;
}
async function askRealAI(text,image) {
  // That he felt unwell was said in a local chat, so that mood is never passed on.
  // Only explicit Gemini turns can become cloud context. Untagged legacy, built-in
  // and on-device turns stay local, including after reload or backup import.
  const current=state.chats.at(-1);
  if (current?.role === 'user') { current.cloud=true;saveState(); }
  const controller=new AbortController(),timeout=setTimeout(() => controller.abort(),30000);
  try {
    const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent?key=${encodeURIComponent(apiKey.trim())}`,{
      method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
      body:JSON.stringify({
        systemInstruction:{parts:[{text:`${CynPersona.instruction} ${CynPersona.moodHint(CynMoods.mood() === 'happy' ? 'happy' : '',CynPersona.partOfDay(new Date().getHours()))} You are in ${MODE_TITLES[state.mode]}. Give clear answers and practical next steps.\n\nSAVED LISTS — use these tags at the end of your reply whenever the user asks to save, move or update an item. Put one tag for each change. Keep the title exactly as the user said it, without quote marks and without words like \"the book\", \"the movie\" or \"the show\". Never delete or replace saved items, and never use a tag for anything else.\n- Add a show or movie to the watchlist: [ADD_WATCHLIST: Exact Title | Stage]\n- Move a show or movie to another stage: [MOVE_WATCHLIST: Exact Title | Stage]\n  Stage must be exactly one of: To Watch, Going to Watch, Have Watched.\n- Add a book or update its page: [BOOK_PAGE: Exact Book Title | page | total pages (optional)]\n- Add a task: [ADD_TASK: Task]\n- Add an engineering material: [ADD_MATERIAL: Material]\nExamples: \"Put Spider-Man: Brand New Day in my already have watched list\" → [ADD_WATCHLIST: Spider-Man: Brand New Day | Have Watched]. \"Move Dune to going to watch\" → [MOVE_WATCHLIST: Dune | Going to Watch]. \"I'm on page 20 of The Alchemist\" → [BOOK_PAGE: The Alchemist | 20]. \"Remember to buy milk\" → [ADD_TASK: Buy milk].\nIf the user says \"already watched\", \"have watched\" or \"seen\", use Have Watched. If they say \"to watch\" or \"want to watch\", use To Watch. If they say \"going to watch\", use Going to Watch. When they name an existing show or book, keep the saved title's exact wording.`}]},
        contents:buildContents(state.chats,image)
      })
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data=await response.json();
    const answer=data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
    if (!answer) throw new Error('No text response returned');
    return {text:applyAiActionTags(answer),cloud:true,cloudText:answer};
  } catch (err) {
    // Never feed hidden system instructions back through the local intent matcher.
    const offline=image ? 'I could not analyze this photo. Reattach it to try again when AI is available.' : await answerOffline(text);
    return {text:`${typeof offline === 'string' ? CynPersona.local(offline) : offline.text}\n(Answered offline: ${err.name === 'AbortError' ? 'AI request timed out' : err.message}.)`,cloud:false};
  } finally { clearTimeout(timeout); }
}
/* A request that may change a saved list. Only then does the on-device model get the saved titles
   and the tag rules. Everything stays on the device. */
const LIST_REQUEST=/\b(?:add|put|save|log|move|mark|change|switch|update|record|track|remove|delete|watchlist|watch-?list|watched|watching|unwatched|seen|finish(?:ed)?|book|books|novel|page|pages|reading|read|list|lists|library|tracker)\b/i;
function savedListsForAI() {
  const line=(item,max=80) => String(item).replace(/\s+/g,' ').slice(0,max);
  const shows=state.watchlist.slice(0,25).map(w => `- ${line(w.title)} (${w.stage})`);
  const books=state.books.slice(0,25).map(b => `- ${line(b.title)} (page ${b.page}${b.total ? ' of '+b.total : ''})`);
  return [shows.length ? `Saved shows and movies:\n${shows.join('\n')}` : '',books.length ? `Saved books:\n${books.join('\n')}` : ''].filter(Boolean).join('\n');
}
/* No internet needed: the on-device AI when it is saved, otherwise the built-in replies.
   Exact answers (clock, a full match in memory) never go through the model. */
async function answerOffline(text) {
  if (!DeviceAI.ready()) return generateSmartReply(text);
  const exact=clockReply(text) || recallFromMemory(text,1) || CynPersona.smallTalk(text);
  if (exact) return exact;
  const facts=CynBrain.bestMatches(text,state.facts,0).map(fact => fact.text);
  const action=CynPersona.action(),inCharacter=answer => `${action} ${CynPersona.bare(answer)}`;
  const lists=LIST_REQUEST.test(text) ? savedListsForAI() : undefined;
  showPendingReply(`${action} Thinking on this device…`);
  try {
    const mood=CynMoods.mood(),raw=await DeviceAI.ask(buildDeviceMessages(state.chats,facts,CynPersona.moodHint(mood,''),DeviceAI.room(),lists),part => showPendingReply(inCharacter(CynPersona.plain(CynPersona.places(stripAiTags(part))))));
    // List tags from the model change the saved lists here; her words keep their usual manner.
    const {clean,added}=takeAiActionTags(raw);
    const said=clean ? `${inCharacter(CynPersona.address(CynPersona.places(clean)))} ${CynPersona.aside(text,clean,mood)}`.trim() : '';
    return {text:[said,...added].filter(Boolean).join('\n') || 'I am unsure. Please ask another way.',cloud:false};
  }
  catch (err) {
    if (DeviceAI.stopped(err)) return 'Slow blink. I stopped. You can ask me again.';
    return `${generateSmartReply(text)}\n(The on-device AI could not answer: ${err.message}.)`;
  }
}
/* The answer as it is being written. renderChats replaces it with the saved message. */
function showPendingReply(text) {
  const box=document.getElementById('chat-box');
  let pending=box.querySelector('.pending');
  if (!pending) {
    pending=document.createElement('div');
    pending.className='msg ai pending';
    pending.setAttribute('aria-hidden','true'); // read out once, when finished
    box.appendChild(pending);
  }
  pending.textContent=text;
  box.scrollTop=box.scrollHeight;
}
/* Replies from an AI can end with list tags. Read them, change the list, and keep the rest as words. */
const AI_TAGS=/\[(ADD_WATCHLIST|MOVE_WATCHLIST|ADD_BOOK|BOOK_PAGE|ADD_TASK|ADD_MATERIAL)\s*:\s*([^\[\]]*)\]/gi;
/* Takes out any tag that is still being written while the reply streams into the chat. */
function stripAiTags(text) {
  return String(text || '').replace(AI_TAGS,' ').replace(/\[[^\[\]\n]*$/,'').replace(/[ \t]+$/gm,'').trim();
}
const plainTitle = text => String(text || '').toLowerCase().replace(/\u2019/g,"'").replace(/\s+/g,' ').trim().replace(/^["'\u201c\u201d`\s]+|["'\u201c\u201d`\s]+$/g,'');
const tagNumber = raw => { const m=String(raw || '').match(/\d+/); return m ? Number(m[0]) : undefined; };
function tagStage(raw,fallback) {
  const original=String(raw || '').trim(), clean=original.toLowerCase().replace(/[._!]+$/,'').replace(/\s+(?:list|section|category|stage|tab|part)$/,'').replace(/^the\s+/,'').replace(/\s+/g,' ');
  if (/^(?:to[\s-]+watch|want to watch|wanna watch|need to watch|unwatched|not watched|haven'?t watched|have not watched|plan to watch)$/.test(clean)) return 'To Watch';
  if (/^(?:going to watch|gonna watch|going to see|planning to watch|currently watching|watching|in progress|watching now)$/.test(clean)) return 'Going to Watch';
  if (/^(?:already|have)[\s-]+have[\s-]+watched$/.test(clean)) return 'Have Watched';
  if (/^(?:(?:already|have|been|just|all|fully|completely|now|i've|ive|i have)\s+)*(?:watched|seen|finished|completed|done|finished watching|done watching)$/.test(clean)) return 'Have Watched';
  return ['To Watch','Going to Watch','Have Watched'].includes(original) ? original : fallback;
}
const cleanTagTitle = raw => String(raw || '').trim().replace(/^["'\u201c\u201d`]+|["'\u201c\u201d`]+$/g,'').replace(/[.;,]+$/,'').trim()
  .replace(/^(?:the\s+)?(?:book|novel|movie|film|show|series|anime)\s+(?:called|named|titled)\s+/i,'').trim();
/* Returns the reply without its tags, and one plain line for each list change that really happened.
   A tag never leaves a raw tag in chat, and every change is reported from what was saved. */
function takeAiActionTags(answer) {
  const added=[];
  const clean=String(answer || '').replace(AI_TAGS,(_,tag,raw) => {
    const parts=raw.split('|').map(part => part.trim()),value=cleanTagTitle(parts[0]);
    if (value) {
      const type=tag.toUpperCase(),want=plainTitle(value);
      if (type === 'ADD_WATCHLIST' || type === 'MOVE_WATCHLIST') {
        const known=state.watchlist.find(w => plainTitle(w.title) === want);
        let stage=parts[1] ? tagStage(parts[1],undefined) : undefined;
        if (known && !stage && type === 'MOVE_WATCHLIST') stage=known.stage;
        if (known && (!stage || known.stage === stage)) added.push(`"${known.title}" is already on your watchlist (${known.stage}).`);
        else added.push(applyListMutation('watchlist',known ? known.title : value,stage));
      } else if (type === 'ADD_BOOK' || type === 'BOOK_PAGE') {
        const known=state.books.find(b => plainTitle(b.title) === want);
        let page=tagNumber(parts[1]),total=tagNumber(parts[2]);
        const both=String(parts[1] || '').match(/(\d+)\s*(?:of|\/|out of)\s*(\d+)/i);
        if (both) { page=Number(both[1]);if (total === undefined) total=Number(both[2]); }
        addOrUpdateBook(known ? known.title : value,page !== undefined && page >= 0 ? Math.floor(page) : undefined,total !== undefined && total > 0 ? Math.floor(total) : undefined);
        const now=state.books.find(b => plainTitle(b.title) === plainTitle(known ? known.title : value));
        const at=now && Number.isFinite(now.page) && (known || page !== undefined) ? ` (page ${now.page}${now.total ? ' of '+now.total : ''})` : '';
        added.push(known ? `Updated "${now?.title || known.title}"${at}.` : `Added "${now?.title || value}" to your books${at}.`);
      } else {
        const key={ADD_TASK:'tasks',ADD_MATERIAL:'materials'}[type];
        const exists=state[key].some(item => plainTitle(item) === want);
        added.push(exists ? `Already in your ${key}: "${value}".` : applyListMutation({ADD_TASK:'planning',ADD_MATERIAL:'engineering'}[type],value));
      }
    }
    return '';
  }).replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  return {clean,added};
}
function applyAiActionTags(answer) {
  const {clean,added}=takeAiActionTags(answer);
  return [clean,...added].filter(Boolean).join('\n') || 'No text response returned.';
}
function appendReply(reply) {
  const cloud=typeof reply === 'object' && reply.cloud === true;
  const text=typeof reply === 'string' ? CynPersona.local(reply) : CynPersona.reply(reply.text);
  state.chats.push({role:'ai',text,...(cloud ? {cloud:true,cloudText:reply.cloudText} : {}),...(reply.links?.length ? {links:reply.links} : {})});
  saveState();renderChats();speakText(text);
}
/* What "look it up" refers to: the last thing said that was not itself a lookup. */
function lastQuestion() {
  return state.chats.filter(message => message.role === 'user').slice(-6).reverse().find(message => !CynLookup.lookupRequest(message.text))?.text;
}
async function sendMessage() {
  if (!sending && sendAfterWriting()) { unlockSound();unlockVoice();return; }
  const input=document.getElementById('chat-input'),text=input.value.trim();
  if (!text || sending) return;
  sending=true;
  unlockSound();unlockVoice(); // still inside his tap, which is the only time an iPhone allows it
  try {
    pauseMic();
    CynMoods.notice(text);
    const lookup=CynPersona.isSerious(text) ? null : CynLookup.lookupRequest(text,lastQuestion());
    // A live camera lets her see the view when he asks her to look.
    const look=typeof CynCamera !== 'undefined' && CynCamera.active() && CynCamera.asks(text) ? CynCamera.capture() : null;
    if (!lookup) autoDetectMode(text);
    state.chats.push({role:'user',text:look ? `${text}\n[Live camera frame; image not stored in backups]` : text});input.value='';saveState();renderChats();
    if (lookup) {
      showPendingReply(`${CynPersona.action()} Sniffing around the internet…`);
      const found=await CynLookup.answer(lookup);
      appendReply({...found,text:CynPersona.address(found.text)});
      return;
    }
    if (look) {
      showPendingReply(`${CynPersona.action()} Looking…`);
      appendReply(apiKey ? await askRealAI(text,look) : 'The camera is on, but images need a Gemini API key. Save an AI key in Base, then ask again. Only this text was saved; the image was not stored.');
      return;
    }
    const local=CynPersona.firstReply(text) || handleLocalCommand(text);
    // The local model takes priority over the optional cloud key. Never silently
    // send a failed local-model prompt to Google.
    appendReply(local || (DeviceAI.ready() ? await answerOffline(text) : apiKey ? clockReply(text) || recallFromMemory(text,1) || await askRealAI(text) : await answerOffline(text)));
  } finally { sending=false; }
}
/* A photo taken with the Base camera button. Same rules as an attached photo:
   the image goes to Gemini for this request only and is never saved in backups. */
async function sendCameraPhoto(image) {
  if (sending) { alert('Wait for the current reply, then take the photo.'); return; }
  if (!image) return;
  sending=true;
  try {
    const caption=document.getElementById('chat-input'),text=caption.value.trim() || 'Describe this camera photo and suggest practical next steps.';
    state.chats.push({role:'user',text:`${text}\n[Camera photo; image not stored in backups]`});
    caption.value='';saveState();renderChats();
    appendReply(apiKey ? await askRealAI(text,image) : 'Camera photo taken, but I cannot analyze images offline. Save an AI key and take the photo again. Only this caption was saved; the image was not stored.');
  } catch (_) { alert('Could not use this camera photo. Try again.'); }
  finally { sending=false; }
}
async function handlePhoto(event) {
  const input=event.target,file=input.files[0];
  if (!file) return;
  if (sending) { alert('Wait for the current reply, then reattach your photo.'); input.value='';return; }
  if (!/^image\/(?:jpeg|png|webp|heic|heif)$/i.test(file.type) || file.size > 10*1024*1024) {
    alert('Choose a JPEG, PNG, WebP, HEIC or HEIF photo smaller than 10 MB.'); input.value='';return;
  }
  sending=true;
  try {
    const caption=document.getElementById('chat-input'),text=caption.value.trim() || 'Describe this photo and suggest practical next steps.';
    const data=await new Promise((resolve,reject) => {
      const reader=new FileReader();reader.onload=() => resolve(reader.result.split(',')[1]);reader.onerror=() => reject(new Error('Could not read photo'));reader.readAsDataURL(file);
    });
    state.chats.push({role:'user',text:`${text}\n[Attached photo: ${file.name}; image not stored in backups]`});
    caption.value='';saveState();renderChats();
    appendReply(apiKey ? await askRealAI(text,{mimeType:file.type,data}) : 'Photo attached, but I cannot analyze images offline. Save an AI key and reattach it. Only this filename and caption were saved; the image was not stored.');
  } catch (_) { alert('Could not read this photo. Try a different image.'); }
  finally { sending=false;input.value=''; }
}
if (typeof module !== 'undefined' && module.exports) module.exports={buildContents,applyAiActionTags,takeAiActionTags,stripAiTags};
