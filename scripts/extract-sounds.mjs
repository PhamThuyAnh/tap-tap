/* Moves every base64 audio data URI out of the hand-off into real files:
   - the recorded drum one-shots (SampleFocus, "Acoustic Drum Kit" collection) from reference/taptap-demo.html → public/sounds/drums/<voice>.mp3 + manifest.json */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HANDOFF = path.join(ROOT, 'tap-tap-design-handoff/design-handoff');
const DEMO = path.join(HANDOFF, 'reference/taptap-demo.html');

function extract(text, marker) {
  const at = text.indexOf(marker);
  if (at < 0) throw new Error('marker not found: ' + marker);
  const start = text.indexOf('{', at);
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('unbalanced object after ' + marker);
}
function writeAll(map, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const manifest = {};
  let bytes = 0;
  for (const [key, uri] of Object.entries(map)) {
    const m = /^data:audio\/([a-z0-9-]+);base64,(.*)$/s.exec(uri);
    if (!m) throw new Error('not an audio data URI: ' + key);
    const buf = Buffer.from(m[2], 'base64');
    const name = key + (m[1] === 'mpeg' ? '.mp3' : '.' + m[1]);
    fs.writeFileSync(path.join(dir, name), buf);
    manifest[key] = name;
    bytes += buf.length;
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return { n: Object.keys(manifest).length, kb: Math.round(bytes / 1024) };
}

if (fs.existsSync(DEMO)) {
  const demo = fs.readFileSync(DEMO, 'utf8');
  const drums = writeAll(extract(demo, 'window.TapTap.setDrumSamples('), path.join(ROOT, 'public/sounds/drums'));
  console.log(`drum samples: ${drums.n} files, ${drums.kb} KB → public/sounds/drums/`);
} else {
  console.log('reference/taptap-demo.html not found: drum samples skipped (the app falls back to its synth voices)');
}
