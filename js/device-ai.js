/* Optional wllama CPU/WASM engine. No model/runtime download until the person asks.
   A busy marker survives an interrupted load/answer. Nothing retries automatically. */
const DeviceAI=typeof document === "undefined" ? null : (() => {
  const MODELS={
    smart:{label:'Smart',mb:446,url:'https://huggingface.co/LiquidAI/LFM2-700M-GGUF/resolve/fd39e80d7a5ac61494ffff577e61bbbfddbd0d02/LFM2-700M-Q4_0.gguf'},
    light:{label:'Light',mb:219,url:'https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_0.gguf'}
  };
  const STOPPED='stopped on this device';
  const ENGINE_MB=17,ENGINE_CACHE='cyn-engine-wllama-4.1.0';
  const ENGINE_FILES=['vendor/wllama/wllama.js','vendor/wllama/wllama.wasm'];
  const SAVED_KEY='jarvis_device_ai',BUSY_KEY='jarvis_device_ai_busy',OFF_KEY='jarvis_device_ai_off';
  const asset=path => new URL(path,document.baseURI).href;
  let saved=CynData.getRaw(SAVED_KEY) || '';
  if (!MODELS[saved]) saved='';
  let paused=Boolean(saved && CynData.getRaw(BUSY_KEY));
  let enabled=Boolean(saved) && !paused && !CynData.getRaw(OFF_KEY);
  let engine=null,loading=null,download=null,session=0,cancelAnswer=null,busy=false;
  const ready=() => Boolean(saved) && enabled && !paused && !download;
  const setSaved=key => { saved=key;CynData.setRaw(SAVED_KEY,key); };
  const setBusy=on => CynData.setRaw(BUSY_KEY,on ? '1' : '');
  // Do NOT clear on pagehide: Safari can end a tab during loading or inference.
  async function createEngine() {
    const {Wllama,LoggerWithoutDebug}=await import(asset(ENGINE_FILES[0]));
    const wasm=asset(ENGINE_FILES[1]);
    const created=new Wllama({default:wasm},{allowOffline:true,parallelDownloads:1,suppressNativeLog:true,logger:LoggerWithoutDebug});
    created.setCompat({wasm});
    return created;
  }
  async function unload() {
    session++;loading=null;
    if (cancelAnswer) { cancelAnswer(new Error(STOPPED));cancelAnswer=null; }
    const old=engine;engine=null;busy=false;
    try { await old?.exit(); } catch (_) { /* already terminated */ }
  }
  async function loadEngine(token) {
    const starting=await createEngine();
    if (token !== session) { await starting.exit();throw new Error(STOPPED); }
    engine=starting; // Track it before allocation, so Turn Off can terminate a load.
    const model=(await starting.modelManager.getModels()).find(m => m.url === MODELS[saved]?.url);
    if (!model) { setSaved('');enabled=false;render('The browser cleared the saved AI. Download it again when online.');throw new Error('the saved AI is gone'); }
    await starting.loadModel(model,{n_ctx:2048,n_gpu_layers:0});
    if (token !== session) throw new Error(STOPPED);
    return starting;
  }
  async function ask(messages,onText) {
    if (!ready()) throw new Error('the on-device AI is off');
    const token=session;setBusy(true);busy=true;render();
    let timeout;
    try {
      const aborted=new Promise((_,reject) => { cancelAnswer=reject;timeout=setTimeout(() => reject(new Error('the on-device reply timed out')),180000); });
      const run=async () => {
        loading ||= loadEngine(token);
        const active=await loading;
        let answer='';
        const stream=await active.createChatCompletion({messages,stream:true,max_tokens:180,temperature:0.3});
        for await (const chunk of stream) {
          if (token !== session) throw new Error(STOPPED);
          const piece=chunk.choices?.[0]?.delta?.content;
          if (piece) { answer+=piece;onText(plainText(answer)); }
        }
        if (!answer.trim()) throw new Error('it gave no answer');
        // No model tool access. In particular, never apply Gemini's ADD_* tags here.
        return plainText(answer).replace(/\[ADD_[^\]]*\]/gi,'').trim() || 'I am unsure. Please ask another way.';
      };
      return await Promise.race([run(),aborted]);
    } catch (err) {
      if (token === session) {
        paused=Boolean(saved);enabled=false;
        await unload();
        render(`The on-device AI stopped: ${err.message}. It stays off until Try Again.`);
      }
      throw err;
    } finally {
      clearTimeout(timeout);
      if (token === session) { cancelAnswer=null;busy=false;render(); }
      if (!paused) setBusy(false);
    }
  }
  async function start(key) {
    if (!window.isSecureContext || !window.WebAssembly || !window.Worker || !window.caches) {
      render('Needs HTTPS, WebAssembly, workers and browser storage. Open this page in Safari or Chrome.');return;
    }
    const model=MODELS[key],controller=new AbortController();
    download=controller;render(`Downloading ${model.label}. Keep this page open.`,0);
    try {
      await navigator.storage?.persist?.().catch(() => false);
      const space=await navigator.storage?.estimate?.().catch(() => null);
      if (space?.quota && space.quota-space.usage < (model.mb+ENGINE_MB)*1e6) throw new Error('not enough free space for this page');
      const cache=await caches.open(ENGINE_CACHE);
      for (const file of ENGINE_FILES) {
        if (controller.signal.aborted) throw new DOMException('Stopped','AbortError');
        if (!await cache.match(asset(file))) {
          const response=await fetch(asset(file),{signal:controller.signal});
          if (!response.ok) throw new Error('could not download the AI engine');
          await cache.put(asset(file),response);
        }
      }
      if (controller.signal.aborted) throw new DOMException('Stopped','AbortError');
      const downloader=await createEngine();
      await downloader.modelManager.downloadModel(model.url,{
        signal:controller.signal,
        progressCallback:({loaded,total}) => {
          if (download === controller) render(`Downloading ${model.label}: ${Math.round(loaded/1e6)} of ${Math.round(total/1e6)} MB. Keep this page open.`,loaded/total);
        }
      });
      if (controller.signal.aborted) throw new DOMException('Stopped','AbortError');
      download=null;paused=false;enabled=true;setBusy(false);CynData.setRaw(OFF_KEY,'');setSaved(key);render();
    } catch (err) {
      download=null;
      render(controller.signal.aborted ? 'Download stopped.' : `Download failed: ${err.message}. Check your internet and try again.`);
    }
  }
  async function toggle() {
    if (download) return;
    if (enabled) {
      enabled=false;CynData.setRaw(OFF_KEY,'1');setBusy(false);
      const ending=unload();render();await ending;
    } else { enabled=true;paused=false;setBusy(false);CynData.setRaw(OFF_KEY,'');render(); }
  }
  async function remove() {
    if (!confirm('Delete the offline AI from this device? Your lists and facts stay.')) return;
    enabled=false;await unload();setBusy(false);
    try {
      for (const model of await (await createEngine()).modelManager.getModels({includeInvalid:true})) await model.remove();
      await caches.delete(ENGINE_CACHE);
      setSaved('');paused=false;CynData.setRaw(OFF_KEY,'');render();
    } catch (err) { render(`Could not delete it: ${err.message}`); }
  }
  function press() {
    if (download) return download.abort();
    if (paused) { paused=false;enabled=true;setBusy(false);CynData.setRaw(OFF_KEY,'');return render(); }
    return start(document.getElementById('device-ai-model').value);
  }
  function render(message,progress) {
    const el=id => document.getElementById(id);
    const picker=el('device-ai-model'),bar=el('device-ai-progress');
    picker.hidden=Boolean(saved || download);
    el('device-ai-main').hidden=Boolean(saved) && !paused && !download;
    el('device-ai-main').textContent=download ? 'Stop' : paused ? 'Try Again' : 'Download';
    el('device-ai-toggle').hidden=!saved || paused || Boolean(download);
    el('device-ai-toggle').textContent=enabled ? 'Turn Off / Stop Reply' : 'Enable On-device AI';
    el('device-ai-delete').hidden=Boolean(download);
    bar.hidden=!download;
    if (progress !== undefined) bar.value=progress;
    el('device-ai-status').textContent=message || (paused
      ? `The previous ${MODELS[saved].label} AI session stopped or was interrupted. It is off for now. Try again, or delete it and download Light.`
      : saved ? `${MODELS[saved].label} AI is saved on this device. ${enabled ? busy ? 'Thinking locally. Turn Off stops the reply.' : engine ? 'Enabled. Ready for another on-device reply.' : 'Enabled. The first answer loads it into memory.' : 'Off. Cached files stay until deleted.'}`
      : 'Off. Nothing downloaded. Choose a size, then Download. Best on Wi-Fi.');
    el('reply-engine').textContent=ready() ? 'Open chat: on-device · Lists, facts, timers & math: built-in' : download ? 'Downloading · Open chat: optional Gemini or built-in' : 'On-device AI off · Open chat: optional Gemini or built-in';
  }
  return {ready,ask,stopped:err => err?.message === STOPPED,press,remove,toggle,render};
})();

