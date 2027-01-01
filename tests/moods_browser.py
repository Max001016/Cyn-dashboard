"""Cyn's clock and moods on the real page, with a pretend phone clock."""
import datetime,os,threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
out=Path(os.environ.get('PROOF_DIR','/tmp/cyn-proof'));out.mkdir(exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch();errors=[]
    def phone():
      ctx=browser.new_context(viewport={'width':390,'height':844},device_scale_factor=2,service_workers='block',timezone_id='America/New_York')
      page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));return page
    def at(day,hour,minute=0): return datetime.datetime(2027,1,day,hour+5,minute,tzinfo=datetime.timezone.utc) if hour<19 else datetime.datetime(2027,1,day+1,hour-19,minute,tzinfo=datetime.timezone.utc)
    def open_at(page,when):
      page.goto("about:blank");page.clock.set_fixed_time(when);page.goto(url);page.wait_for_function("typeof CynMoods !== 'undefined'")
    said=lambda page:page.locator('.msg.ai').all_text_contents()
    night=lambda page:page.evaluate("document.body.classList.contains('night-mode')")
    def ask(page,text):
      page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter');page.wait_for_function('sending === false')
      return said(page)[-1]
    page=phone();open_at(page,at(4,8))
    assert len(said(page))==1 and 'Good morning' in said(page)[0] and 'gone' not in said(page)[0],said(page)
    assert not night(page);page.wait_for_timeout(400);page.screenshot(path=str(out/'moods-morning.png'))
    open_at(page,at(4,8,20));assert len(said(page))==1,'a quick reload stays quiet'
    open_at(page,at(4,14));assert len(said(page))==1 and 'Good afternoon' in said(page)[0] and '5 hours' in said(page)[0],'an unanswered hello is replaced'
    assert 'Good afternoon' in ask(page,'good afternoon')
    assert page.evaluate("state.tasks.length")==0
    assert 'task' not in ask(page,'I have to go') and page.evaluate("state.tasks.length")==0
    # Evening, left open until nine: the screen goes dark by itself and she says so in her bubble.
    open_at(page,at(4,20,58));assert 'Good evening' in said(page)[-1] and not night(page);count=len(said(page))
    page.evaluate("setMode('library')");page.clock.set_fixed_time(at(4,21));page.evaluate('CynMoods.everyMinute()')
    assert night(page) and page.locator('#panel-library').is_visible(),'dark without leaving the open panel'
    assert 'night' in page.locator('#cyn-bubble').text_content() and len(said(page))==count
    page.get_by_role('button',name='Planning',exact=True).click();assert night(page)
    ask(page,'2 minute timer');assert night(page),'a timer at night keeps it dark'
    open_at(page,at(4,23,30));assert night(page) and page.locator('#panel-night').is_visible()
    # Lights back on stays on for this night, through midnight and reloads, and not the next night.
    page.get_by_role('button',name='Base',exact=True).click();assert not night(page)
    open_at(page,at(5,0,30));assert not night(page);assert 'late' in said(page)[-1] or 'midnight' in said(page)[-1],said(page)[-1]
    assert 'screen dark' not in said(page)[-1]
    open_at(page,at(5,22));assert night(page) and 'screen dark' in said(page)[-1]
    page.wait_for_timeout(400);page.screenshot(path=str(out/'moods-night.png'))
    page.locator('#theme-btn').click();assert not night(page) and 'Night' not in page.locator('#theme-btn').text_content()
    page.get_by_role('button',name='Night',exact=True).click();assert night(page)
    page.clock.set_fixed_time(at(6,5));page.evaluate('CynMoods.everyMinute()');assert not night(page) and page.locator('#panel-base').is_visible()
    # Auto-Switch off: she leaves the lights alone.
    page=phone();open_at(page,at(4,20,58));page.locator('#auto-mode-btn').click()
    page.clock.set_fixed_time(at(4,21,1));page.evaluate('CynMoods.everyMinute()');assert not night(page)
    # Praise: she dances, and remembers it for a while.
    page=phone();open_at(page,at(4,14));page.evaluate("posY=GROUND;switchAction('walk')")
    ask(page,'you are such a good girl')
    assert page.evaluate("stateAction")=='stand' and page.evaluate("CynMoods.mood()")=='happy'
    # Her bubble: over her head, on the screen at both walls, and taps go through it.
    page.evaluate("document.activeElement.blur()")
    for x in (4,150,280):
      page.evaluate("x=>{posX=x;posY=GROUND;CynMoods.say('Please do not get another pet. I would have to share. I do not share.')}",x);page.wait_for_timeout(500)
      box=page.locator('#cyn-bubble').bounding_box();cyn=page.locator('#cyn-sprite').bounding_box()
      assert box['x']>=0 and box['x']+box['width']<=390 and box['y']+box['height']<=cyn['y'],(box,cyn)
    assert page.evaluate("b=>document.elementFromPoint(b.x+b.width/2,b.y+b.height/2).id",box)!='cyn-bubble'
    page.screenshot(path=str(out/'moods-bubble.png'))
    page.mouse.click(200,600);assert not page.evaluate("document.getElementById('cyn-bubble').classList.contains('shown')"),'a tap closes it'
    hidden=lambda:not page.evaluate("document.getElementById('cyn-bubble').classList.contains('shown')")
    # Not while he types, and not after he asks for quiet.
    ask(page,'be quiet');page.evaluate("document.activeElement.blur();CynMoods.chatter()");assert hidden()
    open_at(page,at(4,14,5));page.evaluate('CynMoods.chatter()');assert hidden(),'quiet survives a reload'
    ask(page,'you can talk');page.evaluate('CynMoods.chatter()');assert hidden(),'he is still in the text box'
    page.evaluate("document.activeElement.blur();posY=GROUND;switchAction('walk');CynMoods.chatter()");assert not hidden()
    # Unwell: only comfort. Serious words: help, before any lookup or AI.
    ask(page,'I feel sick');assert page.evaluate("CynMoods.mood()")=='gentle' and hidden()
    page.evaluate("document.activeElement.blur();posY=GROUND;switchAction('walk');CynMoods.chatter()")
    assert page.evaluate("CynPersona.chatter.gentle.map(CynPersona.plain).includes(CynPersona.plain(document.getElementById('cyn-bubble').textContent))")
    assert page.evaluate("(async()=>{let b='';const f=fetch;window.fetch=async(u,o)=>{b=o.body;throw Error('x')};await askRealAI('hi');window.fetch=f;return b})()").find('not feeling well')<0,'feeling unwell stays on the phone'
    assert '988' in ask(page,'look up how to kill myself')
    # Damaged saved time never stops the page.
    for bad in ('null','[]','"x"','{bad','{"seen":"soon"}'):
      page.evaluate("v=>localStorage.setItem('jarvis_cyn_day',v)",bad);open_at(page,at(4,14,10));assert said(page)
    assert not errors,errors
    print('PASS: greetings by the clock, time away, automatic night look and its off switch, praise, bubble, quiet, care; 0 page errors')
    browser.close()
finally:server.shutdown()
