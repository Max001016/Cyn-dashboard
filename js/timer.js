/* Deadline-based timers catch up after a backgrounded phone tab wakes. */
let restInterval=null, restDeadline=0, audioCtx=null;
function playRestBeep() {
  try {
    const Audio=window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audioCtx) audioCtx=new Audio();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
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
  if (!remaining) { stopRestTimer(); playRestBeep(); }
}
function startRestTimer(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 86400) return;
  stopRestTimer();
  restDeadline=Date.now()+Math.round(seconds)*1000;
  updateRestTimer();
  restInterval=setInterval(updateRestTimer,200);
}
function stopRestTimer() {
  clearInterval(restInterval);restInterval=null;restDeadline=0;
  document.getElementById('timer-display').textContent='00:00';
}
document.addEventListener('visibilitychange',() => { if (restDeadline) updateRestTimer(); });
