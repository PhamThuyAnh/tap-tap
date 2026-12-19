import { setDrumSamples, type DrumVoiceId, type SampleMap } from './drums';

/* Recorded one-shots (SampleFocus), shipped in public/sounds/drums/ with their manifest (`npm run sounds` re-extracts
   them from the design hand-off). A piece missing from the manifest keeps its synthesised voice. */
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
