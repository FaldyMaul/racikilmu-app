import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig, MotionGlobalConfig } from 'motion/react';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/shell.css';
import './styles/pages.css';
import './styles/guide.css';
import './styles/app.css';
import './styles/editor.css';
import './styles/round4.css';
import './styles/round6.css';
import './styles/round7.css';
import './styles/round8.css';
import './styles/round9.css';
import { App } from './App';

// `?static` skips entrance animations (screenshots, print, review recordings).
if (new URLSearchParams(window.location.search).has('static')) MotionGlobalConfig.skipAnimations = true;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
    </MotionConfig>
  </StrictMode>,
);
