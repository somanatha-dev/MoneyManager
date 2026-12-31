// Text on a PDF page in any script of India. Each script has a font of its own, and a line can have several of them.
const path = require('node:path')

const file = (name) => path.join(__dirname, 'fonts', name + '.ttf')
const files = {
  text: file('DMSans_400Regular'),
  strong: file('DMSans_600SemiBold'),
  title: file('Manrope_600SemiBold'),
}
/** Each of them has its own 128 places in Unicode. */
const scripts = [
  ['Devanagari', 0x0900],
  ['Bengali', 0x0980],
  ['Gurmukhi', 0x0a00],
  ['Gujarati', 0x0a80],
  ['Oriya', 0x0b00],
  ['Tamil', 0x0b80],
  ['Telugu', 0x0c00],
  ['Kannada', 0x0c80],
  ['Malayalam', 0x0d00],
]
const scriptOf = (point) => scripts.find(([, start]) => point >= start && point < start + 0x80)?.[0]
/** They join letters, or end a sentence, and belong to the script around them. */
const joins = (point) => point === 0x200c || point === 0x200d || point === 0x0964 || point === 0x0965
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** Writes on `doc`. `missing` is true once a letter had to be left out because no font has it. */
function createWriter(doc) {
  for (const [name, source] of Object.entries(files)) doc.registerFont(name, source)
  const ready = new Set(Object.keys(files))
  /** Opened only when a word needs it. */
  function use(name) {
    if (!ready.has(name)) {
      doc.registerFont(name, file(`NotoSans${name}_400Regular`))
      ready.add(name)
    }
    return doc.font(name)
  }
  const state = { missing: false }
  const known = new Map()
  /** Whether a font has the letter. Pictures such as emoji are in none of them. */
  function has(font, letter) {
    const key = font + letter
    if (!known.has(key)) {
      use(font)
      known.set(key, doc._font.font.hasGlyphForCodePoint(letter.codePointAt(0)))
    }
    return known.get(key)
  }

  /** A word in pieces that need one font each. */
  function pieces(word, font) {
    const list = []
    for (const letter of word) {
      const point = letter.codePointAt(0)
      const last = list.at(-1)
      const inside = joins(point) && last?.script
      const script = inside || scriptOf(point)
      const wanted = script || font
      if (!inside && !has(wanted, letter)) {
        if (/\p{L}/u.test(letter)) state.missing = true
        continue
      }
      if (last?.font === wanted) last.text += letter
      else list.push({ font: wanted, script, text: letter })
    }
    return list
  }
  const widthOf = (list, size) =>
    list.reduce((all, { font, text }) => all + use(font).fontSize(size).widthOfString(text), 0)

  /** Breaks a text into lines that fit. What does not fit into `most` lines ends with three dots. */
  function layout(text, { font = 'text', size = 9.5, width, most = 1 }) {
    use(font).fontSize(size)
    const space = doc.widthOfString(' ')
    const lines = [{ words: [], width: 0 }]
    const add = (list, own) => {
      const line = lines.at(-1)
      line.width += (line.words.length ? space : 0) + own
      line.words.push({ list, width: own })
    }
    const words = String(text ?? '')
      .split(/\s+/)
      .filter(Boolean)
    for (const word of words) {
      const list = pieces(word, font)
      if (!list.length) continue
      const own = widthOf(list, size)
      const line = lines.at(-1)
      if (own <= width) {
        if (line.words.length && line.width + space + own > width) lines.push({ words: [], width: 0 })
        add(list, own)
        continue
      }
      // Longer than a line, such as a web address.
      if (line.words.length) lines.push({ words: [], width: 0 })
      let part = ''
      const put = () => {
        const cut = pieces(part, font)
        add(cut, widthOf(cut, size))
      }
      for (const { segment } of graphemes.segment(word)) {
        if (part && widthOf(pieces(part + segment, font), size) > width) {
          put()
          lines.push({ words: [], width: 0 })
          part = ''
        }
        part += segment
        if (lines.length > most) break
      }
      put()
    }
    if (lines.length <= most) return lines
    const cut = lines.slice(0, most)
    const last = cut.at(-1)
    const dots = [{ font, text: '…' }]
    const room = width - widthOf(dots, size)
    while (last.words.length > 1 && last.width > room) last.width -= last.words.pop().width + space
    if (last.width > room) {
      const [only] = last.words
      const letters = [...graphemes.segment(only.list.map((piece) => piece.text).join(''))].map(
        (x) => x.segment
      )
      while (letters.length && widthOf(pieces(letters.join(''), font), size) > room) letters.pop()
      only.list = pieces(letters.join(''), font)
      only.width = last.width = widthOf(only.list, size)
    }
    last.words.at(-1).list = [...last.words.at(-1).list, ...dots]
    last.width += width - room
    return cut
  }

  const heightOf = (size) => size * 1.42
  /** Writes lines that were laid out before, with `y` as the top of the first one. Gives back where they end. */
  function put(lines, x, y, { font = 'text', size = 9.5, color, align = 'left', width }) {
    const step = heightOf(size)
    lines.forEach((line, i) => {
      let at =
        align === 'right' ? x + width - line.width : align === 'center' ? x + (width - line.width) / 2 : x
      use(font).fontSize(size)
      const space = doc.widthOfString(' ')
      const base = y + i * step + size * 1.02
      line.words.forEach(({ list, width: own }, n) => {
        if (n) at += space
        let start = at
        for (const { font: name, text } of list) {
          use(name).fontSize(size).fillColor(color)
          doc.text(text, start, base, { lineBreak: false, baseline: 'alphabetic' })
          start += doc.widthOfString(text)
        }
        at += own
      })
    })
    return y + lines.length * step
  }
  const write = (text, x, y, how) => put(layout(text, how), x, y, how)
  return { heightOf, layout, put, state, write }
}

module.exports = { createWriter }
