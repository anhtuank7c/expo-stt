const INTERVAL_MS = 66;

/**
 * Browsers do not report the volume of a recognition, so this opens the microphone a second time.
 * Phones cannot share it: there the volume is not available. Returns a function that stops it.
 */
export function startVolumeMeter(onLevel: (level: number) => void): () => void {
  let isStopped = false;
  let cleanup = () => {};

  const run = async () => {
    if (/Android|iPhone|iPad/.test(navigator.userAgent)) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    const samples = new Float32Array(analyser.fftSize);
    context.createMediaStreamSource(stream).connect(analyser);

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
      // -50 dB and quieter is silence.
      onLevel(Math.min(1, Math.max(0, (20 * Math.log10(rms || 1e-9) + 50) / 50)));
    }, INTERVAL_MS);

    cleanup = () => {
      clearInterval(timer);
      stream.getTracks().forEach((track) => track.stop());
      context.close().catch(() => {});
    };
    if (isStopped) cleanup();
  };
  // The volume is a nicety: without it, recognition goes on.
  run().catch(() => {});

  return () => {
    isStopped = true;
    cleanup();
  };
}
