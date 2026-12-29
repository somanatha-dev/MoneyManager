import { Redirect } from 'expo-router'

/** An address that leads nowhere, for example from an old link, opens Home. */
export default function NotFound() {
  return <Redirect href="/" />
}
