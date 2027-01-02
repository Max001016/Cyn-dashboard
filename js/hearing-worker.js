/* Her hearing (Whisper, MIT) runs here, away from the page, so the page never freezes.
   What he says stays on this device. Started only after it was downloaded. */
importScripts('hearing.js');
const START=50257,END=50256,NO_TIMES=50362,BEFORE=50360,NO_SPEECH=50361;
let ort=null,encoder=null,decoder=null,read=null,queue=Promise.resolve(),latest=0;
/* He went on talking, so the whole sentence comes again. Kept parts of a long talk are always finished. */
const dropped=({id,keep}) => id !== latest && !keep;
async function load({files,cores}) {
  const cached=async url => (await caches.match(url)) || fetch(url);
  const bytes=async url => { const response=await cached(url);if (!response.ok) throw new Error('a hearing file is missing');return new Uint8Array(await response.arrayBuffer()); };
  ort=await import(files.engine);
  ort.env.wasm.wasmBinary=(await bytes(files.wasm)).buffer;
  ort.env.wasm.wasmPaths={mjs:files.loader};
  ort.env.wasm.numThreads=cores;
  const vocab=JSON.parse(new TextDecoder().decode(await bytes(files.words)));
  read=CynHearing.reader(vocab);
  const options={executionProviders:['wasm']};
  encoder=await ort.InferenceSession.create(await bytes(files.encoder),options);
  decoder=await ort.InferenceSession.create(await bytes(files.decoder),options);
  ort.env.wasm.wasmBinary=undefined;
}
async function hear(job) {
  const {samples,names}=job;
  const ids=new ort.Tensor('float32',CynHearing.mel(samples),[1,CynHearing.MELS,CynHearing.FRAMES]);
  const {last_hidden_state:sound}=await encoder.run({input_features:ids});
  if (dropped(job)) return null;
  const [,,width]=sound.dims,heads=width/64,pasts=decoder.inputNames.filter(name => name.startsWith('past'));
  const empty=() => new ort.Tensor('float32',new Float32Array(0),[1,heads,0,64]);
  let past=Object.fromEntries(pasts.map(name => [name,empty()]));
  let next=[...(names?.length ? [BEFORE,...names] : []),START,NO_TIMES];
  const said=[],most=Math.min(200,Math.ceil(samples.length/CynHearing.RATE*8)+12),startAt=next.length-2;
  for (let step=0;step<most;step++) {
    const out=await decoder.run({
      input_ids:new ort.Tensor('int64',BigInt64Array.from(next,BigInt),[1,next.length]),
      encoder_hidden_states:sound,use_cache_branch:new ort.Tensor('bool',[step > 0],[1]),...past
    });
    if (dropped(job)) return null;
    const {data,dims:[,length,size]}=out.logits,row=(length-1)*size;
    if (step === 0) {
      const from=startAt*size;let top=-Infinity;for (let i=0;i<size;i++) top=Math.max(top,data[from+i]);
      let sum=0;for (let i=0;i<size;i++) sum+=Math.exp(data[from+i]-top);
      if (Math.exp(data[from+NO_SPEECH]-top)/sum > 0.8) return '';
    }
    let best=END;for (let i=0;i<END;i++) if (data[row+i] > data[row+best]) best=i;
    if (best === END) break;
    said.push(best);next=[best];
    for (const name of pasts) if (step === 0 || name.includes('decoder')) past[name]=out[name.replace('past_key_values','present')];
  }
  return read(said);
}
onmessage=({data}) => {
  if (data.type === 'load') queue=load(data).then(() => postMessage({type:'ready'}),err => postMessage({type:'failed',message:String(err?.message || err)}));
  else if (data.type === 'hear') {
    latest=data.id;
    queue=queue.then(async () => { if (dropped(data) || !decoder) return;const text=await hear(data);if (text !== null) postMessage({type:'heard',id:data.id,text}); })
      .catch(err => postMessage({type:'failed',message:String(err?.message || err)}));
  } else if (data.type === 'forget') latest=data.id;
};
