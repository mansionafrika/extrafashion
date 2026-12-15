import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {supabaseUrl && publishableKey ? (
      <App />
    ) : (
      <main style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
        Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in the
        environment, then rebuild.
      </main>
    )}
  </StrictMode>
);
