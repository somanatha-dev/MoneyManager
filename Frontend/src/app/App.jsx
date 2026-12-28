import { lazy, Suspense, useEffect, useState } from 'react'
import { Ledger } from './Ledger.jsx'

const Connected = lazy(() => import('./Connected.jsx'))
const Preview = lazy(() => import('../features/preview/Preview.jsx'))
const inPreview = () => /^#Preview(?:\/|$)/.test(location.hash)

export default function App() {
  const [preview, setPreview] = useState(inPreview)
  const [question, setQuestion] = useState('')
  useEffect(() => {
    function follow() {
      setPreview(inPreview())
      if (!inPreview()) setQuestion('')
    }
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [])
  // A question typed in the demo is answered in the preview, from sample data.
  function openChat(text = '') {
    setQuestion(text)
    location.assign('#Preview/Ask')
  }
  if (!preview && document.documentElement.dataset.server === 'personal') {
    return (
      <Suspense fallback={null}>
        <Connected />
      </Suspense>
    )
  }
  if (!preview) return <Ledger openChat={openChat} />
  return (
    <Suspense fallback={<p role="status">Opening sample data…</p>}>
      <Preview question={question} />
    </Suspense>
  )
}
