    function initUI() {
      applyTheme();
      updateModeBackground(state.mode);
      renderChats();
      renderList('tasks', 'task-list');
      renderList('materials', 'mat-list');
      renderWatchlist();
      renderBooks();
      renderTrainingLogs();
      renderOfflineIndex();
      DeviceAI.render();
    }
    const repaired = repairWatchlist(state.watchlist);
    if (JSON.stringify(repaired) !== JSON.stringify(state.watchlist)) { state.watchlist = repaired; saveState(); }
    initUI();
    CynMoods.start();

    showStorageWarnings();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
        const urls = [...Object.values(MODE_BACKGROUNDS), ...Object.keys(ACTION_GROUPS).flatMap(getActionFrames)];
        reg.active?.postMessage({type: 'save-images', urls: [...new Set(urls)]});
      }).catch(() => { document.getElementById('storage-status').textContent = 'Offline installation unavailable; saved lists still work on this device.'; });
    }
