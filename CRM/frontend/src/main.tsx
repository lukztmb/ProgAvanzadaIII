import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ThemeProvider, CssBaseline } from '@mui/material'
import { setupIonicReact } from '@ionic/react'
import { theme } from './presentation/theme/theme'
import App from './presentation/App.tsx'

/* Ionic Core & Layout CSS */
import '@ionic/react/css/core.css'
import '@ionic/react/css/normalize.css'
import '@ionic/react/css/structure.css'
import '@ionic/react/css/typography.css'
import '@ionic/react/css/padding.css'
import '@ionic/react/css/text-alignment.css'

/* Ionic Theme Customization */
import './presentation/theme/ionic-theme.css'

import './index.css'
import './presentation/theme/ionic-mobile.css'

setupIonicReact({
  mode: 'md',
})

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>,
)
