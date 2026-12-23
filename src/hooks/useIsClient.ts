import { useSyncExternalStore } from 'react';

const emptySubscribe = () => () => {};

/** SSR と初回ハイドレーションで一致するクライアントマウント判定フック。 */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}
