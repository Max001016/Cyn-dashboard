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
        systemInstruction:{parts:[{text:`${CynPersona.instruction} ${CynPersona.moodHint(CynMoods.mood() === 'happy' ? 'happy' : '',CynPersona.partOfDay(new Date().getHours()))} You are in ${MODE_TITLES[state.mode]}. Give clear answers and practical next steps. If the user asks to add something to a list, append the appropriate action tag: [ADD_WATCHLIST: Title], [ADD_TASK: Task], or [ADD_MATERIAL: Material]. These actions only add entries; never use them to remove or replace saved items.`}]},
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
/* No internet needed: the on-device AI when it is saved, otherwise the built-in replies.
   Exact answers (clock, a full match in memory) never go through the model. */
async function answerOffline(text) {
  if (!DeviceAI.ready()) return generateSmartReply(text);
  const exact=clockReply(text) || recallFromMemory(text,1) || CynPersona.smallTalk(text);
  if (exact) return exact;
  const facts=CynBrain.bestMatches(text,state.facts,0).map(fact => fact.text);
  const action=CynPersona.action(),inCharacter=answer => `${action} ${CynPersona.bare(answer)}`;
  showPendingReply(`${action} Thinking on this device…`);
  try {
    const mood=CynMoods.mood(),answer=await DeviceAI.ask(buildDeviceMessages(state.chats,facts,CynPersona.moodHint(mood,''),DeviceAI.room()),part => showPendingReply(inCharacter(CynPersona.plain(CynPersona.places(part)))));
    return {text:`${inCharacter(CynPersona.address(CynPersona.places(answer)))} ${CynPersona.aside(text,answer,mood)}`.trim(),cloud:false};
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
/* Interpret additive tags only after a successful AI response, never an offline reply.
   Show the actual local result so a list change cannot happen invisibly. */
function applyAiActionTags(answer) {
  const added=[];
  const clean=answer.replace(/\[(ADD_WATCHLIST|ADD_TASK|ADD_MATERIAL):\s*([^\]]*)\]/gi,(_,tag,raw) => {
    const value=raw.trim();
    if (value) {
      const type=tag.toUpperCase();
      const key={ADD_WATCHLIST:'watchlist',ADD_TASK:'tasks',ADD_MATERIAL:'materials'}[type];
      const exists=state[key].some(item => (typeof item === 'string' ? item : item.title).toLowerCase() === value.toLowerCase());
      // In particular, never reset an existing watchlist entry's stage.
      added.push(exists ? `Already in your ${key}: "${value}".` : applyListMutation({ADD_WATCHLIST:'watchlist',ADD_TASK:'planning',ADD_MATERIAL:'engineering'}[type],value));
    }
    return '';
  }).trim();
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
    if (!lookup) autoDetectMode(text);
    state.chats.push({role:'user',text});input.value='';saveState();renderChats();
    if (lookup) {
      showPendingReply(`${CynPersona.action()} Sniffing around the internet…`);
      const found=await CynLookup.answer(lookup);
      appendReply({...found,text:CynPersona.address(found.text)});
      return;
    }
    const local=CynPersona.firstReply(text) || handleLocalCommand(text);
    // The local model takes priority over the optional cloud key. Never silently
    // send a failed local-model prompt to Google.
    appendReply(local || (DeviceAI.ready() ? await answerOffline(text) : apiKey ? clockReply(text) || recallFromMemory(text,1) || await askRealAI(text) : await answerOffline(text)));
  } finally { sending=false; }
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
if (typeof module !== 'undefined' && module.exports) module.exports={buildContents};
