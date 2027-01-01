import { createRoot } from 'react-dom/client'
import './styles/index.css'
import { App } from './app/App.jsx'
import { start } from './app/session.js'
import { arrived } from './app/several.js'
import { Safe, Trouble } from './app/Trouble.jsx'
import { Picker } from './features/accounts/Picker.jsx'

const root = createRoot(document.getElementById('root'))
function draw(page) {
  root.render(page)
  // After the first picture of it.
  requestAnimationFrame(() => requestAnimationFrame(arrived))
}
// index.html has asked already, unless there are several accounts to choose from.
if (!window.opening) draw(<Picker />)
else
  start().then(
    () =>
      draw(
        <Safe>
          <App />
        </Safe>
      ),
    (error) => draw(<Trouble title="Not connected">{error.message}</Trouble>)
  )
