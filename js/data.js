/* Versionless jarvis_* compatibility boundary. Validation precedes every import write. */
(function (root) {
  const keys = {chats:'jarvis_chats',tasks:'jarvis_tasks',materials:'jarvis_materials',watchlist:'jarvis_watchlist',books:'jarvis_books',maLogs:'jarvis_ma_logs',facts:'jarvis_facts'};
  const stages = ['To Watch','Going to Watch','Have Watched'];
  const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const text = x => typeof x === 'string' && x.trim().length > 0;
  const number = x => (typeof x === 'number' || typeof x === 'string' && x.trim() !== '') && Number.isFinite(Number(x)) && Number(x) >= 0;
  /* Links under a reply. A backup file can hold anything, so only ordinary web addresses are kept. */
  function links(value) {
    const safe = (Array.isArray(value) ? value : []).filter(x => object(x) && text(x.label) && typeof x.url === 'string' && /^https?:\/\//i.test(x.url)).slice(0,4).map(x => ({label:x.label.slice(0,120),url:x.url}));
    return safe.length ? {links:safe} : {};
  }
  function normalize(name, value) {
    if (!Array.isArray(value)) throw new Error(`${name} must be a list`);
    return value.map(x => {
      if (name === 'tasks' || name === 'materials') {
        if (!text(x)) throw new Error(`${name} contains an invalid item`);
        return x;
      }
      if (name === 'watchlist') {
        if (text(x)) return {title:x,stage:stages[0]};
        if (!object(x) || !text(x.title) || x.stage !== undefined && !stages.includes(x.stage)) throw new Error('Invalid watchlist entry');
        return {...x, stage:x.stage || stages[0]};
      }
      if (!object(x)) throw new Error(`Invalid ${name} entry`);
      if (name === 'chats' && !(['user','ai'].includes(x.role) && typeof x.text === 'string')) throw new Error('Invalid chat message');
      if (name === 'facts' && !text(x.text)) throw new Error('Invalid remembered fact');
      if (name === 'books') {
        if (!text(x.title) || !number(x.page ?? 0) || !number(x.total ?? 0)) throw new Error('Invalid book progress');
        return {...x, page:Math.floor(Number(x.page || 0)), total:Math.floor(Number(x.total || 0))};
      }
      if (name === 'maLogs' && !(text(x.drill) && text(x.date) && number(x.sets) && number(x.reps) && (x.notes === undefined || typeof x.notes === 'string'))) throw new Error('Invalid training log');
      // Do not retain unexpected binary attachments from backups.
      if (name === 'chats') return {role:x.role,text:x.text,...(x.cloud === true ? {cloud:true,...(typeof x.cloudText === 'string' ? {cloudText:x.cloudText} : {})} : {}),...(x.role === 'ai' && x.greeting === true ? {greeting:true} : {}),...links(x.links)};
      return {...x};
    });
  }
  function validateBackup(data) {
    if (!object(data)) throw new Error('Backup must be a JSON object');
    const patch = {};
    for (const name of Object.keys(keys)) if (Object.hasOwn(data,name)) patch[name] = normalize(name,data[name]);
    if (!Object.keys(patch).length) throw new Error('No dashboard memory found in this backup');
    return patch;
  }
  const warnings = [];
  function getRaw(key) {
    try { return root.localStorage.getItem(key); }
    catch (_) { warnings.push('Browser storage is unavailable. Changes cannot be saved.'); return null; }
  }
  function setRaw(key,value) {
    try { root.localStorage.setItem(key,value); return true; }
    catch (_) { warnings.push('Could not save: browser storage is unavailable or full. Export a backup now.'); return false; }
  }
  function load() {
    const result = {};
    for (const [name,key] of Object.entries(keys)) {
      const raw = getRaw(key);
      try { result[name] = raw === null ? [] : normalize(name,JSON.parse(raw)); }
      catch (_) {
        result[name] = [];
        // Keep the original, even after a later save, so it can be recovered.
        if (getRaw(key+'_recovery') === null) setRaw(key+'_recovery',raw);
        warnings.push(`Could not read ${name}. Original data kept under ${key}_recovery; other lists are safe.`);
      }
    }
    return result;
  }
  function persist(patch) {
    const previous = {};
    const changed = [];
    try {
      for (const [name,value] of Object.entries(patch)) {
        if (!keys[name]) continue;
        const key = keys[name];
        previous[key] = root.localStorage.getItem(key);
        root.localStorage.setItem(key,JSON.stringify(value));
        changed.push(key);
      }
      return true;
    } catch (_) {
      for (const key of changed.reverse()) {
        try { if (previous[key] === null) root.localStorage.removeItem(key); else root.localStorage.setItem(key,previous[key]); } catch (_) { /* show failure below */ }
      }
      warnings.push('Could not save: browser storage is unavailable or full. Export a backup now.');
      return false;
    }
  }
  const api = {keys,normalize,validateBackup,load,persist,getRaw,setRaw,warnings};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CynData = api;
})(typeof window !== 'undefined' ? window : globalThis);

if (typeof window !== 'undefined') {
  var state = {mode:'base',autoMode:CynData.getRaw('jarvis_auto_switch') !== 'off',...CynData.load()};
  var themeIdx = Number(CynData.getRaw('jarvis_theme_idx') || 0);
  if (!Number.isInteger(themeIdx) || themeIdx < 0) themeIdx = 0;
  var THEMES = [{id:'theme-drone',label:'Drone Yellow'},{id:'theme-cyan',label:'Cyan'},{id:'theme-violet',label:'Violet'},
    {id:'theme-red',label:'Red'},{id:'theme-dark-red',label:'Dark Red'},{id:'theme-neon-red',label:'Neon Red'}]; // his pick is saved as a place in this list: only add at the end
  function showStorageWarnings() {
    document.getElementById('storage-status').textContent = [...new Set(CynData.warnings)].join(' ');
  }
  function saveState() {
    const ok = CynData.persist(state);
    showStorageWarnings();
    return ok;
  }
  function resetMemory() {
    if (typeof sending !== 'undefined' && sending) { alert('Wait for the current reply before clearing memory.'); return; }
    if (!confirm('Clear all chats, tasks, materials, watchlist, books, training logs and remembered facts? Export a backup first if you want to keep them.')) return;
    const cleared = Object.fromEntries(Object.keys(CynData.keys).map(k => [k,[]]));
    if (!CynData.persist(cleared)) { showStorageWarnings(); return; }
    Object.assign(state,cleared);
    for (const key of Object.values(CynData.keys)) {
      try { localStorage.removeItem(key+'_recovery'); } catch (_) { /* Main memory was cleared; warn on the next failed save. */ }
    }
    stopRestTimer();
    initUI();
    alert('Saved memory cleared. API key and theme were kept.');
  }
  function exportAllMemory() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
    const a = document.createElement('a');
    a.href=url; a.download='jarvis_memory.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url),60000); // Safari asks first, and the file must still be there
  }
  window.importAllMemory = async function (event) {
    const input=event.target, file=input.files[0];
    if (!file) return;
    if (typeof sending !== 'undefined' && sending) { alert('Wait for the current reply before importing memory.'); input.value=''; return; }
    try {
      const patch=CynData.validateBackup(JSON.parse(await file.text()));
      if (!confirm('Import this backup? Lists present in the file will replace the matching lists on this device.')) return;
      if (!CynData.persist(patch)) { showStorageWarnings(); return; }
      Object.assign(state,patch);
      initUI();
      alert('Memory imported.');
    } catch (err) { alert(`Import failed: ${err.message}. Nothing was changed.`); }
    finally { input.value=''; }
  }
}
