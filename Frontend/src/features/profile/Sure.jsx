/** Asks once more, because it cannot be taken back. `words` are on the button, before and while it happens. */
export function Sure({ text, words: [yesWords, busyWords], busy, no, yes }) {
  return (
    <div className="sure" role="group" aria-label={text}>
      <p>{text}</p>
      <div className="buttons">
        <button type="button" className="btn small" onClick={no}>
          Keep it
        </button>
        <button type="button" className="btn small danger" disabled={busy} onClick={yes}>
          {busy ? busyWords : yesWords}
        </button>
      </div>
    </div>
  )
}
