import { Feature } from './special';
import styles from './special.module.css';
import Image from 'next/image';

export const stageClass = styles.preview;

export function Preparing() {
  return (
    <Feature>
      <div className={stageClass} role="status">
        <div className="flex aspect-[9/16] w-full flex-col items-center justify-center rounded-2xl bg-[#191536] text-white">
          <Image
            src="/logo/web-app-manifest-512x512.png"
            unoptimized
            alt=""
            width={92}
            height={92}
          />
          <span className="text-xl font-bold">DaySynth</span>
          <span className="mt-10 flex items-center gap-2 text-sm">
            <span
              className="loading loading-spinner loading-sm text-[#dcff72] motion-reduce:animate-none"
              aria-hidden="true"
            />
            動画を準備中…
          </span>
        </div>
        <div className="flex h-10 items-center" aria-hidden="true">
          <div className="h-1 w-full rounded-full bg-white/30" />
        </div>
        <div className="flex gap-2" aria-hidden="true">
          <div className="h-11 flex-1 rounded-md bg-white/15" />
          <div className="h-11 flex-1 rounded-md bg-white/15" />
        </div>
      </div>
    </Feature>
  );
}
