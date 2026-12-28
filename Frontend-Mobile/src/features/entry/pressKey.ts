/** Adds one key to the typed amount, and refuses anything that would not be a valid amount. */
export function pressKey(value: string, key: string) {
  if (key === 'back') return value.slice(0, -1)
  const next = value === '0' && key !== '.' ? key.replace('00', '0') : (value || (key === '.' ? '0' : '')) + key
  if (next === '00') return '0'
  return /^\d{0,10}(\.\d{0,2})?$/.test(next) ? next : value
}
