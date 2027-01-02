/* Cyn's hearing: a one-time download per device that writes down what he says, with no key.
   His voice never leaves the device. The writing is done in js/hearing-worker.js.
   `Listening` answers to the same calls as the browser's own SpeechRecognition, so js/voice.js
   can use either one. Until this is downloaded, or if it ever fails, the browser's own is used. */
const CynEars=(() => {
  const asset=path => new URL(path,document.baseURI).href;
  const MODEL='https://huggingface.co/onnx-community/whisper-base.en/resolve/51eefc0af78b103839eda9e7e4f4186acc6517fe/';
  const FILES={
    decoder:`${MODEL}onnx/decoder_model_merged_quantized.onnx`,
    encoder:`${MODEL}onnx/encoder_model_quantized.onnx`,
    words:`${MODEL}vocab.json`,
    wasm:asset('vendor/voice/ort-wasm-simd-threaded.wasm'),
    engine:asset('vendor/voice/ort.wasm.min.mjs'),
    loader:asset('vendor/voice/ort-wasm-simd-threaded.mjs')
  };
  const SIZES={decoder:53692803,encoder:23201320,words:999186,wasm:14848852};
  /* Words to expect, as Whisper's own numbers: "Hey Cyn. Good girl, Cyn. Add it to my watch list. Put it in
     my already watched list. Set a timer, please. What time is it? Add milk to my shopping list too." */
  const EXPECT=[14690,31040,13,4599,2576,11,31040,13,3060,340,284,616,2342,1351,13,5930,340,287,616,1541,7342,1351,13,5345,257,19781,11,3387,13,1867,640,318,340,30,3060,7545,284,616,9735,1351,1165,13];
  const PAUSE_S=1.2, BEFORE_S=0.5, NEW_PART_S=18, LONGEST_S=28, START_WAIT_MS=60000;
  const box=makeDownloadBox({
    id:'cyn-hearing',cache:'cyn-hearing-1',key:'jarvis_cyn_hearing',files:FILES,sizes:SIZES,live:() => false,
    say:{
      name:"Cyn's hearing",her:'her hearing',
      confirmDelete:"Delete Cyn's hearing from this device? The mic will use this device's own speech recognition.",
      none:"Not on this device yet. The mic uses this device's own speech recognition.",
      stopped:"Cyn's hearing did not work properly, so it is off. The mic uses this device's own speech recognition.",
      live:'',saved:"Cyn's hearing is on. Tap Mic and talk."
    },
    onSaved() { box.render(); },
    onGone() { letGo();if (micSession?.recognition instanceof Listening) closeMic(); },
    onRetry() {}
  });

  /* The open microphone is kept between two of his messages, while she thinks: Safari asks for
     permission again when nothing recorded for a while. She gives it back before she talks. */
  let spare=null;
  const working=stream => Boolean(stream?.getTracks().length) && stream.getTracks().every(track => track.readyState === 'live');
  function letGo() { spare?.getTracks().forEach(track => { track.onended=null;track.stop(); });spare=null; }

  class Listening {
    pieces=[]; length=0; clock=0; lastLoudAt=0;
    spoke=false; talking=false; fresh=false;   // fresh: words he said that were not handed over for writing yet
    texts=[]; part=0; asked=0; jobs=new Map(); // jobs being written: number -> part
    isLoud=CynHearing.spotter();

    async start() {
      box.busy(true);
      this.worker=new Worker(asset('js/hearing-worker.js'));
      this.worker.onmessage=({data}) => {
        if (data.type === 'ready') { clearTimeout(this.startTimer); }
        else if (data.type === 'failed') this.broke(data.message);
        else this.written(data.id,data.text);
      };
      this.worker.onerror=event => { event.preventDefault?.();this.broke(event.message || 'it could not start'); };
      this.startTimer=setTimeout(() => this.broke('it took too long to start'),START_WAIT_MS);
      this.worker.postMessage({type:'load',files:FILES,cores:box.cores(4)});
      try {
        unlockSound();
        if (!working(spare)) letGo();
        const kept=spare;spare=null;
        const stream=kept || await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
        if (this.over) { stream.getTracks().forEach(track => track.stop());return; }
        this.stream=stream;
        await audioCtx.audioWorklet.addModule(asset('js/mic-tap.js'));
        if (this.over) return;
        unlockSound(); // opening the mic can pause the sound system
        this.rate=audioCtx.sampleRate;
        this.source=audioCtx.createMediaStreamSource(stream);
        this.tap=new AudioWorkletNode(audioCtx,'mic-tap');
        this.tap.port.onmessage=({data}) => this.take(data);
        // The tap itself is silent; some browsers only run what leads to the speaker.
        this.source.connect(this.tap);this.tap.connect(audioCtx.destination);
        stream.getTracks().forEach(track => { track.onended=() => this.stop(); }); // a phone call took the mic
        this.onstart?.();
      } catch (err) { this.fail(err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'not-allowed' : 'audio-capture'); }
    }
    /* Each bit of sound, about 20 a second. Time is counted in sound, so a slow page cannot cut him off. */
    take(piece) {
      if (this.over || this.stopping) return;
      this.pieces.push(piece);this.length+=piece.length;
      this.clock+=piece.length/this.rate;
      if (this.isLoud(piece)) {
        if (!this.talking) {
          // A long talk is written in parts, so a new part starts after a pause.
          if (this.spoke && this.seconds() > NEW_PART_S) this.nextPart();
          this.worker.postMessage({type:'forget',id:++this.asked});
          for (const [id,part] of this.jobs) if (part === this.part) this.jobs.delete(id);
          this.talking=true;
        }
        this.spoke=this.fresh=true;this.lastLoudAt=this.clock;
        this.onspeaking?.();
      } else if (!this.spoke) {
        this.trim();
      } else if (this.talking && this.clock-this.lastLoudAt > PAUSE_S) { this.talking=false;this.write(this.seconds() > NEW_PART_S); }
      if (this.seconds() > LONGEST_S) this.cut();
    }
    seconds() { return this.length/this.rate; }
    /* Before he speaks, only the last half second is kept, so the first word is whole. */
    trim() { while (this.seconds()-this.pieces[0].length/this.rate > BEFORE_S) this.length-=this.pieces.shift().length; }
    nextPart() { this.part++;this.trim(); }
    /* Half a minute without a pause is the most she can take in at once: split at the quietest spot near the end. */
    cut() {
      const loudness=piece => piece.reduce((sum,value) => sum+value*value,0),near=Math.ceil(4*this.rate/this.pieces[0].length);
      let at=this.pieces.length-1;
      for (let i=at-1;i>this.pieces.length-near;i--) if (loudness(this.pieces[i]) < loudness(this.pieces[at])) at=i;
      const rest=this.pieces.splice(at),size=pieces => pieces.reduce((sum,piece) => sum+piece.length,0);
      this.length=size(this.pieces);this.write(true);
      this.part++;this.pieces=rest;this.length=size(rest);this.fresh=this.talking;
    }
    /* All of this part so far goes again after each pause: whole sentences are understood better than bits. */
    write(keep) {
      const all=new Float32Array(this.length);let at=0;
      for (const piece of this.pieces) { all.set(piece,at);at+=piece.length; }
      const samples=CynHearing.resample(all,this.rate);
      this.fresh=false;
      this.jobs.set(++this.asked,this.part);
      this.worker.postMessage({type:'hear',id:this.asked,keep,samples,names:EXPECT},[samples.buffer]);
      this.onwriting?.();
    }
    written(id,text) {
      if (this.over || !this.jobs.has(id)) return;
      box.worked();
      this.texts[this.jobs.get(id)]=text;this.jobs.delete(id);
      const said=this.texts.filter(Boolean).join(' ');
      if (said) this.onresult?.({results:[[{transcript:said}]],quietMs:(this.clock-this.lastLoudAt)*1000,more:this.pending});
      else if (!this.talking) { this.spoke=false; } // a cough or a door, not words
      if (this.stopping && !this.jobs.size) this.end();
    }
    get pending() { return this.fresh || this.jobs.size > 0; }
    /* Tapped off: the microphone closes now, the last words are still written down. */
    stop() {
      if (this.over || this.stopping) return;
      this.stopping=true;this.closeMicrophone();
      if (this.fresh) this.write(true);
      if (!this.jobs.size) this.end();
    }
    abort() { if (!this.over) this.release(); }
    fail(error) { if (!this.over) { this.onerror?.({error});this.end(); } }
    broke(message) {
      if (this.over) return;
      this.fail('hearing');
      box.broke(`Cyn's hearing stopped: ${message}. The mic uses this device's own until you tap Try Again.`);
    }
    end() { this.release();this.onend?.(); }
    closeMicrophone() {
      if (this.tap) this.tap.port.onmessage=null;
      this.source?.disconnect();this.tap?.disconnect();
      if (this.keep && working(this.stream)) { letGo();spare=this.stream;spare.getTracks().forEach(track => { track.onended=null; }); }
      else this.stream?.getTracks().forEach(track => { track.onended=null;track.stop(); });
      this.stream=null;
    }
    /* The worker is closed after every talk. It starts again in about a second, and a phone needs the room. */
    release() {
      this.over=true;clearTimeout(this.startTimer);
      this.closeMicrophone();this.worker?.terminate();this.pieces=[];box.busy(false);
    }
  }
  return {ready:box.ready,Listening,letGo,press:box.press,remove:box.remove,render:box.render,check:box.check};
})();
