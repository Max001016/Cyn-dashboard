/* Connects the GPS voice command and the systems check to the page after commands.js and systems.js.
   Kept separate so the local command order is not changed in commands.js. */
(function(root) {
  if (typeof CynSystems === 'undefined' || typeof handleLocalCommand !== 'function') return;

  const AI_LABELS={light:'Light',smart:'Smart',clever:'Clever',genius:'Genius'};
  function aiInfo() {
    const raw=typeof CynData !== 'undefined' ? CynData : null;
    const key=raw ? raw.getRaw('jarvis_device_ai') || '' : '';
    const saved=Boolean(AI_LABELS[key]);
    return {
      saved,
      label:AI_LABELS[key] || '',
      paused:saved && Boolean(raw.getRaw('jarvis_device_ai_busy')),
      on:typeof DeviceAI !== 'undefined' && DeviceAI.ready()
    };
  }
  /* Reads the real state of the page. Top-level consts are tested by name, not on window. */
  function report() {
    const ai=aiInfo();
    return CynSystems.describe({
      voiceOwn: typeof CynVoice !== 'undefined' && CynVoice.ready(),
      voiceAvailable: typeof window !== 'undefined' && 'speechSynthesis' in window,
      micOn: typeof micOn !== 'undefined' && Boolean(micOn),
      earsReady: typeof CynEars !== 'undefined' && CynEars.ready(),
      speechRecognition: typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
      aiSaved: ai.saved,
      aiOn: ai.on,
      aiPaused: ai.paused,
      aiLabel: ai.label,
      cloudKey: typeof apiKey !== 'undefined' && Boolean(apiKey)
    });
  }
  CynSystems.report=report;

  /* Fills the Planning GPS bar and opens Apple Maps. Voice can be blocked as a pop-up,
     so a blocked new tab falls back to this tab. */
  function openGps(address) {
    const input=typeof document !== 'undefined' && document.getElementById('map-query');
    if (input) input.value=address;
    const url=`https://maps.apple.com/?q=${encodeURIComponent(address)}`;
    let opened=null;
    try { opened=root.open ? root.open(url,'_blank') : null; } catch (_) { opened=null; }
    if (opened) return true;
    try { root.location.href=url; return true; } catch (_) { return false; }
  }

  /* Runs before the other local commands, so GPS and the systems check work with any AI. */
  const base=handleLocalCommand;
  handleLocalCommand=function(text) {
    const gps=CynSystems.gpsAddress(text);
    if (gps) return openGps(gps) ? `Opening GPS at ${gps}.` : `I could not open GPS at ${gps}. Tap Open GPS in Planning.`;
    if (CynSystems.asksStatus(text)) return report();
    return base(text);
  };
})(window);
