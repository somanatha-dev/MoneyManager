import { createRoot } from 'react-dom/client'
import './styles/index.css'
import { App } from './app/App.jsx'
import { start } from './app/session.js'
import { Safe, Trouble } from './app/Trouble.jsx'

const root = createRoot(document.getElementById('root'))
start().then(
  () =>
    root.render(
      <Safe>
        <App />
      </Safe>
    ),
  (error) => root.render(<Trouble title="Not connected">{error.message}</Trouble>)
)
