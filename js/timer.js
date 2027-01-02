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
/* Without this an iPhone on silent plays nothing. Given back when nobody uses it, so music and the
   mic work again. Never while the mic is open: it would close the mic. */
const speakerUsers=new Set();
function useSpeaker(who,on) {
  if (on) speakerUsers.add(who); else speakerUsers.delete(who);
  try { if (navigator.audioSession) navigator.audioSession.type=speakerUsers.size && !micSession ? 'playback' : 'auto'; } catch (_) { /* older browser */ }
}
/* The timer's alarm: about five seconds of chimes. Any tap or key stops it. If the phone keeps the
   sound locked (the page slept meanwhile), it waits and rings on the next tap. */
let alarm=null, alarmEndedAt=0;
function stopAlarm() {
  if (!alarm) return;
  for (const chime of alarm.chimes) { chime.onended=null;try { chime.stop(); } catch (_) { /* already over */ } }
  alarm=null;alarmEndedAt=Date.now();useSpeaker('timer',false);
}
function ringAlarm() {
  stopAlarm();
  herTurn();
  const mine=alarm={chimes:[],startedAt:0};
  useSpeaker('timer',true);
  unlockSound();
  waitForSound(mine);
}
function waitForSound(mine) {
  if (!audioCtx) return;
  const ring=() => { if (alarm === mine && !mine.startedAt && audioCtx.state === 'running') playChimes(mine); };
  if (audioCtx.state === 'running') ring(); else audioCtx.resume().then(ring,() => {});
}
function playChimes(mine) {
  mine.startedAt=Date.now();
  try {
    for (let round=0;round<5;round++) [[0,880],[0.16,1175],[0.32,1568]].forEach(([delay,pitch]) => {
      const at=audioCtx.currentTime+0.05+round+delay,osc=audioCtx.createOscillator(),gain=audioCtx.createGain();
      osc.type='triangle';osc.frequency.value=pitch;
      gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(0.6,at+0.01);gain.gain.exponentialRampToValueAtTime(0.01,at+0.3);
      osc.connect(gain);gain.connect(audioCtx.destination);
      osc.start(at);osc.stop(at+0.32);mine.chimes.push(osc);
    });
    mine.chimes.at(-1).onended=() => { if (alarm === mine) stopAlarm(); };
  } catch (_) { stopAlarm(); /* A blocked speaker must not break the visual timer. */ }
}
['pointerup','touchend','keydown'].forEach(type => document.addEventListener(type,() => {
  if (!alarm) return;
  if (!alarm.startedAt) waitForSound(alarm);
  else if (Date.now()-alarm.startedAt > 700) stopAlarm(); // not the tap that just let it ring
},true));
/* A phone that locks itself freezes this page, and then nothing can ring or listen. */
let awake=null;
const needsScreen=() => Boolean(restDeadline) && restDeadline-Date.now() <= 3600000 || micNeedsScreen();
async function keepAwake() {
  if (awake || document.hidden || !needsScreen()) return;
  try {
    const lock=await navigator.wakeLock?.request('screen');
    if (!lock) return;
    if (!needsScreen() || awake) { lock.release();return; }
    awake=lock;lock.addEventListener?.('release',() => { if (awake === lock) awake=null; });
  } catch (_) { /* not allowed, for example in low power mode */ }
}
function letSleep() { if (needsScreen()) return;const lock=awake;awake=null;lock?.release().catch(() => {}); }
function updateRestTimer() {
  const remaining=Math.max(0,Math.ceil((restDeadline-Date.now())/1000));
  document.getElementById('timer-display').textContent=String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0');
  if (!remaining) { stopRestTimer(); ringAlarm(); CynMoods.say(CynPersona.timerDone,true); }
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
  keepAwake();
}
function stopRestTimer() {
  clearInterval(restInterval);restInterval=null;restDeadline=0;
  stopAlarm();letSleep();
  if (CynData.getRaw(TIMER_KEY)) CynData.setRaw(TIMER_KEY,'');
  document.getElementById('timer-display').textContent='00:00';
}
document.addEventListener('visibilitychange',() => { if (restDeadline) { updateRestTimer();keepAwake(); } });
/* Safari can reload the page while a timer runs. Carry on, or say it ended a moment ago. */
function resumeRestTimer() {
  const deadline=Number(CynData.getRaw(TIMER_KEY));
  if (!deadline) return;
  const left=deadline-Date.now();
  if (left > 86400000 || left < -3600000) { CynData.setRaw(TIMER_KEY,'');return; }
  runTimerUntil(deadline);
}
