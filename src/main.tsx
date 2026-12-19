import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { RenderCanvasPage } from './engine/RenderCanvasPage.tsx';
import './index.css';

const isRenderMode = new URLSearchParams(window.location.search).get('renderMode') === '1';

createRoot(document.getElementById('root')!).render(
  isRenderMode ? <RenderCanvasPage /> : <App />
);
