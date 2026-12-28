// Sample accounts for the Profile and People screens. There is no sign-in or server yet: changes stay
// in this browser and are never sent. Replace these with real accounts when the backend arrives.
export const roles = ['Member', 'Admin']
export const roleNotes = {
  Member: 'A member uses only their own account.',
  Admin: 'An admin can also create accounts, but never sees another person’s money.',
}
export const sampleMe = {
  name: 'Divya Rao',
  email: 'divya@example.com',
  phone: '+91 90000 00000',
  role: 'Admin',
}
export const samplePeople = () => [
  { id: 'arjun', name: 'Arjun Mehta', email: 'arjun@example.com', role: 'Member', on: true, tint: 'car' },
  { id: 'sara', name: 'Sara Khan', email: 'sara@example.com', role: 'Member', on: true, tint: 'fruit' },
  { id: 'kabir', name: 'Kabir Das', email: 'kabir@example.com', role: 'Member', on: false, tint: 'veg' },
  { id: 'meera', name: 'Meera Iyer', email: 'meera@example.com', role: 'Member', on: true, tint: 'n1', invited: true },
]
/** Colours for the initials of new people, one after another. */
export const tints = ['n2', 'n3', 'n4', 'dining', 'car', 'fruit', 'veg', 'n1']

export const initials = (name) =>
  name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?'
export const firstName = (name) => name.trim().split(/\s+/)[0] || ''
export const validEmail = (email) => /^\S+@\S+\.\S+$/.test(email.trim())
export const personStatus = (person) =>
  !person.on ? 'Access is off' : person.invited ? 'Not joined yet' : person.email

export const createPerson = (people, id, { name, email, role }) => ({
  id,
  name: name.trim(),
  email: email.trim(),
  role,
  on: true,
  invited: true,
  tint: tints[people.length % tints.length],
})

// Made up from the account id, so one person always gets the same sample link.
export const inviteLink = (person) =>
  'moneymanager.example/j/' + person.id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase()
