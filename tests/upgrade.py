"""Upgrade an actual 41fda1b (v1) install to this checkout on the same origin."""
import functools,json,subprocess,tempfile,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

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
      page.wait_for_function("caches.has('cyn-dashboard-v5')",timeout=30000)
      page.wait_for_function("caches.keys().then(k=>!k.includes('cyn-dashboard-v1'))",timeout=30000)
      page.reload();page.wait_for_function("typeof sending !== 'undefined'")
      state=page.evaluate('JSON.parse(JSON.stringify(state))')
      assert state['facts'][0]['text']=='my bike is blue'
      assert state['tasks']==['buy milk']
      assert state['books'][0]['page']==42
      assert state['watchlist']==[{'title':'Legacy Movie','stage':'To Watch'}]
      for file in ['styles.css',*['js/'+p.name for p in (root/'js').glob('*.js')]]:
        assert page.evaluate("(file)=>caches.open('cyn-dashboard-v5').then(c=>c.match(file).then(Boolean))",file),file
      ctx.set_offline(True);page.reload();page.wait_for_timeout(200)
      page.locator('#chat-input').fill('what do you know about my bike')
      page.locator('#chat-input').press('Enter')
      assert 'blue' in page.locator('.msg.ai').last.text_content()
      assert not errors,errors
      print('PASS: actual main 41fda1b v1 -> v5 update; facts, tasks, books and string watchlist preserved; all CSS/JS cached; offline reload; 0 page errors')
      b.close()
  finally: server.shutdown()
