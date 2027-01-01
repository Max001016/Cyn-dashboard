/* Turns a clear voice into her small flat robot one: steady pitch, smaller mouth, metal edge, small
   glitches. Max picked these settings by ear (sample C). Original sound effect, no actor's voice. */
(function(root) {
  const CYN={pitch:280,formant:1.16,expression:0.05,metal:0.5,ring:0.22,ringHz:70,glitch:0.2,slow:1,seed:3};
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
      t+=f0 ? Math.round(sr/(o.pitch*(f0/mid)**o.expression)) : half;
    }
    for (let i=0;i<y.length;i++) y[i]/=Math.max(w[i],0.6);
    // Metal edge: a very short echo that feeds itself, plus a little ring.
    const d=Math.round(sr*0.0067),z=new Float32Array(y.length);
    for (let i=0;i<y.length;i++) { const fb=i>=d ? z[i-d]*o.metal : 0;z[i]=y[i]+fb; }
    for (let i=0;i<z.length;i++) z[i]=z[i]*(1-o.ring)+z[i]*Math.sin(2*Math.PI*o.ringHz*i/sr)*o.ring;
    // Glitches: the sound sticks for a moment on a loud spot.
    const out=[],size=Math.round(sr*0.055),seed=o.seed || 1;let r=seed,wait=Math.round(sr*0.5);
    const rand=() => (r=(r*16807)%2147483647)/2147483647;
    for (let i=0;i<z.length;) {
      let e=0;for (let j=i;j<Math.min(z.length,i+size);j++) e+=Math.abs(z[j]);
      const stick=i>wait && e/size>0.05 && rand()<o.glitch;
      for (let k=0;k<(stick ? 3 : 1);k++) for (let j=0;j<size && i+j<z.length;j++) {
        const edge=stick ? Math.min(1,j/60,(size-j)/60) : 1;
        const v=z[i+j]*edge;out.push(stick && k ? Math.round(v*24)/24 : v);
      }
      if (stick) wait=i+Math.round(sr*1.6);
      i+=size;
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
