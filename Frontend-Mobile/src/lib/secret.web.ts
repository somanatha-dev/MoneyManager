// The browser version is only for trying the app out while it is being made. It forgets with the tab.
const safe = (name: string) => ({
  read: (): string | null => sessionStorage.getItem(name),
  write: (value: string) => sessionStorage.setItem(name, value),
  remove: () => sessionStorage.removeItem(name),
})

export const secret = safe('moneymanager.session')
export const deviceSafe = safe('moneymanager.device')
export const lockSafe = safe('moneymanager.lock')
