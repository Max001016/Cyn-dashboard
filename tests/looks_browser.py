"""How it looks: theme colours, each mode's buttons and drawing, and the Solver's instruments."""
import base64,re,threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
MODES=('Base','Night','Planning','Engineering','Library','Martial Arts','Offline Index')
def rgb(text):
  if text.startswith('#'): return [int(text[i:i+2],16) for i in (1,3,5)]+[1]
  found=[float(part) for part in re.findall(r'[\d.]+',text)];return found if len(found)==4 else found[:3]+[1]
def over(top,under): return [top[i]*top[3]+under[i]*(1-top[3]) for i in range(3)]+[1]
def light(color): return sum(part*((c/255/12.92) if c/255<=0.04045 else ((c/255+0.055)/1.055)**2.4) for part,c in zip((0.2126,0.7152,0.0722),color))
def contrast(a,b): a,b=sorted((light(a),light(b)),reverse=True);return (a+0.05)/(b+0.05)
COLORS="""()=>{const s=getComputedStyle(document.body);return Object.fromEntries(['bg','panel','accent','accent-text','on-accent','text','muted','night-face','night-text'].map(n=>[n,s.getPropertyValue('--'+n).trim()]))}"""
def readable(colors,night):
  card=over(rgb(colors['panel']),rgb(colors['bg']))
  pairs={name:contrast(rgb(colors[name]),card) for name in ('text','muted','accent-text')}
  pairs['chosen button']=contrast(rgb(colors['night-text']),rgb(colors['night-face'])) if night else contrast(rgb(colors['on-accent']),rgb(colors['accent']))
  return pairs
