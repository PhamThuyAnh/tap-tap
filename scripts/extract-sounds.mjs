/* Moves every base64 audio data URI out of the hand-off into real files:
   - the spoken counts (Piper TTS "Lessac") from bundle.js VOICE_COUNTS → public/sounds/voice/<word>.mp3 (shipped)
   - the recorded drum one-shots (SampleFocus) from reference/taptap-demo.html → sounds-private/<voice>.mp3 + manifest.json
     (git-ignored: licensed for use inside the app only, never offered for download) */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HANDOFF = path.join(ROOT, 'tap-tap-design-handoff/design-handoff');
const BUNDLE = path.join(HANDOFF, 'design-system/components/bundle.js');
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

const bundle = fs.readFileSync(BUNDLE, 'utf8');
const voice = writeAll(extract(bundle, 'var VOICE_COUNTS ='), path.join(ROOT, 'public/sounds/voice'));
console.log(`voice counts: ${voice.n} files, ${voice.kb} KB → public/sounds/voice/`);

if (fs.existsSync(DEMO)) {
  const demo = fs.readFileSync(DEMO, 'utf8');
  const drums = writeAll(extract(demo, 'window.TapTap.setDrumSamples('), path.join(ROOT, 'sounds-private'));
  console.log(`drum samples: ${drums.n} files, ${drums.kb} KB → sounds-private/ (git-ignored)`);
} else {
  console.log('reference/taptap-demo.html not found: drum samples skipped (the app falls back to its synth voices)');
}
