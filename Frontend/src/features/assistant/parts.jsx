import { lazy, Suspense } from 'react'
import { assistantSheet, chatPage } from './load.js'

const ChatPage = lazy(chatPage)
const AssistantSheet = lazy(assistantSheet)

export const LazyChat = () => (
  <Suspense>
    <ChatPage />
  </Suspense>
)
export const LazySheet = (props) => (
  <Suspense>
    <AssistantSheet {...props} />
  </Suspense>
)
