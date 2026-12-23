import { draw } from './draw';
import type { Movie } from './model';
import { rate } from './music';

export class RecordingInterrupted extends Error {}

/** WebCodecs 非対応の環境だけ、実時間の録画に切り替える。 */
function record(
  movie: Movie,
  logo: ImageBitmap | null,
  context: AudioContext,
  samples: Float32Array<ArrayBuffer>,
  signal: AbortSignal,
  progress: (p: number) => void,
) {
  if (document.hidden) throw new RecordingInterrupted();
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, movie, 0, logo);
  const stream = canvas.captureStream(30);
  const source = context.createBufferSource();

  const dest = context.createMediaStreamDestination();
  source.buffer = context.createBuffer(1, samples.length, rate);
  source.buffer.copyToChannel(samples, 0);
  source.connect(dest);
  stream.addTrack(dest.stream.getAudioTracks()[0]);
  return new Promise<Blob>((resolve, reject) => {
    let frame = 0;
    const chunks: Blob[] = [];
    let recorder: MediaRecorder;
    const interrupt = () => {
      reject(new RecordingInterrupted());
      cleanup();
      if (recorder.state !== 'inactive') recorder.stop();
    };
    const visibility = () => {
      if (document.hidden) interrupt();
    };
    const cleanup = () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', interrupt);
      signal.removeEventListener('abort', interrupt);
      cancelAnimationFrame(frame);
      stream.getTracks().forEach((track) => track.stop());
      source.disconnect();
    };
    try {
      const mimeType = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm'].find(
        (type) => MediaRecorder.isTypeSupported(type),
      );
      recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.onstop = () => {
        cleanup();
        resolve(new Blob(chunks, { type: recorder.mimeType }));
      };
      recorder.onerror = () => {
        cleanup();
        reject(Error());
      };
      signal.addEventListener('abort', interrupt, { once: true });
      document.addEventListener('visibilitychange', visibility);
      window.addEventListener('pagehide', interrupt);
      recorder.start();
      source.start();
      const start = performance.now();
      function tick() {
        if (document.hidden) {
          interrupt();
          return;
        }
        const t = (performance.now() - start) / 1000;
        if (t >= movie.duration) {
          recorder.stop();
          return;
        }
        draw(ctx, movie, t, logo);
        progress(Math.floor((t * 100) / movie.duration));
        frame = requestAnimationFrame(tick);
      }
      tick();
    } catch (e) {
      cleanup();
      reject(e);
    }
  });
}

export async function encode(
  movie: Movie,
  logo: ImageBitmap | null,
  context: AudioContext,
  samples: Float32Array<ArrayBuffer>,
  signal: AbortSignal,
  progress: (p: number) => void,
) {
  if (typeof OffscreenCanvas !== 'undefined' && typeof VideoEncoder !== 'undefined') {
    const worker = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' });
    try {
      const file = await new Promise<Blob | null>((resolve) => {
        signal.addEventListener('abort', () => resolve(null), { once: true });
        worker.onmessage = ({ data }) => {
          if (data.file || data.fallback) resolve(data.file ?? null);
          else progress(data.progress);
        };
        worker.onerror = () => resolve(null);
        worker.postMessage({
          movie,
          logo,
          preferRecorder:
            /iPhone/i.test(navigator.userAgent) &&
            typeof MediaRecorder !== 'undefined' &&
            MediaRecorder.isTypeSupported('video/mp4'),
        });
      });
      if (file) return file;
    } finally {
      worker.terminate();
    }
  }
  signal.throwIfAborted();
  return record(movie, logo, context, samples, signal, progress);
}
