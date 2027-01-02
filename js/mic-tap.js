/* Runs beside the sound system and hands the microphone to the page (js/cyn-hearing.js) in small pieces. */
registerProcessor('mic-tap',class extends AudioWorkletProcessor {
  constructor() { super();this.piece=new Float32Array(2048);this.filled=0; }
  process([input]) {
    const sound=input[0];
    if (!sound) return true;
    for (const value of sound) {
      this.piece[this.filled++]=value;
      if (this.filled === this.piece.length) { this.port.postMessage(this.piece);this.filled=0; }
    }
    return true;
  }
});
