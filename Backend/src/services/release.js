// Which phone app is the newest, and which is too old. The website needs none of this, because it is always the newest.
const { check } = require('../middlewares/access')

/** Without any settings nobody is asked to do anything. */
const nothing = { latest: null, minimum: { build: 0 }, url: '', notes: '' }
const isBuild = (text) => /^[1-9]\d{0,8}$/.test(text)

/**
 * The settings of the host. A mistake in them never keeps the server from starting, and never asks people for an app that
 * they cannot get: whatever is wrong does not count, and `warning` says why.
 */
function readRelease(env) {
  const setting = (name) => env[name]?.trim() ?? ''
  const [latest, minimum, url] = ['APP_LATEST', 'APP_MINIMUM_BUILD', 'APP_URL'].map(setting)
  if (!latest && !minimum && !url) return { release: nothing, warning: '' }
  const [, version, build] = /^(\d+(?:\.\d+){1,2}) ?\((\d+)\)$/.exec(latest) ?? []
  if (!isBuild(build))
    return {
      release: nothing,
      warning: 'APP_LATEST has to be the version and the build, such as "2.1.0 (15)".',
    }
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:')
    return {
      release: nothing,
      warning: 'APP_URL has to be the https address where people get the new app.',
    }
  const release = {
    latest: { version, build: Number(build) },
    minimum: { build: 0 },
    url,
    notes: setting('APP_NOTES').slice(0, 300),
  }
  if (!minimum) return { release, warning: '' }
  if (!isBuild(minimum) || Number(minimum) > release.latest.build)
    return {
      release,
      warning:
        'APP_MINIMUM_BUILD has to be a build number that is not higher than the one in APP_LATEST. It does not count.',
    }
  return { release: { ...release, minimum: { build: Number(minimum) } }, warning: '' }
}

/**
 * The build of the Android app that asks, from `X-App: android 2.0.0 (12)`. Version 1 does not say it yet, so nothing
 * means 0. An app that is only being tried out has no build of its own, and neither has any other kind of phone.
 */
function buildOf(req) {
  const app = req.get('x-app')
  if (!app) return 0
  return Number(/^android \S{1,20} \((\d{1,9})\)/.exec(app)?.[1] ?? Infinity)
}

/**
 * Only signing in may be refused like this, because nothing waits to be saved there. Never use it for a save: version 1
 * throws away what the server refuses.
 */
const newEnough = (config) => (req, res, next) => {
  const { minimum } = config.release ?? nothing
  const isOld = req.native && buildOf(req) < minimum.build
  check(!isOld, 'Install the new version of MoneyManager to sign in.', 400, 'UPDATE_APP')
  next()
}

module.exports = { newEnough, nothing, readRelease }
