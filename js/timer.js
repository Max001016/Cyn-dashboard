/* Deadline-based timers catch up after a backgrounded phone tab wakes. */
const TIMER_KEY='jarvis_timer_until';
let restInterval=null, restDeadline=0, audioCtx=null;
/* Phones keep sound locked until it is started inside a tap, so this runs on the tap itself;
   the beep comes later, on its own. */
function unlockSound() {
  try {
    const Audio=window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audioCtx) audioCtx=new Audio();
    if (audioCtx.state !== 'running') audioCtx.resume().catch(() => {});
  } catch (_) { /* no sound on this device */ }
}
function playRestBeep() {
  try {
    unlockSound();
    if (!audioCtx) return;
    [0,0.22].forEach(delay => {
      const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();
      osc.frequency.setValueAtTime(880,audioCtx.currentTime+delay);
      gain.gain.setValueAtTime(0.25,audioCtx.currentTime+delay);
      osc.connect(gain);gain.connect(audioCtx.destination);
      osc.start(audioCtx.currentTime+delay);osc.stop(audioCtx.currentTime+delay+0.15);
    });
  } catch (_) { /* A blocked speaker must not break the visual timer. */ }
}
function updateRestTimer() {
  const remaining=Math.max(0,Math.ceil((restDeadline-Date.now())/1000));
  document.getElementById('timer-display').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
  if (!remaining) { stopRestTimer(); playRestBeep(); CynMoods.say(CynPersona.timerDone,true); }
}
function startRestTimer(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 86400) return;
  stopRestTimer();
  unlockSound();
  runTimerUntil(Date.now()+Math.round(seconds)*1000);
}
function runTimerUntil(deadline) {
  restDeadline=deadline;
  CynData.setRaw(TIMER_KEY,String(deadline));
  updateRestTimer();
  restInterval=setInterval(updateRestTimer,200);
}
function stopRestTimer() {
  clearInterval(restInterval);restInterval=null;restDeadline=0;
  if (CynData.getRaw(TIMER_KEY)) CynData.setRaw(TIMER_KEY,'');
  document.getElementById('timer-display').textContent='00:00';
}
document.addEventListener('visibilitychange',() => { if (restDeadline) updateRestTimer(); });
/* Safari can reload the page while a timer runs. Carry on, or say it ended a moment ago. */
function resumeRestTimer() {
  const deadline=Number(CynData.getRaw(TIMER_KEY));
  if (!deadline) return;
  const left=deadline-Date.now();
  if (left > 86400000 || left < -3600000) { CynData.setRaw(TIMER_KEY,'');return; }
  runTimerUntil(deadline);
}
