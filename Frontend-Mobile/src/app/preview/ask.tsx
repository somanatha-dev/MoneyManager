import { useLocalSearchParams } from 'expo-router'
import { Chat } from '@/features/preview/Chat'

export default function Ask() {
  const { question } = useLocalSearchParams<{ question?: string }>()
  return <Chat question={question} />
}
