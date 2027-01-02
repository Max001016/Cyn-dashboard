/* The microphone. Phones can drop a listening session without saying so, so nothing here waits
   forever: every session ends, the button goes back to normal, and the line below says why.
   The listening itself is Cyn's own hearing (js/cyn-hearing.js) once it is downloaded, else the browser's. */
const MIC_READY='HUD: READY · Natural intent matcher active · 4s silence buffer.';
const SEND_AFTER_MS=4000, SOONEST_MS=600, NO_SPEECH_MS=10000, STOP_MS=1000, WRITING_MS=20000, STUCK_START_MS=2500;
const MIC_ERRORS={
  'not-allowed':'This site is not allowed to use the mic. Allow Microphone for this site, then tap Mic again.',
  'service-not-allowed':'Speech recognition is off. Turn on Dictation in your keyboard settings, then tap Mic again.',
  'audio-capture':'The mic is busy or missing. Close other apps using it, then tap Mic again.',
  'hearing':'My hearing stopped. The mic uses this device\'s own for now. Tap Mic again.',
  'network':'Speech recognition could not connect. Check the internet, then tap Mic again.'
};
let micSession=null, micSendTimer=null, lastNoteAt=0;
function showMic(text,active) {
  const button=document.getElementById('mic-btn');
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
  document.getElementById('mic-status').textContent=text;
}
/* Forget the session first, so its late events are ignored, then shut the real one down. */
function closeMic(text=MIC_READY) {
  const session=micSession;
  micSession=null;
  clearTimeout(micSendTimer);micSendTimer=null;
  if (session) {
    clearTimeout(session.timer);
    try { session.recognition.abort(); } catch (_) { /* already closed */ }
  }
  showMic(text,false);
}
function sendHeard() {
  closeMic();
  if (!document.getElementById('chat-input').value.trim()) return;
  if (sending) showMic('HUD: Cyn is still answering. Your words are kept; tap Send when she is done.',false);
  else sendMessage();
}
function toggleVoice() {
  const SpeechRec=CynEars.ready() ? CynEars.Listening : window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) { alert("This browser cannot turn speech into words. Open Base and download Cyn's hearing, then tap Mic again."); return; }
  if (micSession) {
    // A second tap while it opens is a double tap, unless it has been stuck for a while.
    if (!micSession.live && Date.now()-micSession.openedAt < STUCK_START_MS) return;
    if (micSession.live) { finishListening(micSession); return; }
  }
  closeMic();
  openMic(SpeechRec,false);
}
/* Tapped off: give the phone a moment to hand over the last words, then close whatever it does. */
function finishListening(session) {
  if (session.stopping) { closeMic(); return; }
  session.stopping=true;
  clearTimeout(session.timer);clearTimeout(micSendTimer);
  if (session.recognition.pending) showMic('HUD: Writing down your last words...',true);
  session.timer=setTimeout(() => { if (micSession === session) stopped(session); },session.recognition.pending ? WRITING_MS : STOP_MS);
  try { session.recognition.stop(); } catch (_) { closeMic(); }
}
function stopped(session) {
  if (session.sendWhenDone) sendHeard(); else closeMic();
}
/* Send tapped while her hearing still writes the last words down: they go along. */
function sendAfterWriting() {
  const session=micSession;
  if (!session?.recognition.pending) return false;
  session.sendWhenDone=true;
  if (!session.stopping) finishListening(session);
  return true;
}
function openMic(SpeechRec,isRetry) {
  // Her voice and the mic share the phone's audio; she stops talking first.
  stopTalking();
  const recognition=new SpeechRec();
  const session=micSession={recognition,live:false,stopping:false,heard:'',error:'',openedAt:Date.now(),timer:null};
  const current=() => micSession === session;
  useSpeaker('mic',false); // a ringing alarm must not keep the mic closed
  recognition.continuous=true;
  recognition.interimResults=true;
  recognition.lang='en-US';
  recognition.onstart=() => {
    if (!current()) return;
    session.live=true;
    showMic('HUD: LISTENING... take your time.',true);
    session.timer=setTimeout(() => { if (current()) closeMic('HUD: I did not hear anything. Tap Mic to try again.'); },NO_SPEECH_MS);
  };
  recognition.onresult=event => {
    if (!current()) return;
    clearTimeout(session.timer);clearTimeout(micSendTimer);
    session.heard=CynHearing.tidy(CynHearing.joinHeard(Array.from(event.results,result => result[0].transcript)));
    document.getElementById('chat-input').value=session.heard;
    SolverRing.heard();
    if (session.stopping) { if (!event.more) session.timer=setTimeout(() => { if (current()) stopped(session); },STOP_MS); }
    else if (!event.more) {
      // Her hearing needs a moment to write. That moment counts as part of the pause.
      micSendTimer=setTimeout(sendHeard,Math.max(SOONEST_MS,SEND_AFTER_MS-(event.quietMs || 0)));
      if (event.quietMs) showMic('HUD: Got it. Sending in a moment, or keep talking.',true);
    }
  };
  // Only her own hearing reports these two: he goes on talking, and she writes at a pause.
  recognition.onspeaking=() => {
    if (!current()) return;
    clearTimeout(session.timer);clearTimeout(micSendTimer);micSendTimer=null;
    if (performance.now()-lastNoteAt > 300) { lastNoteAt=performance.now();SolverRing.heard();showMic('HUD: LISTENING... take your time.',true); }
  };
  recognition.onwriting=() => { if (current() && !session.stopping) showMic('HUD: Writing that down...',true); };
  recognition.onerror=event => { session.error=event.error; };
  recognition.onend=() => {
    if (!current()) return;
    clearTimeout(session.timer);
    micSession=null;
    if (session.stopping && MIC_ERRORS[session.error]) closeMic(`HUD: ${MIC_ERRORS[session.error]}`);
    else if (session.stopping) stopped(session);
    // The phone may close the mic at a pause. What it heard is still sent when the pause is over.
    else if (session.heard && micSendTimer) showMic('HUD: Sending in a moment. Tap the text box to edit first.',false);
    else if (MIC_ERRORS[session.error]) closeMic(`HUD: ${MIC_ERRORS[session.error]}`);
    else if (!isRetry && session.error !== 'no-speech') {
      micSession={...session,live:false,openedAt:Date.now()};
      const waiting=micSession;
      waiting.timer=setTimeout(() => { if (micSession === waiting) openMic(SpeechRec,true); },300);
      showMic('HUD: Opening the mic...',true);
    } else closeMic(session.error === 'no-speech' ? 'HUD: I did not hear anything. Tap Mic to try again.' : 'HUD: The mic closed by itself. Tap Mic to try again.');
  };
  showMic('HUD: Opening the mic...',true);
  try { recognition.start(); } catch (_) { closeMic('HUD: The mic did not open. Tap Mic to try again.'); }
}
/* Touching the text box means "let me edit": stop listening and do not send by itself.
   Words still being written down arrive first, unless he starts typing. */
['pointerdown','focus','input'].forEach(type => document.getElementById('chat-input').addEventListener(type,() => {
  if (type !== 'input' && micSession?.recognition.pending) { micSession.sendWhenDone=false;if (!micSession.stopping) finishListening(micSession); }
  else if (micSession || micSendTimer) closeMic();
}));
document.addEventListener('visibilitychange',() => { if (document.hidden && (micSession || micSendTimer)) closeMic(); });
