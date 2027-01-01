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
    initUI();

    showStorageWarnings();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
        const urls = [...Object.values(MODE_BACKGROUNDS), ...Object.values(ACTION_GROUPS).flat().map(resolveFramePath)];
        reg.active?.postMessage({type: 'save-images', urls: [...new Set(urls)]});
      }).catch(() => { document.getElementById('storage-status').textContent = 'Offline installation unavailable; saved lists still work on this device.'; });
    }
