/* iPhone, iPad and Computer tabs. Each has its own layout (styles.css) and its own AI choices
   (device-ai.js). The page opens on the tab for the device it is on. A tab tapped by hand lasts
   until the page is closed, so a phone never starts up offering a computer's AI. */
(function(root) {
  const TABS={iphone:'iPhone',ipad:'iPad',computer:'Computer'};
  /* An iPad says it is a Mac; only the touch screen gives it away. */
  function detect({userAgent='',maxTouchPoints=0}={}) {
    if (/iPhone|iPod/.test(userAgent)) return 'iphone';
    if (/iPad/.test(userAgent) || /Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'ipad';
    if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? 'iphone' : 'ipad';
    return 'computer';
  }
  const pure={TABS,detect};
  if (typeof module !== 'undefined' && module.exports) { module.exports=pure; return; }

  const KEY='cyn_device_tab', own=detect(root.navigator);
  let tab=own;
  // Safari may reload the page by itself; that should not undo the tab he picked.
  try { const kept=sessionStorage.getItem(KEY);if (Object.hasOwn(TABS,kept)) tab=kept; } catch (_) { /* no session storage */ }
  function show() {
    document.body.dataset.device=tab;
    document.querySelectorAll('#device-bar button').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.device === tab)));
    document.getElementById('device-here').textContent=tab === own ? `This is your ${TABS[own]}` : `Previewing. This is your ${TABS[own]}`;
  }
  function choose(next) {
    if (!Object.hasOwn(TABS,next)) return;
    tab=next;
    try { sessionStorage.setItem(KEY,tab); } catch (_) { /* lasts until a reload */ }
    show();
    DeviceAI.tabChanged();
    root.dispatchEvent(new Event('resize')); // the sprite and its bubble fit themselves again
  }
  /* How many processor cores the AIs may use. Several need the headers sw.js adds.
     An iPhone gets two, to leave room for the page. */
  const cores=() => !root.crossOriginIsolated ? 1 : own === 'iphone' ? 2 : Math.max(1,Math.min(8,Math.floor((root.navigator.hardwareConcurrency || 2)/2)));
  root.CynDevices={...pure,own,cores,tab:() => tab,choose,show};
})(globalThis);
