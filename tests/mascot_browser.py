"""The walking Cyn: which way she faces, when she lands, and that she rests in place."""
import os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
out=Path(os.environ.get('PROOF_DIR','/tmp/cyn-proof'));out.mkdir(exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch();page=browser.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    errors=[];missing=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('response',lambda r:missing.append(r.url) if r.status>=400 and 'sprites/' in r.url else None)
    # Steps are driven by the test, not by the clock.
    page.add_init_script("const real=setInterval;window.setInterval=(fn,ms)=>ms===220?0:real(fn,ms)")
    page.goto(f'http://127.0.0.1:{server.server_port}/');page.wait_for_load_state('networkidle')
    page.evaluate('navigator.serviceWorker.ready.then(()=>1)')
    assert 'unavailable' not in page.locator('#storage-status').text_content()
    page.wait_for_function("caches.match('sprites/shime64.png').then(Boolean)")
    def run(n):
      return page.evaluate('''n=>Array.from({length:n},()=>{tickSprite();return {a:stateAction,x:posX,y:posY,vx,t:sprite.style.transform,f:sprite.src.match(/shime(.*)\\.png/)[1]}})''',n)
    def shot(name):
      page.wait_for_timeout(300);page.screenshot(path=str(out/f'mascot-{name}.png'))
    flipped=lambda s:'scaleX(-1)' in s['t']
    def squash(steps):
      order=[]
      for s in steps:
        if not order or order[-1]!=s['a']:order.append(s['a'])
      return order
    for start,wall,right in [(5,'climbRight',True),(-5,'climbLeft',False)]:
      page.evaluate("v=>{posX=150;posY=GROUND;vx=v;ticksUntilRest=1e9;Math.random=()=>0.99;switchAction('walk')}",start)
      steps=run(40)
      assert all(flipped(s)==right for s in steps if s['a']=='walk'),'she walks facing where she goes'
      while steps[-1]['a']=='walk':steps+=run(1)
      steps+=run(20);shot(wall)
      while steps[-1]['a']==wall:steps+=run(1)
      steps+=run(2);assert steps[-1]['a']=='fall';shot('fall')
      steps+=run(60)
      assert squash(steps)==['walk',wall,'fall','land','walk'],squash(steps)
      climb=[s for s in steps if s['a']==wall]
      assert all(flipped(s)==right and 'rotate' not in s['t'] and s['f'].startswith(('12','13','14')) for s in climb)
      assert all(b['y']>=a['y'] for a,b in zip(climb,climb[1:]))
      assert {s['f'] for s in steps if s['a']=='fall'}=={'4','4a'}
      land=[s for s in steps if s['a']=='land']
      assert [s['f'] for s in land]==['18','18a','19','19a'] and all(s['y']==8 for s in land),land
      # She is on the floor for one full step before the landing starts.
      assert steps[steps.index(land[0])-1]['y']==8
    # Rests come on their own, alternate, and never move her.
    page.evaluate("posX=150;vx=5;nextRest='tea';Math.random=()=>0.5;ticksUntilRest=3;switchAction('walk')")
    steps=run(1500)
    order=[a for a in squash(steps) if a in('tea','lay')]
    assert order[:3]==['tea','lay','tea'],order
    for kind in('tea','lay'):
      first=next(i for i,s in enumerate(steps) if s['a']==kind)
      held=[s for s in steps[first:first+16]]
      assert all(s['a']==kind and s['y']==8 and s['x']==held[0]['x'] for s in held),held
    for kind,n in(('tea',8),('lay',5)):
      page.evaluate("k=>{posX=150;posY=GROUND;switchAction(k)}",kind);run(n);shot(kind)
    # Asked to rest while on a wall: she falls, lands, then rests on the floor.
    page.evaluate("vx=-5;posX=5;switchAction('climbLeft');posY=300;rest('lay')")
    assert squash(run(40))==['fall','land','lay']
    assert not missing,missing
    assert not errors,errors
    print('PASS: Cyn faces her way, climbs upright, falls then lands once on the floor, and rests in place; all pictures load; 0 page errors')
    browser.close()
finally:server.shutdown()
