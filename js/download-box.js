/* A one-time download in Base that then works offline: its button, progress, stop, delete, and
   noticing when the browser cleared it. Her voice and her hearing each have one.
   `id` starts the names of its parts in index.html; `say` holds its words. */
function makeDownloadBox({id,cache:CACHE,key,files:FILES,sizes:SIZES,say,live,onSaved,onGone,onRetry}) {
  const BUSY_KEY=`${key}_busy`,TROUBLE_KEY=`${key}_trouble`,TOTAL=Object.values(SIZES).reduce((sum,size) => sum+size,0);
  const el=part => document.getElementById(`${id}-${part}`);
  let saved=CynData.getRaw(key) === '1', download=null;
  // Cut off while in use: once, use one core. Twice in a row, leave it off until he says so.
  let trouble=Number(CynData.getRaw(TROUBLE_KEY)) || 0;
  const setTrouble=count => { trouble=count;CynData.setRaw(TROUBLE_KEY,count ? String(count) : ''); };
  const setBusy=on => CynData.setRaw(BUSY_KEY,on ? '1' : '');
  const setSaved=on => { saved=on;CynData.setRaw(key,on ? '1' : ''); };
  if (saved && CynData.getRaw(BUSY_KEY)) { setTrouble(trouble+1);setBusy(false); }
  const paused=() => trouble > 1;

  async function save(name,cache,signal,progress) {
    if (await cache.match(FILES[name])) { progress(SIZES[name] || 0);return; }
    // Her voice and her hearing share an engine: take the other one's copy when it is here.
    const response=await caches.match(FILES[name]) || await fetch(FILES[name],{signal});
    if (!response.ok || !response.body) throw new Error('a file did not arrive');
    const reader=response.body.getReader();let got=0,problem=null;
    const counted=new ReadableStream({
      async pull(out) {
        const {done,value}=await reader.read();
        if (done) { if (SIZES[name] && got !== SIZES[name]) out.error(problem=new Error('the download was cut short'));else out.close();return; }
        got+=value.byteLength;progress(value.byteLength);out.enqueue(value);
      },
      cancel:reason => reader.cancel(reason)
    });
    const type=name === 'engine' || name === 'loader' ? 'text/javascript' : name === 'wasm' ? 'application/wasm' : response.headers.get('Content-Type') || 'application/octet-stream';
    try { await cache.put(FILES[name],new Response(counted,{headers:{'Content-Type':type}})); }
    catch (err) { await cache.delete(FILES[name]);throw problem || err; }
  }
  async function start() {
    if (!window.isSecureContext || !window.caches || !window.Worker || !window.WebAssembly) { render(`This browser cannot save ${say.her}. Open the page in Safari or Chrome.`);return; }
    unlockSound();
    const mine=download=new AbortController();let got=0;
    render('Starting the download. Keep this page open.',0);
    try {
      await navigator.storage?.persist?.().catch(() => false);
      const space=await navigator.storage?.estimate?.().catch(() => null);
      if (space?.quota && space.quota-space.usage < TOTAL) throw new Error('not enough free space for this page');
      const cache=await caches.open(CACHE);
      for (const name of Object.keys(FILES)) await save(name,cache,mine.signal,bytes => {
        got+=bytes;
        if (download === mine) render(`Downloading ${say.name}: ${Math.round(got/1e6)} of ${Math.round(TOTAL/1e6)} MB. Keep this page open.`,got/TOTAL);
      });
      download=null;setSaved(true);setTrouble(0);
      onSaved();
    } catch (err) {
      download=null;
      render(mine.signal.aborted ? 'Download stopped.' : `Download failed: ${err.message}. Check your internet and try again.`);
    }
  }
  function press() {
    if (download) return download.abort();
    if (!saved) return start();
    if (paused()) { setTrouble(1);render();unlockSound();onRetry(); }
  }
  async function remove() {
    if (!confirm(say.confirmDelete)) return;
    setSaved(false);setTrouble(0);onGone();
    await caches.delete(CACHE);
    render();
  }
  function render(message,progress) {
    const main=el('main'),bar=el('progress');
    main.hidden=saved && !paused() && !download;
    main.textContent=download ? 'Stop' : saved ? 'Try Again' : `Download ${say.name} · ${Math.round(TOTAL/1e6)} MB`;
    el('delete').hidden=!saved || Boolean(download);
    bar.hidden=!download;
    if (progress !== undefined) bar.value=progress;
    el('brief').textContent=download ? `Downloading ${Math.round((bar.value || 0)*100)}%` : !saved ? 'Not downloaded' : paused() ? 'Stopped' : 'On';
    el('status').textContent=message || (!saved ? say.none : paused() ? say.stopped : live() ? say.live : say.saved);
  }
  // The browser may clear saved files when space is low.
  async function check() {
    if (!saved || !window.caches) return;
    const cache=await caches.open(CACHE),kept=await Promise.all(Object.values(FILES).map(url => cache.match(url)));
    if (kept.every(Boolean)) return;
    setSaved(false);onGone();
    render(`The browser cleared ${say.her}. Download it again when online.`);
  }
  return {
    press,remove,render,check,
    ready:() => saved && !paused() && !download,
    cores:most => trouble ? 1 : Math.min(most,CynDevices.cores()),
    busy:setBusy,                       // on while it runs, so a page that dies meanwhile is noticed
    worked:() => setTrouble(0),
    broke(message) { setBusy(false);setTrouble(2);render(message); }
  };
}
