/* A small language model that runs on this device: no key, no server, no internet once saved.
   DeviceAI owns the engine (vendor/wllama), the model file and whether either is usable.
   Callers only need ready(), ask() and the three buttons in the Base panel. */
const DeviceAI=typeof document === "undefined" ? null : (() => {
  const MODELS={
    smart:{label:'Smart',mb:446,url:'https://huggingface.co/LiquidAI/LFM2-700M-GGUF/resolve/fd39e80d7a5ac61494ffff577e61bbbfddbd0d02/LFM2-700M-Q4_0.gguf'},
    light:{label:'Light',mb:219,url:'https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/657e078c94084481950a2d555a941481f715536b/LFM2.5-350M-Q4_0.gguf'}
  };
  const ENGINE_MB=17;
  const ENGINE_CACHE='cyn-engine-wllama-4.1.0'; // sw.js serves vendor/ from any cached copy
  const ENGINE_FILES=['vendor/wllama/wllama.js','vendor/wllama/wllama.wasm'];
  const SAVED_KEY='jarvis_device_ai',BUSY_KEY='jarvis_device_ai_busy';
  const asset=path => new URL(path,document.baseURI).href;

  let saved=CynData.getRaw(SAVED_KEY) || '';
  if (!MODELS[saved]) saved='';
  // Still marked busy from last time: the browser closed the page mid-answer, most likely for memory.
  let paused=Boolean(saved && CynData.getRaw(BUSY_KEY));
  let engine=null,loading=null,download=null;

  const ready=() => Boolean(saved) && !paused;
  const setSaved=key => { saved=key;CynData.setRaw(SAVED_KEY,key); };
  const setBusy=on => CynData.setRaw(BUSY_KEY,on ? '1' : '');
  // Leaving the page on purpose is not a crash.
  window.addEventListener('pagehide',() => setBusy(false));

  async function createEngine() {
    const {Wllama,LoggerWithoutDebug}=await import(asset(ENGINE_FILES[0]));
    const wasm=asset(ENGINE_FILES[1]);
    const created=new Wllama({default:wasm},{allowOffline:true,parallelDownloads:1,suppressNativeLog:true,logger:LoggerWithoutDebug});
    created.setCompat({wasm}); // Safari needs this build; using it everywhere keeps one 17 MB file
    return created;
  }
  async function savedModel(from,key) {
    return (await from.modelManager.getModels()).find(model => model.url === MODELS[key].url);
  }
  async function loadEngine() {
    const starting=await createEngine();
    const model=await savedModel(starting,saved);
    if (!model) { setSaved('');render('The browser cleared the saved AI. Download it again when you have internet.');throw new Error('the saved AI is gone'); }
    // CPU only: the phone's graphics path has not been tested on a real iPhone.
    await starting.loadModel(model,{n_ctx:2048,n_gpu_layers:0});
    engine=starting;
  }

  /* messages: [{role:'system'|'user'|'assistant',content}]. onText gets the whole answer so far. */
  async function ask(messages,onText) {
    setBusy(true);
    try {
      loading ||= loadEngine();
      try { await loading; } catch (err) { loading=null;throw err; }
      let answer='';
      const stream=await engine.createChatCompletion({messages,stream:true,max_tokens:300,temperature:0.3});
      for await (const chunk of stream) {
        const piece=chunk.choices?.[0]?.delta?.content;
        if (piece) { answer+=piece;onText(plainText(answer)); }
      }
      if (!answer.trim()) throw new Error('it gave no answer');
      return plainText(answer);
    } finally { setBusy(false); }
  }

  async function start(key) {
    const model=MODELS[key],controller=new AbortController();
    download=controller;render(`Downloading ${model.label}. Keep this page open.`,0);
    try {
      await navigator.storage?.persist?.().catch(() => false);
      const space=await navigator.storage?.estimate?.().catch(() => null);
      if (space?.quota && space.quota-space.usage < (model.mb+ENGINE_MB)*1e6) throw new Error('not enough free space for this page');
      const cache=await caches.open(ENGINE_CACHE);
      for (const file of ENGINE_FILES) if (!await cache.match(asset(file))) await cache.add(asset(file));
      if (controller.signal.aborted) throw new DOMException('Stopped','AbortError');
      const downloader=await createEngine();
      await downloader.modelManager.downloadModel(model.url,{
        signal:controller.signal,
        progressCallback:({loaded,total}) => { if (download === controller) render(`Downloading ${model.label}: ${Math.round(loaded/1e6)} of ${Math.round(total/1e6)} MB. Keep this page open.`,loaded/total); }
      });
      if (controller.signal.aborted) throw new DOMException('Stopped','AbortError');
      download=null;paused=false;setBusy(false);setSaved(key);render();
    } catch (err) {
      download=null;
      render(controller.signal.aborted ? 'Download stopped.' : `Download failed: ${err.message}. Check your internet and try again.`);
    }
  }
  async function remove() {
    if (!confirm('Delete the offline AI from this device? Your lists and facts stay.')) return;
    try {
      await engine?.exit();engine=null;loading=null;
      for (const model of await (await createEngine()).modelManager.getModels({includeInvalid:true})) await model.remove();
      await caches.delete(ENGINE_CACHE);
      setSaved('');paused=false;setBusy(false);render();
    } catch (err) { render(`Could not delete it: ${err.message}`); }
  }
  /* The main button: download, stop, or try again after a crash. */
  function press() {
    if (download) return download.abort();
    if (paused) { paused=false;setBusy(false);return render(); }
    start(document.getElementById('device-ai-model').value);
  }

  function render(message,progress) {
    const el=id => document.getElementById(id);
    const picker=el('device-ai-model'),bar=el('device-ai-progress');
    picker.hidden=Boolean(saved || download);
    el('device-ai-main').hidden=ready() && !download;
    el('device-ai-main').textContent=download ? 'Stop' : paused ? 'Try Again' : 'Download';
    el('device-ai-delete').hidden=!saved || Boolean(download);
    bar.hidden=!download;
    if (progress !== undefined) bar.value=progress;
    el('device-ai-status').textContent=message || (paused
      ? `The page closed while the ${MODELS[saved].label} AI was working, so it is off for now. Try again, or delete it and download Light.`
      : saved ? `${MODELS[saved].label} AI is saved on this device. Chat works with no internet; the first answer takes longer.`
      : 'Chat with Cyn with no internet and no key. Downloads once, best on Wi-Fi.');
  }
  return {ready,ask,press,remove,render};
})();

