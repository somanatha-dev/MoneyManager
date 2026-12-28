// The browser version is only for trying the app out while it is being made. It forgets with the tab.
const name = 'moneymanager.session'

export const secret = {
  read: (): string | null => sessionStorage.getItem(name),
  write: (value: string) => sessionStorage.setItem(name, value),
  remove: () => sessionStorage.removeItem(name),
}
