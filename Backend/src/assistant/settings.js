/** What the assistant may do for someone. Sending anything to the AI service starts with their yes. */
const defaults = {
  on: true,
  cloud: false,
  automatic: true,
  history: true,
  suggest: true,
  observe: true,
  repeats: true,
}
const names = Object.keys(defaults)
/** Goes up when the text to agree to says something new. Whoever agreed to an older one is asked again. */
const terms = 2
function settingsOf({ assistant = {} }) {
  const settings = Object.fromEntries(names.map((name) => [name, assistant[name] ?? defaults[name]]))
  // Nothing leaves the server for someone who switched the assistant off.
  settings.cloud = settings.on && settings.cloud && assistant.terms === terms
  settings.automatic = settings.cloud && settings.automatic
  return settings
}

module.exports = { names, terms, settingsOf }
