    function initUI() {
      applyTheme();
      showAutoMode();
      updateModeBackground(state.mode);
      renderChats();
      renderList('tasks', 'task-list');
      renderList('materials', 'mat-list');
      renderWatchlist();
      renderBooks();
      renderTrainingLogs();
      renderOfflineIndex();
      DeviceAI.render();
      loadVoices();
      CynVoice.render();
      CynEars.render();
    }
    state.books = CynFiling.repairBooks(state.books);
    // Old broken titles ("Title into my already have watched list") become the real title and stage.
    // The older single-list repair runs first; it also fixes titles that already hold an add verb.
    const repairedShows = CynFiling.repairShows(repairWatchlist(state.watchlist));
    if (JSON.stringify(repairedShows) !== JSON.stringify(state.watchlist)) { state.watchlist = repairedShows; saveState(); }
    CynDevices.show();
    setUpBoxes();
    initUI();
    CynMoods.start();
    resumeRestTimer();
    CynVoice.check();
    CynEars.check();

    showStorageWarnings();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
        const urls = [...Object.values(MODE_BACKGROUNDS), ...Object.keys(ACTION_GROUPS).flatMap(getActionFrames)];
        reg.active?.postMessage({type: 'save-images', urls: [...new Set(urls)]});
      }).catch(() => { document.getElementById('storage-status').textContent = 'Offline installation unavailable; saved lists still work on this device.'; });
    }
