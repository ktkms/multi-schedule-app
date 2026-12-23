import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize,
  Minimize,
  Check,
  Play,
  Pause,
  EyeOff,
  Download,
  Share2,
  RotateCcw,
} from 'lucide-react';
import { plan, type Entry, type Movie } from './model';
import { draw } from './draw';
import { rate, music } from './music';
import { encode, RecordingInterrupted } from './save';
import { Feature } from './special';
import styles from './special.module.css';
import { stageClass } from './stage';

function supportsShare(file: File) {
  try {
    return (
      typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true
    );
  } catch {
    return false;
  }
}

function Preview({
  movie,
  logo,
  samples,
  audio,
  edit,
  label,
}: {
  movie: Movie;
  logo: ImageBitmap | null;
  samples: Float32Array<ArrayBuffer>;
  audio: () => Promise<AudioContext>;
  edit: () => void;
  label: string;
}) {
  const screen = useRef<HTMLDivElement>(null);
  const [native, setNative] = useState(false);
  const [fallback, setFallback] = useState(false);
  const expanded = native || fallback;
  useEffect(() => {
    const sync = () => setNative(document.fullscreenElement === screen.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  useEffect(() => {
    if (!fallback) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFallback(false);
    };
    document.addEventListener('keydown', close);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener('keydown', close);
    };
  }, [fallback]);
  async function toggleScreen() {
    if (fallback) {
      setFallback(false);
      return;
    }
    if (native) {
      await document.exitFullscreen();
      return;
    }
    const element = screen.current;
    if (!element) return;
    if (element.requestFullscreen && document.fullscreenEnabled) {
      try {
        await element.requestFullscreen();
        return;
      } catch {
        /* 端末内の全画面表示に切り替える */
      }
    }
    setFallback(true);
  }
  const ref = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<{ url: string; file: File; share: boolean } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState('');
  const task = useRef<AbortController | null>(null);
  const source = useRef<AudioBufferSourceNode | null>(null);
  const frame = useRef(0);
  const image = useRef(logo);
  const link = useRef('');
  const ticket = useRef(0);

  function stop() {
    ticket.current++;
    cancelAnimationFrame(frame.current);
    source.current?.stop();
    source.current?.disconnect();
    source.current = null;
  }
  useEffect(
    () => () => {
      stop();
      task.current?.abort();
      if (link.current) URL.revokeObjectURL(link.current);
    },
    [],
  );
  useEffect(() => {
    image.current = logo;
    if (!playing && ref.current) {
      const t = position === 0 ? 1.25 : position >= movie.duration ? movie.duration - 1 : position;
      draw(
        ref.current.getContext('2d')!,
        movie,
        t,
        logo,
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      );
    }
  }, [logo, movie, playing, position]);
  async function play() {
    stop();
    if (playing) {
      setPlaying(false);
      return;
    }
    setError('');
    const id = ticket.current;
    try {
      const context = await audio();
      if (id !== ticket.current || !ref.current) return;
      const c = ref.current.getContext('2d')!;
      const from = position >= movie.duration ? 0 : position;
      const node = context.createBufferSource();
      node.buffer = context.createBuffer(1, samples.length, rate);
      node.buffer.copyToChannel(samples, 0);
      node.connect(context.destination);
      source.current = node;
      const start = context.currentTime;
      node.start(start, from);
      setPlaying(true);
      const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
      let previous = -1;
      function tick() {
        const t = context.currentTime - start + from;
        if (t >= movie.duration) {
          stop();
          setPosition(movie.duration);
          setPlaying(false);
          return;
        }
        const index = Math.floor(t * 30);
        if (index !== previous) {
          draw(c, movie, t, image.current, motion.matches);
          previous = index;
          if (index % 3 === 0) setPosition(t);
        }
        frame.current = requestAnimationFrame(tick);
      }
      tick();
    } catch {
      setError('音声を再生できませんでした。');
    }
  }
  async function save() {
    stop();
    setPlaying(false);
    setProgress(0);
    setError('');
    const controller = new AbortController();
    task.current = controller;
    try {
      const context = await audio();
      controller.signal.throwIfAborted();
      const blob = await encode(movie, logo, context, samples, controller.signal, setProgress);
      if (!blob.size) throw Error();
      if (controller.signal.aborted) return;
      const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([blob], 'DaySynth-' + movie.year + '.' + ext, { type: 'video/' + ext });
      link.current = URL.createObjectURL(file);
      setResult({ url: link.current, file, share: supportsShare(file) });
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          error instanceof RecordingInterrupted
            ? '書き出しを中断しました。この画面を開いたまま再度お試しください。'
            : '動画を書き出せませんでした。別のブラウザでお試しください。',
        );
    } finally {
      if (!controller.signal.aborted) setProgress(null);
    }
  }
  async function share() {
    if (!result?.share || sharing) return;
    setSharing(true);
    try {
      await navigator.share({ files: [result.file] });
    } catch (reason) {
      if (typeof reason === 'object' && reason && 'name' in reason && reason.name === 'AbortError')
        return;
      setResult({ ...result, share: false });
      setError('共有できませんでした。ダウンロードをご利用ください。');
    } finally {
      setSharing(false);
    }
  }
  const guide =
    result?.share && result.file.type === 'video/mp4' && /iPhone/i.test(navigator.userAgent);
  const done = position >= movie.duration;
  const name = playing ? '一時停止' : done ? 'もう一度見る' : '再生';
  return (
    <div className={stageClass}>
      <div ref={screen} className={fallback ? styles.fallback : styles.screen}>
        <button
          type="button"
          className="relative block w-full cursor-pointer overflow-hidden rounded-2xl"
          onClick={play}
          aria-label={name}
          data-testid="recap-play"
          disabled={progress !== null}
        >
          <canvas
            ref={ref}
            width={720}
            height={1280}
            className="block aspect-[9/16] w-full"
            aria-label={movie.year + '年の振り返り動画'}
          />
          {!playing && progress === null && (
            <span className="absolute bottom-[9%] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-white p-3 text-sm font-bold text-[#191536]">
              {done ? <RotateCcw size={18} /> : <Play size={18} fill="currentColor" />}
              {!done && name}
            </span>
          )}
        </button>
        {progress !== null ? (
          <div className="flex h-10 items-center gap-3">
            <progress
              aria-label="動画の書き出し"
              className="progress progress-primary h-2 flex-1"
              max={100}
              value={progress}
            />
            <span className="text-sm tabular-nums">{progress}%</span>
          </div>
        ) : (
          <div className="flex h-10 items-center gap-2">
            <button
              aria-label={name}
              onClick={play}
              className="btn btn-ghost btn-sm btn-circle"
              disabled={progress !== null}
            >
              {playing ? <Pause size={17} /> : done ? <RotateCcw size={17} /> : <Play size={17} />}
            </button>
            <input
              aria-label="再生位置"
              type="range"
              min={0}
              max={movie.duration}
              step={0.01}
              value={position}
              onChange={(e) => {
                stop();
                setPlaying(false);
                setPosition(Number(e.target.value));
              }}
              className="accent-primary h-6 min-w-0 flex-1 cursor-pointer"
            />
            <span className="text-xs tabular-nums">
              {Math.floor(position)} / {Math.floor(movie.duration)}秒
            </span>
            <button
              type="button"
              data-testid="recap-fullscreen"
              className="btn btn-ghost btn-circle btn-sm"
              aria-label={expanded ? '全画面を閉じる' : '全画面で見る'}
              onClick={toggleScreen}
            >
              {expanded ? <Minimize size={18} /> : <Maximize size={18} />}
            </button>
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          className="btn btn-outline flex-1 gap-1 px-1 text-xs"
          data-testid="recap-edit"
          onClick={() => {
            stop();
            setPlaying(false);
            edit();
          }}
        >
          <EyeOff size={16} className="max-[360px]:hidden" />
          {label}
        </button>
        {result?.share ? (
          <button
            className="btn btn-primary flex-1 px-2"
            data-testid="recap-share"
            onClick={share}
            disabled={sharing}
          >
            <Share2 size={17} />
            保存・共有
          </button>
        ) : result ? (
          <a
            className="btn btn-primary flex-1 px-2"
            data-testid="recap-download"
            href={result.url}
            download={result.file.name}
          >
            <Download size={17} />
            ダウンロード
          </a>
        ) : (
          <button
            className="btn btn-primary flex-1 px-2"
            data-testid="recap-encode"
            onClick={save}
            disabled={progress !== null}
          >
            {progress === null ? '動画を書き出す' : '書き出し中…'}
          </button>
        )}
      </div>
      {guide && <p className="mt-2 text-center text-sm">共有メニューで「ビデオを保存」を選択</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export default function Player({ year, entries }: { year: number; entries: Entry[] }) {
  const [excluded, setExcluded] = useState(new Set<string>());
  const [editing, setEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedOnly, setSelectedOnly] = useState(false);
  const movie = useMemo(() => plan(entries, year, excluded), [entries, year, excluded]);
  const [logo, setLogo] = useState<ImageBitmap | null>(null);
  const samples = useMemo(() => music(movie.duration), [movie.duration]);
  const context = useRef<AudioContext | null>(null);
  async function audio() {
    const ctx = (context.current ??= new AudioContext());
    await ctx.resume();
    return ctx;
  }
  useEffect(() => {
    let gone = false;
    let bitmap: ImageBitmap | undefined;
    fetch('/logo/web-app-manifest-512x512.png')
      .then((r) => r.blob())
      .then((b) => createImageBitmap(b))
      .then((img) => {
        if (gone) img.close();
        else {
          bitmap = img;
          setLogo(img);
        }
      })
      .catch(() => {});
    return () => {
      gone = true;
      bitmap?.close();
      void context.current?.close();
      context.current = null;
    };
  }, []);
  const filter = search.trim().normalize('NFKC').toLowerCase();
  const visible = entries.filter(
    (e) =>
      (!selectedOnly || excluded.has(e.id)) &&
      (e.title + ' ' + e.date.slice(5).replace('-', '/'))
        .normalize('NFKC')
        .toLowerCase()
        .includes(filter),
  );
  const all = visible.every((e) => excluded.has(e.id));
  function toggle(ids: string[], remove: boolean) {
    const next = new Set(excluded);
    for (const id of ids) {
      if (remove) next.delete(id);
      else next.add(id);
    }
    setExcluded(next);
  }
  const empty = movie.events.length === 0;
  const preview = empty ? (
    <div className="grid min-h-48 place-items-center">動画に含めるイベントがありません</div>
  ) : (
    <Preview
      key={JSON.stringify([...excluded])}
      movie={movie}
      logo={logo}
      samples={samples}
      audio={audio}
      edit={() => setEditing(!editing)}
      label={
        editing ? '動画に戻る' : excluded.size ? '除外中 ' + excluded.size + '件' : '動画から除外'
      }
    />
  );
  return (
    <Feature
      movie={movie}
      editing={editing}
      editor={
        editing && (
          <section
            className={
              styles.editor + ' mx-auto flex h-[calc(100dvh-7rem)] w-full max-w-md flex-col gap-3'
            }
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">動画から除外</h2>
              <button
                className="btn btn-primary btn-sm"
                data-testid="recap-done"
                disabled={empty}
                onClick={() => {
                  setEditing(false);
                  setSearch('');
                  setSelectedOnly(false);
                }}
              >
                <Check size={16} />
                完了
              </button>
            </div>
            <p role="status" className="text-sm">
              {empty
                ? '1件以上戻すと動画を作成できます。'
                : '動画に含めるイベント：' + movie.events.length + '件'}
            </p>
            {entries.length > 6 && (
              <input
                type="search"
                aria-label="イベントを検索"
                placeholder="イベント名・日付で検索"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input w-full"
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-1">
              <button
                className="btn btn-sm"
                aria-pressed={selectedOnly}
                onClick={() => setSelectedOnly(!selectedOnly)}
              >
                {selectedOnly ? '全件を表示' : '除外中のみ表示（' + excluded.size + '件）'}
              </button>
              <button
                disabled={!visible.length}
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  toggle(
                    visible.map((e) => e.id),
                    all,
                  )
                }
              >
                {filter
                  ? all && visible.length
                    ? '検索結果を戻す'
                    : '検索結果を除外'
                  : all && visible.length
                    ? 'すべて戻す'
                    : 'すべて除外'}
              </button>
            </div>
            <div
              key={filter + String(selectedOnly)}
              className="divide-base-300 min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain"
            >
              {!visible.length && (
                <p className="py-6 text-center text-sm">該当するイベントはありません</p>
              )}
              {visible.map((e) => (
                <label key={e.id} className="flex cursor-pointer items-center gap-3 py-3">
                  <input
                    type="checkbox"
                    className="checkbox checkbox-primary shrink-0"
                    checked={excluded.has(e.id)}
                    onChange={() => toggle([e.id], excluded.has(e.id))}
                  />
                  <span className="min-w-0 break-all">
                    <span className="block text-xs opacity-75">
                      {e.date.slice(5).replace('-', '/')} ・{' '}
                      {e.made && e.answered ? '作成・回答' : e.made ? '作成' : '回答'}
                    </span>
                    {e.title}
                    {excluded.has(e.id) && (
                      <span className="text-primary block text-sm">動画から除外中</span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </section>
        )
      }
    >
      {preview}
    </Feature>
  );
}
