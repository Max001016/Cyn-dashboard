/* Cyn's own voice: a one-time download per device, then it works offline with no key.
   The sounds are made in js/voice-worker.js, the download is js/download-box.js. Until it is downloaded, or if it ever fails,
   she speaks with the device's own voice (see speakText in js/app.js). */
const CynVoice=(() => {
  const asset=path => new URL(path,document.baseURI).href;
  const FILES={
    model:'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/onnx/model_quantized.onnx',
    wasm:asset('vendor/voice/ort-wasm-simd-threaded.wasm'),
    words:asset('vendor/voice/words.txt'),
    style:asset('vendor/voice/af_heart.bin'),
    engine:asset('vendor/voice/ort.wasm.min.mjs'),
    loader:asset('vendor/voice/ort-wasm-simd-threaded.mjs')
  };
  const SIZES={model:92361116,wasm:14848852,words:2640024,style:522240};
  const PAUSE_S=0.45; // her dead pause between sentences
  const HELLO='Small wave. Hello. This is my voice now.';
  let worker=null, loaded=false, talk=0, current=null, playing=[], nextAt=0;
  const box=makeDownloadBox({
    id:'cyn-voice',cache:'cyn-voice-1',key:'jarvis_cyn_voice',files:FILES,sizes:SIZES,live:() => loaded,
    say:{
      name:"Cyn's voice",her:'her voice',
      confirmDelete:"Delete Cyn's voice from this device? She will use this device's own voice.",
      none:'Not on this device yet. She uses the normal device voice for now.',
      stopped:"Cyn's voice did not start properly, so it is off. She uses this device's voice.",
      live:"Cyn's voice is on and ready.",saved:"Cyn's voice is saved on this device. It starts when you tap the text box."
    },
    onSaved() { pickVoice('');loadVoices();box.render();speakText(HELLO); },
    onGone() { stop();shutDown();loadVoices(); },
    onRetry() { speakText(HELLO); }
  });
  const {ready}=box;

  const START_WAIT_MS=90000;
  let startTimer=null;
  function shutDown() {
    clearTimeout(startTimer);
    worker?.terminate();worker=null;loaded=false;box.busy(false);
  }
  function failed(message) {
    const waiting=current;
    shutDown();current=null;
    box.broke(`Cyn's voice stopped: ${message}. She uses this device's voice until you tap Try Again.`);
    waiting?.instead();
  }
  /* Starting takes a few seconds, so it begins when he taps the text box, not when she answers. */
  function warm() {
    if (!ready() || worker) return;
    box.busy(true);
    worker=new Worker(asset('js/voice-worker.js'));
    const mine=worker;
    worker.onmessage=({data}) => {
      if (mine !== worker) return;
      if (data.type === 'ready') { clearTimeout(startTimer);loaded=true;box.busy(false);box.worked();box.render(); }
      else if (data.type === 'failed') failed(data.message);
      else if (data.id === talk && data.type === 'audio') play(data.audio,data.rate);
      else if (data.id === talk && data.type === 'done') { current=null;if (!playing.length) useSpeaker('voice',false); }
    };
    worker.onerror=event => { event.preventDefault?.();if (mine === worker) failed(event.message || 'it could not start'); };
    startTimer=setTimeout(() => { if (mine === worker) failed('it took too long to start'); },START_WAIT_MS);
    worker.postMessage({type:'load',files:FILES,cores:box.cores(4)});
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

  document.getElementById('chat-input').addEventListener('focus',warm);
  return {ready,warm,speak,stop,talking:() => Boolean(current) || playing.length > 0,press:box.press,remove:box.remove,render:box.render,check:box.check};
})();
