import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
/* self-hosted fonts (the licensed Lufga / Avenir are only names in the stacks and load when installed locally) */
import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/lexend';
import '@fontsource-variable/nunito-sans';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/noto-music';
import './styles/tokens.css';
import './styles/components.css';
import './styles/app.css';
import { installAudioWarmup } from '@/audio/context';
import { loadPrivateSamples } from '@/audio/samples';
import { setVoiceBase } from '@/audio/voice';
import { installTips } from '@/lib/tips';
import { App } from './app/App';

const BASE = import.meta.env.BASE_URL;

installTips();
installAudioWarmup();
setVoiceBase(BASE + 'sounds/voice/');
void loadPrivateSamples(BASE);

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
