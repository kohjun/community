// This node is silent. Copy only the requested sample window to the recording.
class FoleyRecorder extends AudioWorkletProcessor {
  constructor({ processorOptions: { startFrame, frames } }) {
    super();
    this.start = startFrame;
    this.samples = new Float32Array(frames);
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    const offset = currentFrame - this.start;
    const from = Math.max(0, -offset);
    const to = Math.min(channel.length, this.samples.length - offset);
    if (to > from) this.samples.set(channel.subarray(from, to), offset + from);
    if (offset + channel.length < this.samples.length) return true;
    this.port.postMessage(this.samples, [this.samples.buffer]);
    return false;
  }
}
registerProcessor("foley-recorder", FoleyRecorder);