# The page without its words, mascot or corner Solver; then how each word's colour reads on the brightest tenth of what is behind it.
BARE='*{animation:none!important} main *{color:transparent!important;text-shadow:none!important} main :is(input,select)::placeholder{color:transparent!important} #solver-ring,#sprite-stage{visibility:hidden!important}'
MEASURE="""async([shot,sign])=>{
  const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+shot)).blob()),sheet=new OffscreenCanvas(image.width,image.height),pen=sheet.getContext('2d');pen.drawImage(image,0,0);
  const light=c=>[0.2126,0.7152,0.0722].reduce((sum,part,i)=>sum+part*(c[i]/255<=0.04045?c[i]/255/12.92:((c[i]/255+0.055)/1.055)**2.4),0),ratio=(a,b)=>(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
  const spots=(x,y,w,h)=>{const d=pen.getImageData(x,y,Math.max(1,w),Math.max(1,h)).data,all=[];for(let i=0;i<d.length;i+=4)all.push(light(d.subarray(i,i+3)));return all.sort((a,b)=>a-b)};
  const words=[],walk=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
  for(let node;node=walk.nextNode();){
    const text=node.data.trim(),holder=node.parentElement;if(!text||!holder.checkVisibility()||holder.closest('button,select,option'))continue;
    const range=document.createRange();range.selectNodeContents(node);const b=range.getBoundingClientRect();
    if(b.width<4||b.top<0||b.bottom>innerHeight||!holder.contains(document.elementFromPoint(b.x+b.width/2,b.y+3))||!holder.contains(document.elementFromPoint(b.x+b.width/2,b.bottom-3)))continue; // scrolled out of its list
    const all=spots(b.x,b.y,b.width,b.height),c=getComputedStyle(holder).color.match(/[\\d.]+/g).map(Number);
    words.push([ratio(light(c),all[Math.floor(all.length*0.9)]),text.slice(0,40)]);
  }
  const heart=spots(sign[0]-sign[2]*0.03,sign[1]-sign[2]*0.03,sign[2]*0.06,sign[2]*0.06),all=spots(sign[0]-sign[2]*0.5,sign[1]-sign[2]*0.3,sign[2],sign[2]*0.6);
  return {words,sign:ratio(heart[Math.floor(heart.length/2)],all[Math.floor(all.length*0.2)])};
}"""
gauges='SolverRing.look().gauges'
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);errors=[]
    def open_page(clock='2027-01-01T14:00:00-05:00',width=390,height=844,tab='iPhone',**more):
      page=browser.new_context(viewport={'width':width,'height':height},service_workers='block',timezone_id='America/New_York',**more).new_page()
      page.on('pageerror',lambda e:errors.append(str(e)));page.clock.install(time=clock);page.goto(f'http://127.0.0.1:{server.server_port}/')
      page.get_by_role('button',name=tab,exact=True).click();return page
    page=open_page();theme=page.locator('#theme-btn');seen={}
    assert theme.text_content()=='Theme: Drone Yellow','yellow is what a new visitor gets'
    for _ in range(6):
      name=theme.text_content().removeprefix('Theme: ');colors=page.evaluate(COLORS);seen[name]=rgb(colors['accent'])
      for what,value in readable(colors,False).items(): assert value>=4.5,(name,what,round(value,2))
      page.reload();assert theme.text_content()==f'Theme: {name}','his pick is kept'
      # At night the same colour stays on, turned down and still readable.
      page.evaluate("setMode('night')");dim=page.evaluate(COLORS)
      assert light(rgb(dim['accent']))<light(seen[name]) and light(rgb(dim['night-face']))<0.05,(name,dim)
      for what,value in readable(dim,True).items(): assert value>=4.5,(name,'night',what,round(value,2))
      page.evaluate("setMode('base')");theme.click()
    assert list(seen)==['Drone Yellow','Cyan','Violet','Red','Dark Red','Neon Red'],list(seen)
    reds=[seen[name] for name in ('Red','Dark Red','Neon Red')]
    for i in range(3):
      for j in range(i): assert sum((a-b)**2 for a,b in zip(reds[i],reds[j]))**0.5>55,('too alike',reds[i],reds[j])
    # Every mode: its own drawing, its own button shape, a fair tap size, and nothing wider than the phone.
    drawings=set();shapes=set()
    for mode in MODES:
      button=page.get_by_role('button',name=mode,exact=True);button.click()
      drawings.add(page.locator('#hud-art').inner_html());shapes.add(button.evaluate("b=>{const s=getComputedStyle(b,'::before');return s.clipPath+s.borderRadius+s.backgroundSize}"))
      small=page.evaluate("[...document.querySelectorAll('header button,.card button')].filter(b=>b.offsetParent&&(b.offsetWidth<44||b.offsetHeight<44)).map(b=>b.textContent)");assert not small,(mode,small)
      assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),mode
    assert len(drawings)==len(shapes)==len(MODES),(len(drawings),len(shapes))
    # The Solver's sign is in every mode's drawing, behind the chat and clearly visible through its card, and every word on the page still reads.
    lowest=99
    for width,height,tab in ((390,844,'iPhone'),(820,1180,'iPad'),(1180,820,'iPad'),(1440,900,'Computer')):
      page=open_page(width=width,height=height,tab=tab)
      for mode in MODES:
        page.get_by_role('button',name=mode,exact=True).click();page.evaluate('scrollTo(0,0)');page.wait_for_timeout(400)
        sign=page.locator('#hud-art .sign').evaluate_all("all=>all.map(e=>e.getBoundingClientRect()).sort((a,b)=>b.width-a.width).map(b=>[b.x+b.width/2,b.y+b.height/2,b.width])[0]")
        chat=page.locator('#chat-box').bounding_box();where=(mode,tab,width)
        assert sign[2]>100 and chat['x']<sign[0]<chat['x']+chat['width'] and chat['y']<sign[1]<chat['y']+chat['height'],(where,sign,chat)
        found=page.evaluate(MEASURE,[base64.b64encode(page.screenshot(style=BARE)).decode(),sign]);assert found['sign']>(1.25 if mode=='Night' else 1.7),(where,found['sign'])
        lowest=min(lowest,min(found['words'])[0]);assert found['words'] and min(found['words'])[0]>=4.5,(where,min(found['words']))
      page.context.close()
    # Saved at night in Engineering: every button is dark.
    page=open_page('2027-01-01T23:00:00-05:00');page.get_by_role('button',name='Engineering',exact=True).click()
    faces=page.evaluate("[...document.querySelectorAll('header button,.card button')].map(b=>getComputedStyle(b).getPropertyValue('--face').trim())")
    assert all(max(rgb(face)[:3])<=60 for face in faces),faces
    # The instruments move by themselves, and keep still when the device asks for less motion.
    page=open_page(width=1440,height=900,tab='Computer');before=page.evaluate(gauges);page.wait_for_timeout(900);after=page.evaluate(gauges)
    assert all(0<=value<=1 for value in after) and sum(abs(a-b)>0.02 for a,b in zip(before,after))>6,(before,after)
    page=open_page(reduced_motion='reduce');page.wait_for_timeout(600);assert set(page.evaluate(gauges))=={0.5}
    browser.close();assert not errors,errors
  print(f'Least readable words over the drawings: {lowest:.1f} to 1 (4.5 needed)')
  print('PASS: six themes readable day and night and kept, seven different modes, instruments move; 0 page errors')
finally: server.shutdown()
