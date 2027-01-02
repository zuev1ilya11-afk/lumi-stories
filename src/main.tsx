import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { AudioSession } from './features/audio/useReaderAudio';
import './styles/tokens.css';
import './styles/global.css';
import './styles/story.css';
import './styles/chat.css';
import './styles/library.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <StrictMode>
    <AudioSession><App /></AudioSession>
  </StrictMode>,
);
