// Fetched when they are needed, because the pages do not wait for them.
export const chatPage = () => import('./ChatPage.jsx')
export const assistantSheet = () => import('./AssistantSheet.jsx')
/** Fetches them while nothing else is going on, so that they open at once. */
export const prepareChat = () => Promise.allSettled([chatPage(), assistantSheet()])
