import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
// the 3D venue is the slowest thing to arrive: start fetching its code now, in parallel
// with the rest of the page (the Venue component picks up the same module)
void import('./three/venue')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
