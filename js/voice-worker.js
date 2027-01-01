/* Her voice AI (Kokoro, Apache-2.0) runs here, away from the page, so the page never freezes.
   Everything stays on this device. Started only after her voice was downloaded. */
importScripts('say.js','robot-voice.js');
const RATE=24000;
let session=null,words=null,style=null,ort=null,queue=Promise.resolve(),latest=0;
async function load({files,cores}) {
  const cached=async url => (await caches.match(url)) || fetch(url);
  const bytes=async url => { const response=await cached(url);if (!response.ok) throw new Error('a voice file is missing');return response.arrayBuffer(); };
  ort=await import(files.engine);
  // Plain bytes, so it also starts with no internet.
  ort.env.wasm.wasmBinary=await bytes(files.wasm);
  ort.env.wasm.wasmPaths={mjs:files.loader};
  ort.env.wasm.numThreads=cores;
  words=CynSay.parseWords(await (await cached(files.words)).text());
  style=new Float32Array(await bytes(files.style));
  session=await ort.InferenceSession.create(new Uint8Array(await bytes(files.model)),{executionProviders:['wasm']});
  ort.env.wasm.wasmBinary=undefined;
}
async function speak({id,text}) {
  for (const part of CynSay.sentences(text)) {
    if (id !== latest) return;
    const ids=CynSay.tokens(CynSay.sounds(part,words));
    if (!ids.length) continue;
    const at=Math.min(ids.length,509)*256;
    const out=await session.run({
      input_ids:new ort.Tensor('int64',BigInt64Array.from([0,...ids,0],BigInt),[1,ids.length+2]),
      style:new ort.Tensor('float32',style.slice(at,at+256),[1,256]),
      speed:new ort.Tensor('float32',[0.85],[1])
    });
    if (id !== latest) return;
    const audio=CynRobot.robot(Object.values(out)[0].data,RATE,{seed:1+Math.floor(Math.random()*1e9)});
    if (audio.length) postMessage({type:'audio',id,audio,rate:RATE},[audio.buffer]);
  }
  postMessage({type:'done',id});
}
onmessage=({data}) => {
  if (data.type === 'load') queue=load(data).then(() => postMessage({type:'ready'}),err => postMessage({type:'failed',message:String(err?.message || err)}));
  else if (data.type === 'stop') latest=data.id;
  else if (data.type === 'speak') {
    latest=data.id;
    queue=queue.then(() => data.id === latest && session ? speak(data) : undefined).catch(err => postMessage({type:'failed',message:String(err?.message || err)}));
  }
};
