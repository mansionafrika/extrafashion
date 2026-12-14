import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/react';
import App from './App';
import './index.css';

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {publishableKey ? (
      <ClerkProvider publishableKey={publishableKey}>
        <App />
      </ClerkProvider>
    ) : (
      <main style={{ padding: '2rem', fontFamily: 'sans-serif' }}>
        Missing VITE_CLERK_PUBLISHABLE_KEY. Configure the Clerk publishable key
        in the environment and rebuild.
      </main>
    )}
  </StrictMode>
);
