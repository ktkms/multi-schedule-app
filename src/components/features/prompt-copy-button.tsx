'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface PromptCopyButtonProps {
  readonly text: string;
  readonly label?: string;
}

/**
 * プロンプト例やエンドポイントURLをクリップボードへコピーする最小クライアント部品。
 */
export default function PromptCopyButton({ text, label = 'コピー' }: PromptCopyButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="btn btn-ghost btn-xs border-base-300 border font-normal"
      aria-label={copied ? 'コピーしました' : `${label}をコピー`}
    >
      {copied ? (
        <>
          <Check className="text-primary h-3.5 w-3.5" aria-hidden />
          <span>コピー済み</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" aria-hidden />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
