/* Voice GPS commands and a systems check: voice, mic, hearing, on-device AI and its level.
   Pure parsing and wording here, so both can be tested outside the browser. */
(function(root) {
  const clean=raw => String(raw || '').replace(/[\u2018\u2019]/g,"'").replace(/\s+/g,' ').trim()
    .replace(/^(?:(?:please|can you|could you|hey|jarvis|cyn)[,\s]+|(?:no|ok|okay|also|actually),?\s*)+/i,'');

  /* "Open GPS at 123 Main Street" gives the address; anything else gives null. */
  function gpsAddress(raw) {
    const text=clean(raw);
    const m=text.match(/^(?:open|launch|start|show|navigate|bring up|go to)\s+(?:the\s+|my\s+)?(?:gps|apple\s+maps|maps)\s+(?:at|to|for)\s+(.+)$/i);
    return m ? m[1].trim().replace(/^["'\u201c]+|["'\u201d]+$/g,'').trim() : null;
  }

  /* Is he asking whether her systems are running, and which AI level is in use? */
  function asksStatus(raw) {
    const text=clean(raw).replace(/[.!?]+$/,'').toLowerCase();
    if (!text) return false;
    const exact=[
      /^(?:check|run|show|give me|do)(?: me)?(?: a| the| your)? (?:(?:system|systems|status|diagnostics?)(?: (?:check|status|report))?|(?:system|systems) check)(?: please)?$/,
      /^(?:tell me|what(?:'s| is)) (?:the |your )?(?:system )?status(?: report)?$/,
      /^(?:system check|checkup|diagnostics?)$/,
      /^(?:how are your systems(?: running| doing)?|what are your systems|system status|status report|status)$/,
      /^(?:are|is)(?: all)?(?: your| the)? systems? (?:running|on|online|working|ok|okay|ready|up)$/,
      /^(?:is|are)(?: your| the)? (?:voice|microphone|mic|hearing|ears|on[\s-]?device ai|offline ai|ai|gemini|cloud ai)(?: (?:on|off|running|ready|working|up|down|enabled|disabled))?$/,
      /^(?:what|which)(?: ai)? (?:level|model|size|brain)(?: of (?:the |your )?(?:ai|on[\s-]?device ai|offline ai))? (?:are you|is it|is she|is cyn|is the ai)(?: currently)?(?: using| running| on)?$/,
      /^(?:what|which)(?: ai)? (?:level|model|size|brain)(?: of (?:the |your )?(?:ai|on[\s-]?device ai|offline ai))? (?:it|she|cyn|the ai) is(?: currently)? (?:using|running|on)$/,
      /^(?:what|which) ai are you(?: currently)?(?: using| running| on)?$/,
      /^are you (?:on|using) (?:light|smart|clever|genius)(?: ai)?$/
    ];
    if (exact.some(pattern => pattern.test(text))) return true;
    // Also catch longer wordings that clearly ask which AI level is in use.
    return text.length <= 70 && /^(?:what|which)\b/.test(text)
      && /\b(?:level|model|size|brain)\b/.test(text)
      && /\b(?:ai|on[\s-]?device|offline)\b/.test(text)
      && /\b(?:using|use|running|on|currently)\b/.test(text);
  }

  /* Is he asking for a full check of all her parts? */
  function asksDiagnostics(raw) {
    const text=clean(raw).replace(/[.!?]+$/,'').toLowerCase();
    if (!text) return false;
    const patterns=[
      /^(?:run|do|start|give me|show me|perform|take)(?: me)?(?: a| the| your)? (?:(?:full|quick|complete|self)[\s-]?)?diagnostics?(?: on (?:yourself|your systems?|the system))?(?: please)?$/,
      /^(?:run|do|start|take)(?: me)?(?: a| the| your)? (?:full|quick|complete|self)[\s-]?check(?: on (?:yourself|your systems?))?(?: please)?$/,
      /^diagnose (?:yourself|your systems?|the system)$/,
      /^(?:self[\s-]?)?diagnostics?$/,
      /^check yourself(?: for problems)?$/,
      /^test your systems?(?: please)?$/
    ];
    return patterns.some(pattern => pattern.test(text));
  }

  /* Full check: storage, saved data, internet, offline copy, voice, mic, hearing,
     on-device AI and cloud AI. Each line says OK or PROBLEM. */
  function diagnose(info={}) {
    const lines=[];
    lines.push(info.storageOk ? 'Storage: OK. Settings can be saved.' : 'Storage: PROBLEM. Settings cannot be saved.');
    lines.push(info.dataOk ? 'Saved data: OK.' : 'Saved data: PROBLEM. Saved lists and chats did not load.');
    lines.push(info.online === false ? 'Internet: offline.' : 'Internet: online.');
    lines.push(info.offlineReady ? 'Offline copy: OK. The browser can keep the app for offline use.' : 'Offline copy: PROBLEM. This browser cannot keep the app offline.');
    lines.push(info.voiceOwn ? 'Voice: OK (her own voice).' : info.voiceAvailable ? 'Voice: OK (device voice).' : 'Voice: PROBLEM. No voice is available.');
    lines.push(info.micOn ? 'Microphone: OK (mic is on).' : info.micApi ? 'Microphone: OK (mic is off).' : 'Microphone: PROBLEM. This browser gives no microphone.');
    lines.push(info.earsReady ? "Hearing: OK (Cyn's hearing)." : info.speechRecognition ? "Hearing: OK (browser speech recognition, so Cyn's hearing is off)." : 'Hearing: PROBLEM. No hearing is available.');
    const level=info.aiLabel ? ` Level: ${info.aiLabel}.` : '';
    if (info.aiDownloading) lines.push(`On-device AI: downloading.${level}`);
    else if (info.aiOn) lines.push(`On-device AI: OK (on).${level}`);
    else if (info.aiPaused) lines.push(`On-device AI: PROBLEM. It stopped and needs Try Again.${level}`);
    else if (info.aiSaved) lines.push(`On-device AI: off, but downloaded.${level}`);
    else lines.push('On-device AI: off. Nothing downloaded.');
    lines.push(info.cloudKey ? 'Cloud AI: OK (Gemini key saved).' : 'Cloud AI: off (no Gemini key). This is optional.');
    const problems=lines.filter(line => line.includes('PROBLEM')).length;
    const head=problems ? `Self diagnostics: ${problems} problem${problems === 1 ? '' : 's'} found.` : 'Self diagnostics: all checks OK.';
    return [head,...lines.map(line => `- ${line}`)].join('\n');
  }

  /* Plain, true lines from live values. Missing values mean off. */
  function describe(info={}) {
    const voice=info.voiceOwn ? 'Voice: on (her own voice).'
      : info.voiceAvailable ? 'Voice: on (device voice).'
      : 'Voice: off (this browser cannot speak).';
    const mic=info.micOn ? 'Mic: on.' : 'Mic: off.';
    const hearing=info.earsReady ? "Hearing: on (Cyn's hearing)."
      : info.speechRecognition ? 'Hearing: off (the browser writes speech down instead).'
      : 'Hearing: off (this browser cannot write speech down).';
    const level=info.aiLabel ? ` ${info.aiLabel}` : '';
    let ai;
    if (info.aiDownloading) ai=`On-device AI: downloading${level}.`;
    else if (info.aiOn) ai=`On-device AI: on. Level: ${info.aiLabel || 'unknown'}.`;
    else if (info.aiPaused) ai=`On-device AI: off. Saved level:${level}. It stopped and needs Try Again.`;
    else if (info.aiSaved) ai=`On-device AI: off. Saved level:${level}.`;
    else ai='On-device AI: off. Nothing downloaded.';
    const cloud=info.cloudKey ? 'Cloud AI: Gemini key saved.' : 'Cloud AI: off. No key saved.';
    return ['Systems check:',`- ${voice}`,`- ${mic}`,`- ${hearing}`,`- ${ai}`,`- ${cloud}`].join('\n');
  }

  /* Reads the real state of the page. */
  function report() {
    // Top-level consts are not properties of window, so test them by name.
    const ai=typeof DeviceAI !== 'undefined' && DeviceAI.status ? DeviceAI.status() : {};
    return describe({
      voiceOwn: typeof CynVoice !== 'undefined' && CynVoice.ready(),
      voiceAvailable: typeof window !== 'undefined' && 'speechSynthesis' in window,
      micOn: typeof micOn !== 'undefined' && Boolean(micOn),
      earsReady: typeof CynEars !== 'undefined' && CynEars.ready(),
      speechRecognition: typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
      aiSaved: Boolean(ai.saved),
      aiOn: Boolean(ai.on),
      aiPaused: Boolean(ai.paused),
      aiDownloading: Boolean(ai.downloading),
      aiLabel: ai.label || '',
      cloudKey: typeof apiKey !== 'undefined' && Boolean(apiKey)
    });
  }

  const api={gpsAddress,asksStatus,asksDiagnostics,diagnose,describe,report};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.CynSystems=api;
})(typeof window !== 'undefined' ? window : globalThis);