/* The model writes Markdown; the chat shows plain text. */
function plainText(text) { return text.replace(/\*\*|__|^#{1,6}\s+/gm,'').trimStart(); }

/* What the model sees: who it is, saved facts that share a word with the question, recent chat. */
function buildDeviceMessages(chats,facts,mood='') {
  const persona=typeof CynPersona !== 'undefined' ? CynPersona : require('./persona.js');
  const recent=[];
  let room=2400; // characters, to stay inside the model's 2048-token window
  for (const message of chats.filter(chat => !chat.greeting).slice(-8).reverse()) {
    const content=(message.role === 'ai' ? persona.withoutAside(persona.bare(message.text)) : message.text).slice(0,recent.length ? 500 : 2000);
    if (recent.length && content.length > room) break;
    room-=content.length;
    recent.unshift({role:message.role === 'ai' ? 'assistant' : 'user',content});
  }
  while (recent.length && recent[0].role !== 'user') recent.shift();
  const related=facts.slice(0,6).map(fact => `- ${fact.slice(0,200)}`);
  const system=[persona.smallInstruction,mood,related.length ? `The user told you about themselves:\n${related.join('\n')}` : ''].filter(Boolean).join('\n');
  const examples=persona.examples.flatMap(([user,assistant]) => [{role:'user',content:user},{role:'assistant',content:assistant}]);
  return [{role:'system',content:system},...examples,...recent];
}
if (typeof module !== 'undefined' && module.exports) module.exports={buildDeviceMessages,plainText};
