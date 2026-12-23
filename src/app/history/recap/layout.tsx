import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'あなたの一年。 | DaySynth',
  description: '作成・回答したイベントを振り返る、あなただけの年間動画。',
};

export default function RecapLayout({ children }: { children: ReactNode }) {
  return children;
}
