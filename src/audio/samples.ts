import { setDrumSamples, type DrumVoiceId, type SampleMap } from './drums';

/* Recorded one-shots (SampleFocus standard licence: used inside this app only, not offered for download).
   They are not part of the public repo: `npm run sounds` extracts them into the git-ignored `sounds-private/`, which the
   Vite plugin serves (dev) or copies into dist/ (local build) under sounds/drums/. When the manifest is missing — the
   public GitHub Pages build — every piece keeps its synthesised voice. */
export async function loadPrivateSamples(baseUrl: string): Promise<DrumVoiceId[]> {
  const dir = baseUrl + 'sounds/drums/';
  try {
    const r = await fetch(dir + 'manifest.json', { cache: 'no-cache' });
    if (!r.ok) return [];
    const manifest = (await r.json()) as Record<string, string>;
    const map: SampleMap = {};
    for (const [k, file] of Object.entries(manifest)) if (typeof file === 'string') map[k as DrumVoiceId] = dir + file;
    setDrumSamples(map);
    return Object.keys(map) as DrumVoiceId[];
  } catch {
    return [];
  }
}