/* The model writes Markdown; the chat shows plain text. */
function plainText(text) { return text.replace(/\*\*|__|^#{1,6}\s+/gm,'').trimStart(); }

/* What the model sees: who it is, saved facts that share a word with the question, recent chat. */
function buildDeviceMessages(chats,facts,modeTitle) {
  const recent=[];
  let room=2400; // characters, to stay inside the model's 2048-token window
  for (const message of chats.slice(-8).reverse()) {
    const content=message.text.slice(0,recent.length ? 500 : 2000);
    if (recent.length && content.length > room) break;
    room-=content.length;
    recent.unshift({role:message.role === 'ai' ? 'assistant' : 'user',content});
  }
  while (recent.length && recent[0].role !== 'user') recent.shift();
  const related=facts.slice(0,6).map(fact => `- ${fact.slice(0,200)}`);
  const system=[
    `You are Cyn, a friendly assistant inside the user's dashboard, now in ${modeTitle}. Answer in a few short sentences. You are offline, so say so if asked for news, weather or anything live.`,
    related.length ? `The user told you about themselves:\n${related.join('\n')}` : ''
  ].filter(Boolean).join('\n');
  return [{role:'system',content:system},...recent];
}
if (typeof module !== 'undefined' && module.exports) module.exports={buildDeviceMessages,plainText};
