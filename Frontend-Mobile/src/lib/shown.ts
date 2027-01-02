/** What was opened last, for error reports. It is set before a page or sheet is drawn, because that may be what breaks. */
export const shown = { page: 'Home', sheet: '' }

const names: Record<string, string> = {
  index: 'Home',
  home: 'Home',
  activity: 'Activity',
  plan: 'Plan',
  bills: 'Bills',
  reports: 'Reports',
  profile: 'Profile',
  people: 'People',
  // The super admin page opens on this one.
  control: 'Overview',
  overview: 'Overview',
  controls: 'Controls',
  health: 'Health',
  you: 'You',
  ask: 'Ask',
}
/** `route` is the name of the file in src/app. */
export function showPage(route = 'index') {
  shown.page = names[route.toLowerCase()] ?? 'Home'
}
export function showSheet(kind = '') {
  shown.sheet = kind
}
