/* Base mode: a live camera feed in the space the Core settings leave.
   The camera starts only when he taps Start Camera, and stops when he leaves Base mode.
   Cyn can look at a live frame or at a photo taken with Take Photo.
   Auto Watch checks the live view by itself and speaks only when it sees something new. */
const CynCamera=(() => {
  const video=document.getElementById('camera-feed'),msg=document.getElementById('camera-msg');
  const toggleBtn=document.getElementById('camera-toggle'),flipBtn=document.getElementById('camera-flip'),shotBtn=document.getElementById('camera-shot'),watchBtn=document.getElementById('camera-watch');
  const OFF='Camera is off. Tap Start Camera for the live feed or to take a photo.';
  const WATCH_MS=12000,KEYS='Auto Watch needs a Gemini API key. Save one in Core, then tap Auto Watch.';
  const LOOK=/\b(?:look at (?:this|that|me|it|the (?:camera|view|screen|room))|look here|take a (?:look|photo|picture|shot)|use the camera|check the camera|(?:what|anything) (?:do|can) you see|can you see|what(?:'s| is) (?:this|that|in front|in the (?:camera|view|room))|describe (?:this|what|the (?:view|camera|scene|photo|picture))|show me what you see|what am i (?:holding|showing))\b/i;
  const STANDALONE=/^(?:(?:hey|hi|ok|okay)[,\s]+)?(?:cyn[,\s]+)?(?:please )?look[.!?]*$/i;
  let stream=null,facing='environment',busy=0,msgTimer=null;

  function say(text) { clearTimeout(msgTimer);msg.textContent=text;msg.hidden=!text; }
  function note(text,ms) { say(text);msgTimer=setTimeout(() => { if (msg.textContent === text) say(''); },ms); }
  function show() {
    const on=Boolean(stream);
    video.classList.toggle('live',on);
    toggleBtn.textContent=on ? 'Stop Camera' : 'Start Camera';
    flipBtn.hidden=!on;
    shotBtn.hidden=!on;
    watchBtn.hidden=!on;
    watchBtn.textContent=watching ? 'Stop Watch' : 'Auto Watch';
  }
  function release() {
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream=null;
    video.srcObject=null;
  }
  function stop() {
    busy++;
    stopWatch();
    release();
    toggleBtn.disabled=false;
    say(OFF);show();
  }
  function trouble(error) {
    const name=error?.name || '';
    if (name === 'NotAllowedError' || name === 'SecurityError') say('Camera permission is off. Allow the camera for this site, then tap Start Camera.');
    else if (name === 'NotFoundError' || name === 'OverconstrainedError') say('No camera was found on this device.');
    else if (name === 'NotReadableError') say('The camera is busy in another app. Close that app, then tap Start Camera.');
    else say('The camera could not start. Tap Start Camera to try again.');
  }
  async function start() {
    const mine=++busy;
    release();
    const devices=globalThis.navigator?.mediaDevices;
    if (!devices?.getUserMedia) { say('This browser cannot show a camera feed.');show();return; }
    toggleBtn.disabled=true;
    say('Starting the camera...');
    try {
      const next=await devices.getUserMedia({video:{facingMode:{ideal:facing}},audio:false});
      if (mine !== busy) { for (const track of next.getTracks()) track.stop();return; }
      stream=next;
      video.srcObject=next;
      await video.play().catch(() => {});
      if (mine !== busy) { release();show();return; }
      say('');
    } catch (error) {
      if (mine === busy) { release();trouble(error); }
    }
    if (mine === busy) { toggleBtn.disabled=false;show(); }
  }
  function toggle() { if (stream) stop();else start(); }
  function flip() { if (!stream) return;facing=facing === 'environment' ? 'user' : 'environment';previous='';start(); }
  /* One live frame as a JPEG, small enough to send. Null when the camera is not live yet. */
  function capture() {
    if (!stream || video.readyState < 2 || !video.videoWidth) return null;
    const scale=Math.min(1,1024/Math.max(video.videoWidth,video.videoHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
    canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
    const url=canvas.toDataURL('image/jpeg',0.8);
    return url.startsWith('data:image/jpeg;base64,') ? {mimeType:'image/jpeg',data:url.split(',')[1]} : null;
  }
  function shot() {
    const image=capture();
    if (!image) { say('Start the camera, then take the photo.');return; }
    if (typeof sendCameraPhoto === 'function') sendCameraPhoto(image);
  }
  function asks(text) { const clean=String(text || '').trim();return STANDALONE.test(clean) || LOOK.test(clean); }

  /* Auto Watch: one frame every few seconds goes to Gemini for a quick comparison.
     The first frame is the baseline. Later frames speak only when something new appears. */
  let watching=false,watchTimer=null,watchBusy=false,previous='',watchRun=0,watchFails=0;
  function stopWatch() {
    watching=false;previous='';watchFails=0;watchRun++;
    watchBusy=false;
    clearInterval(watchTimer);watchTimer=null;
    if (watchBtn) watchBtn.textContent='Auto Watch';
  }
  function startWatch() {
    if (!stream) return;
    if (typeof apiKey === 'undefined' || !String(apiKey || '').trim()) { note(KEYS,5000);return; }
    watching=true;previous='';watchFails=0;watchRun++;
    clearInterval(watchTimer);
    watchTimer=setInterval(tick,WATCH_MS);
    if (watchBtn) watchBtn.textContent='Stop Watch';
    note('Watching the view. Cyn will tell you when something new appears.',4000);
    tick();
  }
  /* Auto Watch: one live frame goes to Gemini to compare with the last view.
     The image is used for this check only and never enters the saved state. */
  async function watchFrame(image,previous) {
    if (!String(apiKey || '').trim()) return {error:'gemini-key'};
    const controller=new AbortController(),timeout=setTimeout(() => controller.abort(),30000);
    const rule=previous
      ? `Last view: ${previous}\nLook at the new camera frame. If something clearly new or different appeared (a person, animal, object or action), answer in one short sentence that starts with "NEW: ". If nothing important changed, answer exactly "SAME".`
      : 'Describe the camera view in one short sentence. Start it with "VIEW: ".';
    try {
      const response=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent?key=${encodeURIComponent(apiKey.trim())}`,{
        method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({
          systemInstruction:{parts:[{text:'You watch a live camera for a user. Be brief and factual. Do not give advice.'}]},
          contents:[{role:'user',parts:[{text:rule},{inlineData:image}]}]
        })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data=await response.json();
      const answer=data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim() || '';
      if (!answer) throw new Error('No text response returned');
      if (!previous) return {kind:'baseline',text:answer.replace(/^VIEW:\s*/i,'')};
      if (/^SAME\b/i.test(answer)) return {kind:'same'};
      const text=answer.replace(/^NEW:\s*/i,'').trim();
      return text ? {kind:'new',text} : {kind:'same'};
    } catch (err) {
      return {error:err.name === 'AbortError' ? 'timeout' : err.message};
    } finally { clearTimeout(timeout); }
  }
  function announceCameraSighting(text) { appendReply(`I see something new: ${text}`); }
  async function tick() {
    if (!watching || watchBusy || !stream || document.hidden) return;
    if (typeof sending !== 'undefined' && sending) return; // wait for a chat reply
    const image=capture();
    if (!image) return;
    const run=watchRun;
    watchBusy=true;
    try {
      const result=await watchFrame(image,previous);
      if (run !== watchRun || !watching) return;
      if (result?.error) {
        watchFails++;
        if (watchFails >= 3) { stopWatch();note('Auto Watch stopped because the AI check failed. Tap Auto Watch to try again.',5000); }
        return;
      }
      watchFails=0;
      if (result?.kind === 'baseline') { previous=result.text;return; }
      if (result?.kind === 'new' && result.text) { previous=result.text;announceCameraSighting(result.text); }
    } catch (_) { /* a failed check must not stop the watch */ }
    finally { if (run === watchRun) watchBusy=false; }
  }
  function watch() { if (watching) stopWatch();else startWatch(); }

  const panel=document.getElementById('panel-base');
  if (panel) new MutationObserver(() => { if (!panel.classList.contains('active')) stop(); }).observe(panel,{attributes:true,attributeFilter:['class']});
  window.addEventListener('pagehide',stop);
  show();say(OFF);
  return {toggle,flip,stop,shot,capture,asks,watch,tick,active:() => Boolean(stream),watching:() => watching};
})();
