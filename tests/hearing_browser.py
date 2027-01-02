"""Cyn's hearing: download, talking, pausing, going on, sending, closing the mic, failure and delete.
The microphone is a made-up one that plays real sound into the page, and a stand-in replaces the
speech AI, so nothing big is downloaded. Recording, pauses and the worker are the real ones."""
import json,threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from boxes import open_boxes
# Each time it is asked, it "hears" the next line. Words are their own word pieces.
AI="""
const SAYS=%s,WORDS=%s,SLOW=%d;let turn=-1,at=0;
export const env={wasm:{}};
export class Tensor { constructor(type,data,dims){ this.type=type;this.data=data;this.dims=dims; } }
export const InferenceSession={ create:async model => {
  const kind=new TextDecoder().decode(model.slice(0,4));
  if (kind==='FAIL') throw new Error('not enough memory');
  if (kind==='ENCO') return { run:async ({input_features:f}) => {
    if (f.dims.join()!=='1,80,3000' || f.data.length!==240000) throw new Error('bad sound');
    await new Promise(r=>setTimeout(r,SLOW));turn++;at=0;
    return {last_hidden_state:{dims:[1,1500,512]}};
  }};
  return { inputNames:['past_key_values.0.decoder.key','past_key_values.0.encoder.key'],run:async input => {
    if (input.encoder_hidden_states.dims[2]!==512) throw new Error('bad picture');
    const length=input.input_ids.dims[1],size=51864,data=new Float32Array(length*size),line=(SAYS[turn] ?? SAYS.at(-1)).split(' ').filter(Boolean);
    const next=at<line.length ? WORDS.indexOf(line[at]) : 50256;at++;
    data[(length-1)*size+next]=9;
    if (!line.length) data[(length-2)*size+50361]=30;
    return {logits:{data,dims:[1,length,size]},'present.0.decoder.key':0,'present.0.encoder.key':0};
  }};
}};
"""
HOOK="""
  window.native=[];
  window.SpeechRecognition=window.webkitSpeechRecognition=class{ constructor(){native.push(this)} start(){setTimeout(()=>this.onstart?.(),20)} stop(){setTimeout(()=>this.onend?.(),20)} abort(){} };
  const realFetch=window.fetch;window.fetch=(url,options)=>{
    url=String(url);if (!url.includes('huggingface.co')) return realFetch(url,options);
    if (localStorage.hearTest==='down') return Promise.reject(new TypeError('Failed to fetch'));
    const made=(head,size)=>Promise.resolve(new Response(new Blob([head,new Uint8Array(size-new Blob([head]).size).fill(32)])));
    if (url.endsWith('vocab.json')) return made(JSON.stringify(Object.fromEntries(WORDS.map((w,i)=>['\\u0120'+w,i]))),999186);
    return url.includes('encoder') ? made(localStorage.hearTest==='broken' ? 'FAIL' : 'ENCO',23201320) : made('DECO',53692803);
  };
  navigator.storage.estimate=async()=>({quota:1e11,usage:0});
  // A microphone in a room with a little noise. voice(true) starts talking.
  window.streams=[];
  navigator.mediaDevices.getUserMedia=async()=>{
    if (window.deny) throw new DOMException('no','NotAllowedError');
    const out=audioCtx.createMediaStreamDestination(),talk=audioCtx.createGain(),osc=audioCtx.createOscillator(),hum=audioCtx.createOscillator(),low=audioCtx.createGain();
    talk.gain.value=0;low.gain.value=0.003;osc.connect(talk);talk.connect(out);hum.connect(low);low.connect(out);osc.start();hum.start();
    window.voice=on=>{talk.gain.value=on?0.3:0};streams.push(out.stream);return out.stream;
  };
  window.micsOn=()=>streams.filter(s=>s.getTracks().some(t=>t.readyState==='live')).length;
"""
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet);threading.Thread(target=server.serve_forever,daemon=True).start()
WORDS='add milk to my list two set a timer for too hey Cyn what time is it hello New York'.split()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);errors=[]
    says={'lines':['hello'],'slow':50}
    ctx=browser.new_context(viewport={'width':390,'height':844},service_workers='block');open_boxes(ctx);ctx.add_init_script(f'window.WORDS={json.dumps(WORDS)};'+HOOK)
    ctx.route('**/vendor/voice/ort.wasm.min.mjs',lambda r:r.fulfill(content_type='text/javascript',body=AI%(json.dumps(says['lines']),json.dumps(WORDS),says['slow'])))
    page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
    page.goto(f'http://127.0.0.1:{server.server_port}/');page.evaluate("setMode('base')")
    main=page.locator('#cyn-hearing-main');status=page.locator('#cyn-hearing-status');note=page.locator('#mic-status');field=page.locator('#chat-input')
    sent=lambda: page.evaluate("state.chats.filter(c=>c.role==='user').map(c=>c.text)")
    mic=lambda: page.evaluate("document.getElementById('mic-btn').click()")
    def listen(*lines,slow=50):
      # The engine is asked for afresh by each worker, so each talk gets its own lines.
      says.update(lines=list(lines),slow=slow);page.evaluate("state.chats=[];document.getElementById('chat-input').value=''")
      mic();page.wait_for_function('micSession?.live===true')
    def talk(ms=500): page.evaluate('voice(true)');page.wait_for_timeout(ms);page.evaluate('voice(false)')
    closed="micSession===null&&micsOn()===0&&!document.getElementById('mic-btn').classList.contains('active')"

    # Before the download the browser's own recognition is used.
    assert main.is_visible() and "Download Cyn's hearing · 93 MB" in main.text_content(),main.text_content()
    mic();page.wait_for_function('native.length===1&&micSession?.live');page.evaluate('closeMic()')
    page.evaluate("localStorage.hearTest='down'");main.click();page.wait_for_function("document.getElementById('cyn-hearing-status').textContent.includes('failed')");assert main.is_visible()
    page.evaluate("localStorage.hearTest='ok'");main.click();page.wait_for_function('CynEars.ready()',timeout=60000)
    assert main.is_hidden() and 'Tap Mic' in status.text_content() and page.locator('#cyn-hearing-brief').text_content()=='On'

    # He talks, trips over a word, pauses to think, goes on, and it is sent once.
    page.evaluate("window.native.length=0;window.heardAt=[];const was=SolverRing.heard;SolverRing.heard=()=>{heardAt.push(1);was()}")
    listen('add add milk','add add milk to my list two')
    assert page.evaluate('native.length===0&&micsOn()===1') and 'LISTENING' in note.text_content()
    talk();page.wait_for_function("document.getElementById('chat-input').value==='add milk'",timeout=6000);assert page.evaluate('heardAt.length>0')
    page.wait_for_timeout(700);assert sent()==[];talk();page.wait_for_timeout(600);assert sent()==[]
    page.wait_for_function("document.getElementById('chat-input').value==='add milk to my list too'",timeout=6000);assert sent()==[]
    page.wait_for_function(closed,timeout=8000);page.wait_for_function('sending===false');assert sent()==['add milk to my list too'],sent()

    # A slow device: the time it needs counts as part of the pause, and nothing is sent before the words are there.
    listen('hello',slow=3200);talk();page.wait_for_timeout(3500);assert sent()==[] and 'Writing' in note.text_content(),note.text_content()
    page.wait_for_function("state.chats.some(c=>c.text==='hello')",timeout=4000);assert page.evaluate(closed)
    # He goes on talking while it is still writing: the first try is dropped.
    listen('what time','what time is it',slow=900);talk(300);page.wait_for_timeout(1700);talk(300)
    page.wait_for_function("document.getElementById('chat-input').value.length>0",timeout=6000);assert field.input_value()=='what time is it' or field.input_value()=='what time'
    page.wait_for_function(closed,timeout=9000);assert len(sent())==1

    # A noise that is not words is ignored, and the mic stays open for the real ones.
    listen('','hey Cyn');talk(300);page.wait_for_timeout(2200);assert page.evaluate('micSession?.live') and field.input_value()=='';talk()
    page.wait_for_function("state.chats.some(c=>c.text==='hey Cyn')",timeout=9000)
    # Tapped off right after talking: the last words still come, and are not sent by themselves.
    listen('add milk',slow=400);talk();mic();assert page.evaluate('micsOn()')==0;page.wait_for_function(closed,timeout=5000)
    page.wait_for_timeout(300);assert field.input_value()=='add milk' and sent()==[]
    # Send right after talking takes the last words along.
    listen('hello',slow=400);talk();page.evaluate('sendMessage()');page.wait_for_function("state.chats.some(c=>c.text==='hello')",timeout=5000);assert page.evaluate(closed)
    # Touching the text box: words arrive, nothing is sent. Typing drops them.
    listen('add milk',slow=400);talk();field.click();page.wait_for_function(closed,timeout=5000);page.wait_for_timeout(4300);assert field.input_value()=='add milk' and sent()==[]
    page.locator('#mode-title').click();listen('add milk',slow=900);talk();field.click();field.press('h');page.wait_for_timeout(1500);assert field.input_value()=='h' and page.evaluate(closed)
    page.locator('#mode-title').click()
    # Leaving the page closes the real microphone; nothing said for a while does too.
    listen('hello');page.evaluate("Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden");assert page.evaluate(closed)
    listen('hello');page.wait_for_function(closed,timeout=14000);assert 'did not hear' in note.text_content() and sent()==[]
    # Tapped off before the mic was even allowed: it must not stay on.
    says['lines']=['hello'];page.evaluate("document.getElementById('mic-btn').click();closeMic()");page.wait_for_timeout(500);assert page.evaluate('micsOn()')==0
    page.evaluate('window.deny=true');mic();page.wait_for_function("document.getElementById('mic-status').textContent.includes('not allowed')");assert page.evaluate(closed);page.evaluate('window.deny=false')
    # More than half a minute without a pause: cut in two, nothing lost.
    page.evaluate("()=>{const take=CynEars.Listening.prototype.take;window.plain=take;CynEars.Listening.prototype.take=function(p){take.call(this,p);if(this.talking)for(let i=0;i<7;i++)take.call(this,p.slice())}}")
    listen('New York','New York hello')
    for _ in range(12): talk(330);page.wait_for_timeout(60) # like words: a steady tone counts as a noisy room
    page.wait_for_function("state.chats.length>0",timeout=12000);page.wait_for_function('sending===false');assert sent()==['New York New York hello'],sent()
    page.evaluate('()=>{CynEars.Listening.prototype.take=plain}')

    # It breaks: the mic says so, and the browser's own recognition takes over until Try Again.
    page.evaluate("""async()=>{const c=await caches.open('cyn-hearing-1');for(const r of await c.keys())if(r.url.includes('encoder'))await c.put(r,new Response('FAIL'))}""")
    mic();page.wait_for_function("document.getElementById('mic-status').textContent.includes('Tap Mic again')");assert page.evaluate(closed)
    assert 'not enough memory' in status.text_content() and main.text_content()=='Try Again'
    page.evaluate('native.length=0');mic();page.wait_for_function('native.length===1&&micSession?.live');page.evaluate('closeMic()')
    main.click();assert page.evaluate('CynEars.ready()')
    # The page died twice while she listened (a full phone): off until he says so.
    page.evaluate("localStorage.removeItem('jarvis_cyn_hearing_trouble')");page.reload()
    for off in (False,True):
      page.evaluate("localStorage.setItem('jarvis_cyn_hearing_busy','1')");page.reload();page.evaluate("setMode('base')");assert page.evaluate('CynEars.ready()')==(not off)
    main.click();page.locator('#cyn-hearing-delete').click();page.wait_for_function("document.getElementById('cyn-hearing-brief').textContent==='Not downloaded'")
    assert page.evaluate("caches.has('cyn-hearing-1')")==False and main.is_visible()
    assert not errors,errors
    browser.close()
finally: server.shutdown()
print("PASS: Cyn's hearing downloads, writes at pauses, sends once, always closes the mic, and falls back when it breaks")
