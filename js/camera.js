/* Base mode: a live camera feed in the space the Core settings leave.
   The camera starts only when he taps Start Camera, and stops when he leaves Base mode.
   Cyn can look at a live frame or at a photo taken with Take Photo. */
const CynCamera=(() => {
  const video=document.getElementById('camera-feed'),msg=document.getElementById('camera-msg');
  const toggleBtn=document.getElementById('camera-toggle'),flipBtn=document.getElementById('camera-flip'),shotBtn=document.getElementById('camera-shot');
  const OFF='Camera is off. Tap Start Camera for the live feed or to take a photo.';
  const LOOK=/\b(?:look at (?:this|that|me|it|the (?:camera|view|screen|room))|look here|take a (?:look|photo|picture|shot)|use the camera|check the camera|(?:what|anything) (?:do|can) you see|can you see|what(?:'s| is) (?:this|that|in front|in the (?:camera|view|room))|describe (?:this|what|the (?:view|camera|scene|photo|picture))|show me what you see|what am i (?:holding|showing))\b/i;
  const STANDALONE=/^(?:(?:hey|hi|ok|okay)[,\s]+)?(?:cyn[,\s]+)?(?:please )?look[.!?]*$/i;
  let stream=null,facing='environment',busy=0;

  function say(text) { msg.textContent=text;msg.hidden=!text; }
  function show() {
    const on=Boolean(stream);
    video.classList.toggle('live',on);
    toggleBtn.textContent=on ? 'Stop Camera' : 'Start Camera';
    flipBtn.hidden=!on;
    shotBtn.hidden=!on;
  }
  function release() {
    if (stream) for (const track of stream.getTracks()) track.stop();
    stream=null;
    video.srcObject=null;
  }
  function stop() {
    busy++;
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
  function flip() { if (!stream) return;facing=facing === 'environment' ? 'user' : 'environment';start(); }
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

  const panel=document.getElementById('panel-base');
  if (panel) new MutationObserver(() => { if (!panel.classList.contains('active')) stop(); }).observe(panel,{attributes:true,attributeFilter:['class']});
  window.addEventListener('pagehide',stop);
  show();say(OFF);
  return {toggle,flip,stop,shot,capture,asks,active:() => Boolean(stream)};
})();
