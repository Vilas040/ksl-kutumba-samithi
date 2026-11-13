import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/wix-madefor-text/latin-400.css';
import '@fontsource/wix-madefor-text/latin-500.css';
import '@fontsource/wix-madefor-text/latin-600.css';
import '@fontsource/wix-madefor-text/latin-700.css';
import '@fontsource/wix-madefor-display/latin-600.css';
import '@fontsource/wix-madefor-display/latin-700.css';
import '@fontsource/wix-madefor-display/latin-800.css';
import '@fontsource/noto-sans-kannada/kannada-400.css';
import '@fontsource/noto-sans-kannada/kannada-600.css';
import '@fontsource/noto-sans-kannada/kannada-700.css';
import './index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
