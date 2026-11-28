import { useEffect, useRef } from 'react';

/* One player at a time. claimPlayback(id) announces that `id` started; usePlaybackClaim(id, playing, stop) stops this
   player when another one starts or when the app switches page ('*' stops everyone). */
export function claimPlayback(id: string): void {
  try {
    window.dispatchEvent(new CustomEvent('tt:play', { detail: id }));
  } catch {
    /* old browsers */
  }
}

export function usePlaybackClaim(id: string, playing: boolean, stop: () => void): void {
  const stopRef = useRef(stop);
  stopRef.current = stop;
  useEffect(() => {
    if (playing) claimPlayback(id);
  }, [playing]);
  useEffect(() => {
    const on = (e: Event): void => {
      if ((e as CustomEvent<string>).detail !== id) stopRef.current();
    };
    window.addEventListener('tt:play', on);
    return () => window.removeEventListener('tt:play', on);
  }, []);
}
