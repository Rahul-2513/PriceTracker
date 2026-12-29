import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import store from './store'
import './index.css'
import './animations.css'
import App from './App.jsx'

// Apply cached theme immediately before first render to avoid flash
try {
  const cachedTheme = localStorage.getItem('spt_theme');
  if (cachedTheme === 'dark') {
    document.documentElement.classList.add('dark');
  } else if (cachedTheme === 'light') {
    document.documentElement.classList.remove('dark');
  } else {
    const legacy = localStorage.getItem('spt_user_preferences_v1');
    if (legacy && JSON.parse(legacy)?.theme === 'dark') {
      document.documentElement.classList.add('dark');
    }
  }
} catch {
  // Ignore localStorage errors
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
)
