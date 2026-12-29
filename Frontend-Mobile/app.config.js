// app.json has the settings. This only stops a build for other people that would not reach the real server, or that would
// send passwords without encryption. If the server ever moves, change the address here and in eas.json.
const server = 'https://moneymanager-yt2i.onrender.com'

module.exports = ({ config }) => {
  if (process.env.EAS_BUILD && process.env.EXPO_PUBLIC_API_URL !== server)
    throw new Error('Set EXPO_PUBLIC_API_URL in eas.json to ' + server + ', without a / at the end.')
  return config
}
