    function applyTheme() {
      document.body.classList.remove(...THEMES.map(t => t.id));
      const night = state.mode === 'night' || CynMoods.dimmed();
      document.body.classList.toggle('night-mode', night);
      const t = THEMES[themeIdx % THEMES.length];
      document.body.classList.add(t.id);
      if (!night) {
        document.getElementById('theme-btn').textContent = `Theme: ${t.label}`;
      } else {
        document.getElementById('theme-btn').textContent = 'Theme: Night';
      }
    }

    function cycleTheme() {
      themeIdx = (themeIdx + 1) % THEMES.length;
      CynData.setRaw('jarvis_theme_idx', String(themeIdx));
      CynMoods.lightsOn();
      if (state.mode === 'night') setMode('base');
      applyTheme();
    }

    let apiKey = CynData.getRaw('jarvis_api_key') || '';
    const apiKeyInput = document.getElementById('api-key-input');
    if (apiKeyInput && apiKey) apiKeyInput.value = apiKey;

    /* The boxes in Base start folded. Which ones he left open is remembered on this device. */
    const BOXES_KEY = 'jarvis_open_boxes';
    function setUpBoxes() {
      const boxes = [...document.querySelectorAll('details.fold')], open = (CynData.getRaw(BOXES_KEY) || '').split(',');
      boxes.forEach(box => {
        box.open = open.includes(box.dataset.box);
        box.addEventListener('toggle', () => CynData.setRaw(BOXES_KEY, boxes.filter(one => one.open).map(one => one.dataset.box).join(',')));
      });
      showKeyBrief();
    }
    function showKeyBrief() {
      document.getElementById('api-key-brief').textContent = apiKey ? 'Key saved' : 'No key';
    }

    function saveApiKey() {
      apiKey = document.getElementById('api-key-input').value.trim();
      CynData.setRaw('jarvis_api_key', apiKey);
      showKeyBrief();
      alert('API key saved locally on this device.');
    }

    function getRandomCue(mode) {
      const list = MODE_CUES[mode] || MODE_CUES.base;
      return list[Math.floor(Math.random() * list.length)];
    }

    function setMode(mode, btn) {
      state.mode = mode;
      CynMoods.modeChosen(mode);
      applyTheme();
      document.getElementById('mode-title').textContent = MODE_TITLES[mode] || 'Base Mode';

      const buttons = document.querySelectorAll('#mode-bar button');
      buttons.forEach(b => b.classList.remove('active'));
      if (btn) {
        btn.classList.add('active');
      } else {
        const idx = MODE_ORDER.indexOf(mode);
        if (buttons[idx]) buttons[idx].classList.add('active');
      }

      document.querySelectorAll('.mode-panel').forEach(p => p.classList.remove('active'));
      const targetPanel = document.getElementById('panel-' + mode);
      if (targetPanel) targetPanel.classList.add('active');
      updateModeBackground(mode); // last: it measures the page as this mode leaves it
    }

    function toggleAutoMode() {
      state.autoMode = !state.autoMode;
      CynData.setRaw('jarvis_auto_switch', state.autoMode ? '' : 'off');
      showAutoMode();
    }
    function showAutoMode() {
      const btn = document.getElementById('auto-mode-btn');
      btn.classList.toggle('active', state.autoMode);
      btn.textContent = `Auto-Switch: ${state.autoMode ? 'ON' : 'OFF'}`;
    }

    function autoDetectMode(text) {
      if (!state.autoMode) return;
      const target = explicitTarget(normalizeText(text));
      if (target) setMode(target === 'books' || target === 'watchlist' ? 'library' : target);
      else {
        const m = normalizeText(text).match(/^(?:switch to |open |use )?(base|night|planning|engineering|library|martial arts|index)(?: mode)?$/i);
        if (m) setMode(m[1].toLowerCase() === 'martial arts' ? 'martialArts' : m[1].toLowerCase());
      }
    }

    /* Planning Templates */
    function runPlanningTemplate(type) {
      const cue = getRandomCue('planning');
      let reply = '';
      if (type === 'mit') {
        reply = `${cue} Top 3 Non-Negotiable MITs:\n1. [ ]\n2. [ ]\n3. [ ]\nTip: Keep the rest of the day light until these three are done.`;
      } else if (type === 'morning') {
        reply = `${cue} Morning Check-In:\n• Energy level (1–5):\n• Hard deadlines today:\n• Top 1 outcome for today:\n• Water & movement planned?`;
      } else if (type === 'evening') {
        reply = `${cue} Evening Shutdown Review:\n• Completed today:\n• Rollover to tomorrow:\n• One win:\n• Prep gear & workspace for tomorrow.`;
      } else if (type === 'next2h') {
        const list = state.tasks.slice(0, 3).map((t, i) => `${i + 1}. ${t}`).join('\n') || 'No tasks queued yet.';
        reply = `${cue} Next 2 Hours Focus:\n${list}`;
      }
      appendReply(reply);
    }

    function copyTasksMarkdown() {
      const md = state.tasks.length
        ? state.tasks.map(t => `- [ ] ${t}`).join('\n')
        : '- [ ] (No tasks yet)';
      if (navigator.clipboard) navigator.clipboard.writeText(md).catch(() => {});
      appendReply(`Markdown checklist ready:\n${md}`);
    }

    /* 3-Stage Watchlist + Book Page Tracker */
    const WATCH_STAGES = ['To Watch', 'Going to Watch', 'Have Watched'];

    function addWatchlistEntry(titleOverride, stageOverride) {
      const input = document.getElementById('watch-input');
      const select = document.getElementById('watch-stage-select');
      const title = (titleOverride !== undefined ? titleOverride : input.value).trim();
      const stage = stageOverride || (select ? select.value : 'To Watch');
      if (!title) return;

      const existing = state.watchlist.find(w => w.title.toLowerCase() === title.toLowerCase());
      if (existing) {
        existing.stage = stage;
      } else {
        state.watchlist.unshift({ title, stage });
      }
      if (titleOverride === undefined && input) input.value = '';
      saveState();
      renderWatchlist();
    }

    function cycleWatchStage(index) {
      const item = state.watchlist[index];
      if (!item) return;
      const nextIdx = (WATCH_STAGES.indexOf(item.stage) + 1) % WATCH_STAGES.length;
      item.stage = WATCH_STAGES[nextIdx];
      saveState();
      renderWatchlist();
    }

    function renderWatchlist() {
      const ul = document.getElementById('watch-list');
      if (!ul) return;
      ul.innerHTML = '';
      state.watchlist.forEach((item, i) => {
        const li = document.createElement('li');
        const left = document.createElement('span');
        left.textContent = item.title;
        const right = document.createElement('span');
        right.style.display = 'flex';
        right.style.gap = '6px';
        right.style.alignItems = 'center';

        const badge = document.createElement('button');
        badge.className = 'badge';
        badge.textContent = item.stage;
        badge.title = 'Tap to move stage';
        badge.setAttribute('aria-label', `Change stage for ${item.title}: ${item.stage}`);
        badge.onclick = () => cycleWatchStage(i);

        const delBtn = document.createElement('button');
        delBtn.textContent = '✕';
        delBtn.setAttribute('aria-label', 'Delete this saved item');
        delBtn.onclick = () => {
          state.watchlist.splice(i, 1);
          saveState();
          renderWatchlist();
        };

        right.appendChild(badge);
        right.appendChild(delBtn);
        li.appendChild(left);
        li.appendChild(right);
        ul.appendChild(li);
      });
    }

    function addOrUpdateBook(titleOverride, pageOverride, totalOverride) {
      const tIn = document.getElementById('book-title-input');
      const pIn = document.getElementById('book-page-input');
      const totIn = document.getElementById('book-total-input');

      const title = (titleOverride !== undefined ? titleOverride : tIn.value).trim();
      const page = Number(pageOverride !== undefined ? pageOverride : titleOverride !== undefined ? NaN : pIn.value);
      const totalRaw = Number(totalOverride !== undefined ? totalOverride : titleOverride !== undefined ? NaN : totIn.value);
      if (!title) return;

      const existing = state.books.find(b => b.title.toLowerCase() === title.toLowerCase());
      if (existing) {
        if (Number.isFinite(page) && page >= 0) existing.page = Math.floor(page);
        if (Number.isFinite(totalRaw) && totalRaw > 0) existing.total = Math.floor(totalRaw);
      } else {
        state.books.unshift({
          title,
          page: Math.max(0, Number.isFinite(page) ? Math.floor(page) : 0),
          total: Number.isFinite(totalRaw) && totalRaw > 0 ? Math.floor(totalRaw) : 0
        });
      }

      if (titleOverride === undefined) {
        tIn.value = '';
        pIn.value = '';
        totIn.value = '';
      }
      saveState();
      renderBooks();
    }

    function renderBooks() {
      const ul = document.getElementById('book-list');
      if (!ul) return;
      ul.innerHTML = '';
      state.books.forEach((b, i) => {
        const li = document.createElement('li');
        li.style.flexDirection = 'column';
        li.style.alignItems = 'stretch';

        const top = document.createElement('div');
        top.style.display = 'flex';
        top.style.justifyContent = 'space-between';
        top.style.alignItems = 'center';

        const pct = b.total > 0 ? Math.min(100, Math.round((b.page / b.total) * 100)) : null;
        const left = document.createElement('span');
        left.textContent = b.total > 0
          ? `${b.title} — p.${b.page}/${b.total} (${pct}%)`
          : `${b.title} — p.${b.page}`;

        const delBtn = document.createElement('button');
        delBtn.textContent = '✕';
        delBtn.setAttribute('aria-label', 'Delete this saved item');
        delBtn.onclick = () => {
          state.books.splice(i, 1);
          saveState();
          renderBooks();
        };

        top.appendChild(left);
        top.appendChild(delBtn);
        li.appendChild(top);

        if (pct !== null) {
          const bar = document.createElement('div');
          bar.className = 'progress-bar';
          const fill = document.createElement('div');
          fill.className = 'progress-fill';
          fill.style.width = pct + '%';
          bar.appendChild(fill);
          li.appendChild(bar);
        }

        ul.appendChild(li);
      });
    }

    function renderOfflineIndex() {
      const q = (document.getElementById('index-search')?.value || '').toLowerCase().trim();
      const sec = document.getElementById('index-section')?.value || 'all';
      const ul = document.getElementById('index-list');
      if (!ul) return;
      ul.innerHTML = '';

      OFFLINE_INDEX_ITEMS
        .filter(item => (sec === 'all' || item.sec === sec) && (!q || item.text.toLowerCase().includes(q) || item.sec.toLowerCase().includes(q) || (item.tags || []).some(t => t.includes(q))))
        .forEach(item => {
          const li = document.createElement('li');
          li.className = 'index-item';
          const span = document.createElement('span');
          span.textContent = item.text;
          const badge = document.createElement('span');
          badge.className = 'badge';
          badge.textContent = item.sec;
          li.appendChild(span);
          li.appendChild(badge);
          li.onclick = () => {
            document.getElementById('chat-input').value = item.text;
            document.getElementById('chat-input').focus();
          };
          ul.appendChild(li);
        });
    }

    function linkRow(links) {
      const row = document.createElement('div');
      row.className = 'msg-links';
      links.forEach(({ label, url }) => {
        const link = document.createElement('a');
        link.textContent = label;
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        row.appendChild(link);
      });
      return row;
    }

    function renderChats() {
      const box = document.getElementById('chat-box');
      box.innerHTML = '';
      state.chats.forEach(m => {
        const div = document.createElement('div');
        div.className = 'msg ' + m.role;
        div.textContent = m.text;
        if (m.links?.length) div.appendChild(linkRow(m.links));
        box.appendChild(div);
      });
      box.scrollTop = box.scrollHeight;
    }

    /* '' means her own pick. Otherwise the voice he chose, kept by name because the list moves around. */
    let chosenVoice = CynData.getRaw('jarvis_voice') || '';
    function currentVoice() {
      const voices = speechSynthesis.getVoices();
      return voices.find(v => v.voiceURI === chosenVoice) || CynPersona.pickVoice(voices);
    }
    function pickVoice(uri) {
      chosenVoice = uri;
      CynData.setRaw('jarvis_voice', uri);
    }
    function loadVoices() {
      const select = document.getElementById('voice-select');
      const voices = window.speechSynthesis?.getVoices() || [], own = CynPersona.pickVoice(voices);
      const label = CynVoice.ready() ? 'Cyn (her own voice)' : own ? `Cyn (${own.name})` : 'Cyn';
      const options = [new Option(label, '')];
      voices.forEach(v => options.push(new Option(`${v.name} (${v.lang})`, v.voiceURI)));
      select.replaceChildren(...options);
      select.value = voices.some(v => v.voiceURI === chosenVoice) ? chosenVoice : '';
    }
    if ('speechSynthesis' in window) {
      speechSynthesis.onvoiceschanged = loadVoices;
    }

    /* An iPhone stays silent until the first words start inside a tap. The AI answers later than that,
       so the first tap on Send says one silent word. */
    let voiceReady = false;
    function unlockVoice() {
      CynVoice.warm();
      if (voiceReady || !('speechSynthesis' in window)) return;
      voiceReady = true;
      try {
        const silent = new SpeechSynthesisUtterance(' ');
        silent.volume = 0;
        speechSynthesis.speak(silent);
      } catch (_) { /* no voice on this device */ }
    }

    function stopTalking() {
      CynVoice.stop();
      SolverRing.deviceVoice(false);
      try { window.speechSynthesis?.cancel(); } catch (_) { /* no voice on this device */ }
    }
    /* Her own voice when it is on this device and he did not pick another one. */
    function speakText(text) {
      const words = (text || '').trim();
      if (!words) return;
      stopTalking();
      if (CynVoice.ready() && !chosenVoice) CynVoice.speak(words, () => speakWithDevice(words));
      else speakWithDevice(words);
    }
    function speakWithDevice(cleanFull) {
      if (!('speechSynthesis' in window)) return;

      const selectedVoice = currentVoice();

      const sentences = cleanFull.match(/[^.!?]+[.!?]*\s*/g) || [cleanFull];
      sentences.forEach((chunk) => {
        const clean = chunk.trim();
        if (!clean) return;
        const utter = new SpeechSynthesisUtterance(clean);
        if (selectedVoice) { utter.voice = selectedVoice; utter.lang = selectedVoice.lang; }
        else utter.lang = 'en-US';
        utter.pitch = CynPersona.voice.pitch;
        utter.rate = CynPersona.voice.rate;
        utter.onstart = () => SolverRing.deviceVoice(true);
        utter.onboundary = () => SolverRing.deviceWord();
        try { speechSynthesis.speak(utter); } catch (_) {}
      });
    }

    function addItem(key, inputId, listId) {
      const input = document.getElementById(inputId);
      const val = input.value.trim();
      if (!val) return;
      state[key].unshift(val);
      input.value = '';
      saveState();
      renderList(key, listId);
    }

    function deleteItem(key, index, listId) {
      state[key].splice(index, 1);
      saveState();
      renderList(key, listId);
    }

    function renderList(key, listId) {
      const ul = document.getElementById(listId);
      if (!ul) return;
      ul.innerHTML = '';
      state[key].forEach((text, i) => {
        const li = document.createElement('li');
        const span = document.createElement('span');
        span.textContent = text;
        const delBtn = document.createElement('button');
        delBtn.textContent = '✕';
        delBtn.setAttribute('aria-label', 'Delete this saved item');
        delBtn.onclick = () => deleteItem(key, i, listId);
        li.appendChild(span);
        li.appendChild(delBtn);
        ul.appendChild(li);
      });
    }

    function openMaps() {
      const q = document.getElementById('map-query').value.trim();
      if (q) window.open(`https://maps.apple.com/?q=${encodeURIComponent(q)}`, '_blank');
    }

    function addTrainingLog() {
      const drill = document.getElementById('ma-drill').value.trim();
      if (!drill) return;
      const sets = Number(document.getElementById('ma-sets').value || 1);
      const reps = Number(document.getElementById('ma-reps').value || 1);
      if (![sets,reps].every(n => Number.isInteger(n) && n > 0)) {
        alert('Sets and reps must be positive whole numbers.'); return;
      }
      state.maLogs.unshift({
        date: new Date().toLocaleDateString(),
        drill,
        sets,
        reps,
        notes: document.getElementById('ma-notes').value.trim()
      });
      ['ma-drill', 'ma-sets', 'ma-reps', 'ma-notes'].forEach(id => document.getElementById(id).value = '');
      saveState();
      renderTrainingLogs();
    }

    function renderTrainingLogs() {
      const ul = document.getElementById('ma-log-list');
      if (!ul) return;
      ul.innerHTML = '';
      state.maLogs.forEach((e, i) => {
        const li = document.createElement('li');
        const span = document.createElement('span');
        span.textContent = `${e.date}: ${e.drill} (${e.sets}×${e.reps})${e.notes ? ' — ' + e.notes : ''}`;
        const delBtn = document.createElement('button');
        delBtn.textContent = '✕';
        delBtn.setAttribute('aria-label', 'Delete this saved item');
        delBtn.onclick = () => {
          state.maLogs.splice(i, 1);
          saveState();
          renderTrainingLogs();
        };
        li.appendChild(span);
        li.appendChild(delBtn);
        ul.appendChild(li);
      });
    }
