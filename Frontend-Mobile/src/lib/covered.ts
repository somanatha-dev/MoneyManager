let coveredUntil = 0
/**
 * Everything is covered for so many milliseconds, because one account goes and another comes. Nobody would see the cards
 * of its pages move, and while Android takes pages out and puts others in, nothing else should change them.
 */
export const coverFor = (time: number) => void (coveredUntil = Date.now() + time)
export const isCovered = () => Date.now() < coveredUntil
