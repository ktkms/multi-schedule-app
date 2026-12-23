import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
} from 'mediabunny';
import { draw } from './draw';
import type { Movie } from './model';
import { rate, music } from './music';

self.onmessage = async ({
  data,
}: {
  data: { movie: Movie; logo: ImageBitmap | null; preferRecorder: boolean };
}) => {
  try {
    const { movie, logo } = data;
    const canvas = new OffscreenCanvas(720, 1280);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw Error();
    const videoOpts = { width: 720, height: 1280, bitrate: 3200000 };
    const audioOpts = { numberOfChannels: 1, sampleRate: rate, bitrate: 96000 };
    const mp4 =
      (await canEncodeVideo('avc', videoOpts)) && (await canEncodeAudio('aac', audioOpts));
    // iPhoneではWebMよりも、端末のMP4録画を優先する。
    if (!mp4 && data.preferRecorder) {
      self.postMessage({ fallback: true });
      return;
    }
    const target = new BufferTarget();
    const output = new Output({
      format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat(),
      target,
    });
    const fps = 30;
    const video = new CanvasSource(canvas, {
      codec: mp4 ? 'avc' : 'vp8',
      bitrate: videoOpts.bitrate,
      latencyMode: 'realtime',
      keyFrameInterval: 2,
    });
    output.addVideoTrack(video, { frameRate: fps });
    const audio = new AudioSampleSource({
      codec: mp4 ? 'aac' : 'opus',
      bitrate: audioOpts.bitrate,
    });
    output.addAudioTrack(audio);
    await output.start();
    const samples = music(movie.duration);
    const frames = movie.duration * fps;
    for (let i = 0; i < frames; i++) {
      const t = i / fps;
      if (i % 15 === 0) {
        const sample = new AudioSample({
          data: samples.subarray(t * rate, (t + 0.5) * rate),
          format: 'f32',
          numberOfChannels: 1,
          sampleRate: rate,
          timestamp: t,
        });
        try {
          await audio.add(sample);
        } finally {
          sample.close();
        }
      }
      draw(ctx, movie, t, logo);
      await video.add(t, 1 / fps);
      if (i % 6 === 0) self.postMessage({ progress: Math.floor((i * 100) / frames) });
    }
    await output.finalize();
    self.postMessage({
      file: new Blob([target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' }),
    });
  } catch {
    self.postMessage({ fallback: true });
  }
};
