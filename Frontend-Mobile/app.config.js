// app.json has the settings. This only stops a build for other people that could not reach the server, or that would
// send passwords without encryption.
module.exports = ({ config }) => {
  const address = process.env.EXPO_PUBLIC_API_URL ?? ''
  if (process.env.EAS_BUILD && !/^https:\/\/[^/]+$/.test(address))
    throw new Error('Set EXPO_PUBLIC_API_URL in eas.json to the https address of the server, without a / at the end.')
  return config
}
