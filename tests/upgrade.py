"""Upgrade an actual 41fda1b (v1) install to this checkout on the same origin."""
import functools,json,subprocess,tempfile,threading,time
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

# page.wait_for_function counts a promise as true straight away, so cache checks must be polled here.
def wait_until(page,promise,seconds=30):
  end=time.monotonic()+seconds
  while not page.evaluate(promise):
    assert time.monotonic()<end,f'never became true: {promise}'
    page.wait_for_timeout(50)

root=Path.cwd()
with tempfile.TemporaryDirectory() as tmp:
  # Kept as a fixed historical regression baseline, not whatever main becomes later.
  archive=subprocess.check_output(['git','archive','41fda1b'])
  subprocess.run(['tar','-x','-C',tmp],input=archive,check=True)
  active=[tmp]
  class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs): super().__init__(*args,directory=active[0],**kwargs)
    def log_message(self,*args): pass
    def end_headers(self): self.send_header('Cache-Control','no-store');super().end_headers()
  server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
  threading.Thread(target=server.serve_forever,daemon=True).start()
  try:
    with sync_playwright() as pw:
      b=pw.chromium.launch();ctx=b.new_context();page=ctx.new_page();errors=[]
      page.on('pageerror',lambda e:errors.append(str(e)))
      page.goto(f'http://127.0.0.1:{server.server_port}/')
      page.evaluate('navigator.serviceWorker.ready')
      page.reload();page.wait_for_function('!!navigator.serviceWorker.controller')
      assert page.evaluate("caches.has('cyn-dashboard-v1')")
      page.evaluate("""() => {
        localStorage.setItem('jarvis_facts',JSON.stringify([{text:'my bike is blue',at:'2026-01-01'}]));
        localStorage.setItem('jarvis_watchlist',JSON.stringify(['Legacy Movie']));
        localStorage.setItem('jarvis_tasks',JSON.stringify(['buy milk']));
        localStorage.setItem('jarvis_books',JSON.stringify([{title:'Dune',page:42,total:500}]));
      }""")
      active[0]=str(root)
      page.evaluate('navigator.serviceWorker.getRegistration().then(r=>r.update())')
      wait_until(page,"navigator.serviceWorker.getRegistration().then(async r=>await caches.has('cyn-dashboard-v23')&&!r.installing&&!r.waiting&&r.active.state==='activated')")
      # The internet drops right after the update, before the new version has saved any image.
      # The old page's walking sprite can already have fetched an image through the new version, so go
      # offline first and then clear them: none of the new version's images are saved at this point.
      ctx.set_offline(True)
      left=page.evaluate("""async () => {
        const c=await caches.open('cyn-dashboard-v23'),images=async()=>(await c.keys()).filter(r=>r.url.includes('/sprites/'));
        for(const r of await images()) await c.delete(r);
        return (await images()).length;
      }""")
      assert left==0,left
      def offline_reload():
        ctx.set_offline(True);page.reload();page.wait_for_function("typeof sending !== 'undefined'")
        assert page.evaluate("new Promise(d=>{const i=new Image();i.onload=()=>d(true);i.onerror=()=>d(false);i.src='sprites/shime1.png'})"),'no sprite offline'
        page.locator('#chat-input').fill('what do you know about my bike')
        page.locator('#chat-input').press('Enter')
        assert 'blue' in page.locator('.msg.ai').last.text_content()
      offline_reload();ctx.set_offline(False)
      page.reload();page.wait_for_function("typeof sending !== 'undefined'")
      state=page.evaluate('JSON.parse(JSON.stringify(state))')
      assert state['facts'][0]['text']=='my bike is blue'
      assert state['tasks']==['buy milk']
      assert state['books'][0]['page']==42
      assert state['watchlist']==[{'title':'Legacy Movie','stage':'To Watch'}]
      for file in ['styles.css','camera.css',*['js/'+p.name for p in (root/'js').glob('*.js')]]:
        assert page.evaluate("(file)=>caches.open('cyn-dashboard-v23').then(c=>c.match(file).then(Boolean))",file),file
      # The old copy goes only once every image is saved again.
      wait_until(page,"caches.keys().then(k=>!k.includes('cyn-dashboard-v1'))")
      assert page.evaluate("caches.open('cyn-dashboard-v23').then(c=>c.match('sprites/shime33l.png')).then(Boolean)")
      offline_reload()
      assert not errors,errors
      print('PASS: actual main 41fda1b v1 -> v23 update; facts, tasks, books and string watchlist preserved; all CSS/JS cached; offline reload right after the update and again later; 0 page errors')
      b.close()
  finally: server.shutdown()
