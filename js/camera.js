/* Base mode: a live camera feed in the space the Core settings leave.
   The camera starts only when he taps Start Camera, and stops when he leaves Base mode. */
const CynCamera=(() => {
  const video=document.getElementById('camera-feed'),msg=document.getElementById('camera-msg');
  const toggleBtn=document.getElementById('camera-toggle'),flipBtn=document.getElementById('camera-flip');
  const OFF='Camera is off. Tap Start Camera for the live feed.';
  let stream=null,facing='environment',busy=0;

  function say(text) { msg.textContent=text;msg.hidden=!text; }
  function show() {
    const on=Boolean(stream);
    video.classList.toggle('live',on);
    toggleBtn.textContent=on ? 'Stop Camera' : 'Start Camera';
    flipBtn.hidden=!on;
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

  const panel=document.getElementById('panel-base');
  if (panel) new MutationObserver(() => { if (!panel.classList.contains('active')) stop(); }).observe(panel,{attributes:true,attributeFilter:['class']});
  window.addEventListener('pagehide',stop);
  show();say(OFF);
  return {toggle,flip,stop,active:() => Boolean(stream)};
})();
