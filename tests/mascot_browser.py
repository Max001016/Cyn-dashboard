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
    page.evaluate("""async()=>{for(let i=0;i<300;i++){if(await caches.match('sprites/shime64.png'))return;await new Promise(r=>setTimeout(r,100))}throw Error('images never saved')}""")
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
    # As the page opens, before the test touches anything.
    assert set(s['a'] for s in run(600))-{'walk','stand'},'she does something by herself after opening'
    for start,wall,right in [(7,'climbRight',True),(-7,'climbLeft',False)]:
      page.evaluate("v=>{posX=150;posY=GROUND;vx=v;Math.random=()=>0.99;switchAction('walk');plan='climb'}",start)
      steps=run(10)
      assert all(flipped(s)==right for s in steps if s['a']=='walk'),'she walks facing where she goes'
      while steps[-1]['a']=='walk':steps+=run(1)
      steps+=run(20);shot(wall)
      while steps[-1]['a']==wall:steps+=run(1)
      steps+=run(2);assert steps[-1]['a']=='fall';shot('fall')
      while steps[-1]['a']!='walk':steps+=run(1)
      assert squash(steps)==['walk',wall,'fall','land','walk'],squash(steps)
      climb=[s for s in steps if s['a']==wall]
      assert all(flipped(s)==right and 'rotate' not in s['t'] and s['f'].startswith(('12','13','14')) for s in climb)
      assert all(b['y']>=a['y'] for a,b in zip(climb,climb[1:]))
      assert {s['f'] for s in steps if s['a']=='fall'}=={'4','4a'}
      land=[s for s in steps if s['a']=='land']
      assert [s['f'] for s in land]==['18','18a','19','19a'] and all(s['y']==8 for s in land),land
      # She is on the floor for one full step before the landing starts.
      assert steps[steps.index(land[0])-1]['y']==8
    # Left alone she mixes things up. Seeded, so every run sees the same two hours.
    page.evaluate("let seed=7;Math.random=()=>(seed=(seed*16807)%2147483647)/2147483647;posX=150;posY=GROUND;vx=WALK_STEP;switchAction('walk')")
    steps=run(32000);order=squash(steps);done=[a for a in order if a not in('walk','stand','fall','land')]
    count={a:done.count(a) for a in set(done)};print('two hours:',count)
    still=('tea','lay','sit','hologram','planet')
    assert set(still)|{'climbLeft','climbRight'}<=set(count),count
    assert sum(count[a] for a in('climbLeft','climbRight'))<len(done)*0.4,count
    assert all(x!=y for x,y in zip(done,done[1:]) if x in still),'no rest twice in a row'
    # Walk, do something, sometimes stop for 1 to 5 seconds, walk again.
    for a,b in zip(order,order[1:]):
      if b=='stand':assert a in still+('land',),(a,b)
      if a=='stand':assert b=='walk',(a,b)
      if a=='walk':assert b in still+('climbLeft','climbRight'),(a,b)
    stops=[];now=[]
    for s in steps:
      if s['a']=='stand':now.append(s['f'])
      elif now:stops.append(now);now=[]
    secs=[len(s)*.22 for s in stops];ends=sum(order.count(a) for a in still+('land',))
    print('stops:',len(stops),'after',ends,'actions, shortest',round(min(secs),1),'longest',round(max(secs),1),'average',round(sum(secs)/len(secs),1))
    assert 1<=min(secs)<1.5 and 4<max(secs)<=5,(min(secs),max(secs))
    assert .5<len(stops)/ends<.7
    # She never freezes: no picture stays for more than two steps, and every fidget turns up.
    for s in stops:assert not any(x==y==z for x,y,z in zip(s,s[1:],s[2:])),s
    assert {f for s in stops for f in s}==set(page.evaluate('Object.values(FIDGETS).flat()'))
    walks=[s for s in steps if s['a']=='walk']
    assert {abs(s['vx']) for s in walks}=={7},'one walking speed, also after a climb'
    turns=sum(1 for a,b in zip(walks,walks[1:]) if a['vx']!=b['vx'])
    assert turns>20,turns
    tops=[a['y'] for a,b in zip(steps,steps[1:]) if a['a'].startswith('climb') and b['a']=='fall']
    assert max(tops)-min(tops)>200,tops
    width=page.evaluate('getBounds().maxX')
    assert all(0<=s['x']<=width+5 for s in steps if not s['a'].startswith('climb'))
    for a,b in zip(steps,steps[1:]):
      if a['a']==b['a'] and a['a'] in still+('stand',):assert a['x']==b['x'] and b['y']==8,(a,b)
    for kind,n in(('tea',8),('lay',5),('hologram',7),('planet',10)):
      page.evaluate("k=>{posX=150;posY=GROUND;switchAction(k)}",kind);run(n);shot(kind)
    page.evaluate("posX=150;posY=GROUND;stopThen('walk')")
    for i,name in enumerate(('stop-1','stop-2','stop-3')):run(2);shot(name)
    # A tap during a stop is answered at once.
    page.evaluate("posX=150;posY=GROUND;stopThen('walk');rest('tea')");assert run(1)[0]['a']=='tea'
    # Asked to rest while on a wall: she falls, lands, then rests on the floor.
    page.evaluate("vx=-5;posX=5;switchAction('climbLeft');posY=300;rest('lay')")
    assert squash(run(40))==['fall','land','lay']
    assert not missing,missing
    assert not errors,errors
    print('PASS: Cyn faces her way, climbs upright, falls then lands once on the floor, mixes up what she does, sometimes stops for 1 to 5 seconds and keeps fidgeting, and rests in place; all pictures load; 0 page errors')
    browser.close()
finally:server.shutdown()
