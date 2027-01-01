/* Turns a clear voice into her small robot one: a steadier pitch, smaller mouth, a light metal edge.
   Original sound effect, no actor's voice. Max tunes it by ear; his latest pick is low and very flat,
   with a lift or drop at the end of each line. `ending` is that lift in semitones, and `glitch` is the
   chance that one sentence sticks, once. */
(function(root) {
  const CYN={pitch:222,formant:1.03,expression:0.1,ending:1.5,metal:0.33,ring:0.11,ringHz:70,glitch:0.1,slow:1,seed:3};
  function pitchTrack(x,sr) {
    const hop=Math.round(sr*0.01),win=Math.round(sr*0.03),lo=Math.floor(sr/420),hi=Math.ceil(sr/90),out=[];
    let peak=0;for (const v of x) peak=Math.max(peak,Math.abs(v));
    for (let p=0;p+win+hi<x.length;p+=hop) {
      let e=0;for (let i=0;i<win;i++) e+=x[p+i]**2;
      if (Math.sqrt(e/win)<peak*0.02) { out.push(0);continue; }
      const scores=[];let best=0;
      for (let lag=lo;lag<=hi;lag++) { let s=0,b=0;for (let i=0;i<win;i+=2) { s+=x[p+i]*x[p+i+lag];b+=x[p+i+lag]**2; } const r=2*s/Math.sqrt(e*b*2+1e-9)/Math.SQRT2;scores.push(r);if (r>best) best=r; }
      if (best<0.55) { out.push(0);continue; }
      let k=scores.findIndex((r,i) => r>best*0.9 && r>=(scores[i-1]??-1) && r>=(scores[i+1]??-1));
      out.push(sr/(k+lo));
    }
    return {f:out.map((v,i) => { const near=[out[i-2],out[i-1],v,out[i+1],out[i+2]].filter(Boolean).sort((a,b) => a-b);return v && near.length>1 ? near[near.length>>1] : 0; }),hop};
  }
  function robot(x,sr,settings={}) {
    const o={...CYN,...settings};
    const {f,hop}=pitchTrack(x,sr),voiced=f.filter(Boolean).sort((a,b) => a-b),mid=voiced[voiced.length>>1] || 200;
    const stretch=o.slow || 1,n=Math.round(x.length*stretch),y=new Float32Array(n+sr),w=new Float32Array(n+sr);
    const near=(t,T) => { let b=t,m=-1;for (let i=Math.max(0,t-(T>>1));i<Math.min(x.length,t+(T>>1));i++) if (x[i]>m) { m=x[i];b=i; } return b; };
    let lastVoice=0;f.forEach((hertz,i) => { if (hertz) lastVoice=i*hop; });
    const lift=o.ending*(o.seed%3 ? 1 : -1);
    // Put one short slice of voice at every beat of the new, steady pitch.
    for (let t=0;t<n;) {
      const s=Math.floor(t/stretch),f0=f[Math.floor(s/hop)] || 0,T=Math.round(sr/(f0 || 200));
      const c=f0 ? near(s,T) : s,half=f0 ? T : Math.round(sr*0.005);
      const grain=f0 ? o.formant : 1,len=Math.round(half/grain);
      for (let i=-len;i<=len;i++) {
        const p=c+i*grain,j=Math.floor(p),at=t+i;if (j<0 || j+1>=x.length || at<0) continue;
        const g=0.5+0.5*Math.cos(Math.PI*i/len);
        y[at]+=(x[j]+(x[j+1]-x[j])*(p-j))*g;w[at]+=g;
      }
      const tone=(f0/mid)**o.expression*2**((s > lastVoice-sr*0.22 ? lift : 0)/12);
      t+=f0 ? Math.round(sr/(o.pitch*tone)) : half;
    }
    for (let i=0;i<y.length;i++) y[i]/=Math.max(w[i],0.6);
    // Metal edge: a very short echo that feeds itself, plus a little ring.
    const d=Math.round(sr*0.0067),z=new Float32Array(y.length);
    for (let i=0;i<y.length;i++) { const fb=i>=d ? z[i-d]*o.metal : 0;z[i]=y[i]+fb; }
    for (let i=0;i<z.length;i++) z[i]=z[i]*(1-o.ring)+z[i]*Math.sin(2*Math.PI*o.ringHz*i/sr)*o.ring;
    // Now and then the sound sticks for a moment, on one loud spot after the first half second.
    const out=[],size=Math.round(sr*0.055);let r=o.seed || 1;
    const rand=() => (r=(r*16807)%2147483647)/2147483647;
    rand();rand(); // small seeds start low
    let stickAt=-1;
    if (rand() < o.glitch) {
      const spots=[];
      for (let i=0;i<z.length;i+=size) { let e=0;for (let j=i;j<Math.min(z.length,i+size);j++) e+=Math.abs(z[j]);if (i > sr*0.5 && e/size > 0.05) spots.push(i); }
      if (spots.length) stickAt=spots[Math.floor(rand()*spots.length)];
    }
    for (let i=0;i<z.length;i+=size) {
      const stick=i === stickAt;
      for (let k=0;k<(stick ? 2 : 1);k++) for (let j=0;j<size && i+j<z.length;j++) out.push(z[i+j]*(stick ? Math.min(1,j/60,(size-j)/60) : 1));
    }
    let peak=0;for (const v of out) peak=Math.max(peak,Math.abs(v));
    if (!peak) return new Float32Array(0);
    // The quiet before and after a sentence goes, or every short line drags.
    const loud=v => Math.abs(v) > peak*0.02,pad=Math.round(sr*0.08);
    let from=out.findIndex(loud),to=out.length-1;while (!loud(out[to])) to--;
    return Float32Array.from(out.slice(Math.max(0,from-pad),to+pad),v => v/peak*0.85);
  }
  root.CynRobot={robot,pitchTrack,CYN};
  if (typeof module !== 'undefined' && module.exports) module.exports=root.CynRobot;
})(globalThis);
