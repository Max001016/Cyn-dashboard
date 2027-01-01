/* Cyn's own voice: a one-time download per device, then it works offline with no key.
   The sounds are made in js/voice-worker.js. Until it is downloaded, or if it ever fails,
   she speaks with the device's own voice (see speakText in js/app.js). */
const CynVoice=(() => {
  const CACHE='cyn-voice-1',SAVED_KEY='jarvis_cyn_voice',BUSY_KEY='jarvis_cyn_voice_busy',TROUBLE_KEY='jarvis_cyn_voice_trouble';
  const asset=path => new URL(path,document.baseURI).href;
  const FILES={
    model:'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx',
    wasm:asset('vendor/voice/ort-wasm-simd-threaded.wasm'),
    words:asset('vendor/voice/words.txt'),
    style:asset('vendor/voice/af_heart.bin'),
    engine:asset('vendor/voice/ort.wasm.min.mjs'),
    loader:asset('vendor/voice/ort-wasm-simd-threaded.mjs')
  };
  const SIZES={model:92361116,wasm:14848852,words:2640024,style:522240}, TOTAL=Object.values(SIZES).reduce((sum,size) => sum+size,0);
  const PAUSE_S=0.45; // her dead pause between sentences
  const HELLO='Small wave. Hello. This is my voice now.';
  const el=id => document.getElementById(id);
  let saved=CynData.getRaw(SAVED_KEY) === '1', worker=null, loaded=false, download=null, talk=0, current=null, playing=[], nextAt=0;
  // Cut off while starting up: once, use one core. Twice in a row, leave it off until he says so.
  let trouble=Number(CynData.getRaw(TROUBLE_KEY)) || 0;
  const setTrouble=count => { trouble=count;CynData.setRaw(TROUBLE_KEY,count ? String(count) : ''); };
  if (saved && CynData.getRaw(BUSY_KEY)) { setTrouble(trouble+1);CynData.setRaw(BUSY_KEY,''); }
  const paused=() => trouble > 1;
  const ready=() => saved && !paused() && !download;

  const START_WAIT_MS=90000;
  let startTimer=null;
  function shutDown() {
    clearTimeout(startTimer);
    worker?.terminate();worker=null;loaded=false;CynData.setRaw(BUSY_KEY,'');
  }
  function failed(message) {
    const waiting=current;
    shutDown();setTrouble(2);current=null;
    render(`Cyn's voice stopped: ${message}. She uses this device's voice until you tap Try Again.`);
    waiting?.instead();
  }
  /* Starting takes a few seconds, so it begins when he taps the text box, not when she answers. */
  function warm() {
    if (!ready() || worker) return;
    CynData.setRaw(BUSY_KEY,'1');
    worker=new Worker(asset('js/voice-worker.js'));
    const mine=worker;
    worker.onmessage=({data}) => {
      if (mine !== worker) return;
      if (data.type === 'ready') { clearTimeout(startTimer);loaded=true;CynData.setRaw(BUSY_KEY,'');setTrouble(0);render(); }
      else if (data.type === 'failed') failed(data.message);
      else if (data.id === talk && data.type === 'audio') play(data.audio,data.rate);
      else if (data.id === talk && data.type === 'done') { current=null;if (!playing.length) useSpeaker('voice',false); }
    };
    worker.onerror=event => { event.preventDefault?.();if (mine === worker) failed(event.message || 'it could not start'); };
    startTimer=setTimeout(() => { if (mine === worker) failed('it took too long to start'); },START_WAIT_MS);
    worker.postMessage({type:'load',files:FILES,cores:trouble ? 1 : Math.min(4,CynDevices.cores())});
  }
  function play(samples,rate) {
    unlockSound();
    if (!audioCtx) return;
    useSpeaker('voice',true);
    const buffer=audioCtx.createBuffer(1,samples.length,rate),source=audioCtx.createBufferSource();
    buffer.copyToChannel(samples,0);
    source.buffer=buffer;source.connect(audioCtx.destination);SolverRing.listen(source);
    nextAt=Math.max(audioCtx.currentTime+0.04,nextAt);
    source.start(nextAt);nextAt+=buffer.duration+PAUSE_S;
    playing.push(source);
    source.onended=() => { playing=playing.filter(other => other !== source);if (!playing.length && !current) useSpeaker('voice',false); };
  }
  function stop() {
    talk++;current=null;nextAt=0;
    worker?.postMessage({type:'stop',id:talk});
    for (const source of playing.splice(0)) { source.onended=null;try { source.stop(); } catch (_) { /* already over */ } }
    useSpeaker('voice',false);
  }
  /* `instead` runs when her own voice cannot say it. */
  function speak(text,instead) {
    stop();warm();
    current={instead};
    worker.postMessage({type:'speak',id:talk,text});
  }

  async function save(name,cache,signal,progress) {
    if (await cache.match(FILES[name])) { progress(SIZES[name] || 0);return; }
    const response=await fetch(FILES[name],{signal});
    if (!response.ok || !response.body) throw new Error('a file did not arrive');
    const reader=response.body.getReader();let got=0,problem=null;
    const counted=new ReadableStream({
      async pull(out) {
        const {done,value}=await reader.read();
        if (done) { if (SIZES[name] && got !== SIZES[name]) out.error(problem=new Error('the download was cut short'));else out.close();return; }
        got+=value.byteLength;progress(value.byteLength);out.enqueue(value);
      },
      cancel:reason => reader.cancel(reason)
    });
    const type=name === 'engine' || name === 'loader' ? 'text/javascript' : name === 'wasm' ? 'application/wasm' : response.headers.get('Content-Type') || 'application/octet-stream';
    try { await cache.put(FILES[name],new Response(counted,{headers:{'Content-Type':type}})); }
    catch (err) { await cache.delete(FILES[name]);throw problem || err; }
  }
  async function start() {
    if (!window.isSecureContext || !window.caches || !window.Worker || !window.WebAssembly) { render('This browser cannot save her voice. Open the page in Safari or Chrome.');return; }
    unlockSound();
    const mine=download=new AbortController();let got=0;
    render('Starting the download. Keep this page open.',0);
    try {
      await navigator.storage?.persist?.().catch(() => false);
      const space=await navigator.storage?.estimate?.().catch(() => null);
      if (space?.quota && space.quota-space.usage < TOTAL) throw new Error('not enough free space for this page');
      const cache=await caches.open(CACHE);
      for (const name of Object.keys(FILES)) await save(name,cache,mine.signal,bytes => {
        got+=bytes;
        if (download === mine) render(`Downloading Cyn's voice: ${Math.round(got/1e6)} of ${Math.round(TOTAL/1e6)} MB. Keep this page open.`,got/TOTAL);
      });
      download=null;saved=true;CynData.setRaw(SAVED_KEY,'1');setTrouble(0);
      pickVoice('');loadVoices();render();
      speakText(HELLO);
    } catch (err) {
      download=null;
      render(mine.signal.aborted ? 'Download stopped.' : `Download failed: ${err.message}. Check your internet and try again.`);
    }
  }
  function press() {
    if (download) return download.abort();
    if (!saved) return start();
    if (paused()) { setTrouble(1);render();unlockSound();speakText(HELLO); }
  }
  async function remove() {
    if (!confirm("Delete Cyn's voice from this device? She will use this device's own voice.")) return;
    stop();shutDown();
    await caches.delete(CACHE);
    saved=false;CynData.setRaw(SAVED_KEY,'');setTrouble(0);loadVoices();render();
  }
  function render(message,progress) {
    const main=el('cyn-voice-main'),bar=el('cyn-voice-progress');
    main.hidden=saved && !paused() && !download;
    main.textContent=download ? 'Stop' : saved ? 'Try Again' : `Download Cyn's voice · ${Math.round(TOTAL/1e6)} MB`;
    el('cyn-voice-delete').hidden=!saved || Boolean(download);
    bar.hidden=!download;
    if (progress !== undefined) bar.value=progress;
    el('cyn-voice-brief').textContent=download ? `Downloading ${Math.round((bar.value || 0)*100)}%` : !saved ? 'Not downloaded' : paused() ? 'Stopped' : 'On';
    el('cyn-voice-status').textContent=message || (!saved ? 'Not on this device yet. She uses the normal device voice for now.'
      : paused() ? "Cyn's voice did not start properly, so it is off. She uses this device's voice."
      : loaded ? "Cyn's voice is on and ready." : "Cyn's voice is saved on this device. It starts when you tap the text box.");
  }
  // The browser may clear saved files when space is low.
  async function check() {
    if (!saved || !window.caches) return;
    const cache=await caches.open(CACHE),kept=await Promise.all(Object.values(FILES).map(url => cache.match(url)));
    if (kept.every(Boolean)) return;
    stop();shutDown();saved=false;CynData.setRaw(SAVED_KEY,'');loadVoices();
    render('The browser cleared her voice. Download it again when online.');
  }
  el('chat-input').addEventListener('focus',warm);
  return {ready,warm,speak,stop,press,remove,render,check};
})();
