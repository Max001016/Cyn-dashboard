"""Cyn's own voice: download, stop, failure, talking, silence when he speaks, fallback and delete.
A stand-in replaces the voice AI, so nothing big is downloaded. The robot effect and word list are the real ones."""
import threading
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
from boxes import open_boxes
VOICE_AI="""
export const env={wasm:{}};
export class Tensor { constructor(type,data,dims){ this.type=type;this.data=data;this.dims=dims; } }
export const InferenceSession={ create:async model => {
  const mode=new TextDecoder().decode(model.slice(0,4));
  if (mode==='FAIL') throw new Error('not enough memory');
  return { run:async input => {
    if (!env.wasm.numThreads || input.style.data.length!==256 || input.input_ids.data[0]!==0n) throw new Error('bad input');
    await new Promise(r=>setTimeout(r,60));
    return {waveform:{data:Float32Array.from({length:12000},(_,i)=>Math.sin(i/18)*0.3)}};
  }};
}};
"""
HOOK="""
  window.cap=[];window.spoken=[];
  const copy=AudioBuffer.prototype.copyToChannel;AudioBuffer.prototype.copyToChannel=function(x,n){cap.push(x.length);return copy.call(this,x,n);};
  const voices=[{name:'Samantha',lang:'en-US',voiceURI:'Samantha'},{name:'Daniel',lang:'en-GB',voiceURI:'Daniel'}];
  Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>voices,cancel(){},speak:u=>{ if (u.volume!==0) spoken.push(u.text); }}});
  window.SpeechSynthesisUtterance=function(text){ this.text=text; };
  // The model is made on the spot at its true size: 92 MB is too much to hand over from the test.
  const realFetch=window.fetch;window.fetch=(url,options)=>{
    if (!String(url).includes('huggingface.co')) return realFetch(url,options);
    const mode=localStorage.voiceTest;
    if (mode==='down') return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(new Response(mode==='short' ? new Blob(['x']) : new Blob(['GOOD',new Uint8Array(92361112)])));
  };
  navigator.storage.estimate=async()=>({quota:1e11,usage:0});
"""
class Quiet(SimpleHTTPRequestHandler):
  def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),Quiet)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
  with sync_playwright() as pw:
    browser=pw.chromium.launch();errors=[]
    for device,width in [('iphone',390),('ipad',820),('computer',1440)]:
      ctx=browser.new_context(viewport={'width':width,'height':844},service_workers='block');open_boxes(ctx);ctx.add_init_script(HOOK)
      ctx.route('**/vendor/voice/ort.wasm.min.mjs',lambda r:r.fulfill(content_type='text/javascript',body=VOICE_AI))
      page=ctx.new_page();page.on('pageerror',lambda e:errors.append(str(e)));page.on('dialog',lambda d:d.accept())
      page.goto(f'http://127.0.0.1:{server.server_port}/');page.evaluate("d=>{CynDevices.choose(d);setMode('base')}",device)
      main=page.locator('#cyn-voice-main');status=page.locator('#cyn-voice-status')
      def ask(text):
        page.evaluate('cap.length=0;spoken.length=0');page.locator('#chat-input').fill(text);page.locator('#chat-input').press('Enter');page.wait_for_function('sending===false')
      # Every tab offers it. Until then the device's own voice speaks.
      assert main.is_visible() and "Download Cyn's voice" in main.text_content(),device
      ask('hello');assert page.evaluate('spoken.length>0&&cap.length===0')
      if device=='iphone':
        for broken,words in [('down','Download failed'),('short','cut short')]:
          page.evaluate('m=>{localStorage.voiceTest=m}',broken);main.click();page.wait_for_function("document.getElementById('cyn-voice-status').textContent.includes('failed')");assert words in status.text_content(),status.text_content()
          assert not page.evaluate('CynVoice.ready()') and main.is_visible()
      page.evaluate('localStorage.voiceTest="ok"');main.click();page.wait_for_function('CynVoice.ready()',timeout=60000)
      page.wait_for_function("cap.length>=2&&document.getElementById('cyn-voice-status').textContent.includes('on and ready')",timeout=60000)
      assert main.is_hidden() and 'her own voice' in page.locator('#voice-select').text_content()
      ask('tell me a joke');page.wait_for_function('cap.length>=2');assert page.evaluate('spoken.length')==0
      if device!='iphone': ctx.close();continue
      # A new line, or the mic, cuts off the old one.
      page.evaluate("speakText('One two three four five six. Seven eight nine ten eleven. Twelve thirteen fourteen fifteen.')");page.evaluate('stopTalking();cap.length=0');page.wait_for_timeout(600);assert page.evaluate('cap.length')==0
      # Picking another voice is respected, also after a reload, and she can have hers back.
      page.locator('#voice-select').select_option('Daniel');page.reload();page.evaluate("setMode('base')");ask('hello');page.wait_for_timeout(500);assert page.evaluate('spoken.length>0&&cap.length===0')
      page.locator('#voice-select').select_option('');ask('hello');page.wait_for_function('cap.length>=1');assert page.evaluate('spoken.length')==0
      # If it cannot start she still answers, with the device voice, and says what happened.
      page.evaluate("async()=>{const c=await caches.open('cyn-voice-1');const k=(await c.keys()).find(r=>r.url.includes('huggingface'));await c.put(k,new Response('FAIL'));}")
      page.reload();page.evaluate("setMode('base')");ask('hello');page.wait_for_function('spoken.length>0',timeout=20000)
      assert 'not enough memory' in status.text_content() and main.text_content()=='Try Again',status.text_content()
      # Cut off while starting: once is forgiven, twice turns it off.
      for strikes,ready in [('1',True),('2',False)]:
        page.evaluate("s=>{localStorage.jarvis_cyn_voice_trouble=String(Number(s)-1);localStorage.jarvis_cyn_voice_busy='1'}",strikes);page.reload();assert page.evaluate('CynVoice.ready()') is ready
      page.evaluate("setMode('base')");page.locator('#cyn-voice-delete').click();page.wait_for_function("document.getElementById('cyn-voice-status').textContent.includes('Not on this device')")
      assert not page.evaluate("caches.has('cyn-voice-1')");ask('hello');assert page.evaluate('spoken.length>0&&cap.length===0')
      # Files the browser threw away are noticed.
      page.evaluate("localStorage.jarvis_cyn_voice='1'");page.reload();page.wait_for_function("document.getElementById('cyn-voice-status').textContent.includes('cleared')");assert not page.evaluate('CynVoice.ready()')
      ctx.close()
    # Night is for a dark room, also on the tabs and his own messages.
    ctx=browser.new_context(service_workers='block');open_boxes(ctx);page=ctx.new_page();page.goto(f'http://127.0.0.1:{server.server_port}/');page.evaluate("setMode('night')");page.wait_for_timeout(600)
    assert float(page.evaluate("getComputedStyle(document.getElementById('bg-media-stage')).opacity"))<=0.1
    bright=page.evaluate("[...document.querySelectorAll('button')].map(b=>getComputedStyle(b).backgroundColor.match(/\\d+/g).slice(0,3).map(Number)).filter(c=>Math.max(...c)>90).length");assert bright==0,bright
    assert not errors,errors
    print("PASS: Cyn's voice downloads on all three tabs, survives failures, stops on request, falls back and deletes; night is dim; 0 page errors")
    browser.close()
finally: server.shutdown()
