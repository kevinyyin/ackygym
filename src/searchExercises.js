import { groupByMuscle } from './exerciseGrouping.js'
import { normalizeExerciseName } from './normalizeExerciseName.js'

// Edits (wrong, missing, extra or swapped letters) from `typed` to `word`, and
// to whichever start of `word` is nearest, since the rest may not be typed yet.
// A swap counts a little less, being the likelier slip: "adbuction" is "abduction".
function editDistance(typed, word) {
  const rows = [Array.from({ length: word.length + 1 }, (_, j) => j)]
  for (let i = 1; i <= typed.length; i++) {
    rows.push([i])
    for (let j = 1; j <= word.length; j++) {
      const swapped = i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (typed[i - 1] === word[j - 1] ? 0 : 1),
        swapped ? rows[i - 2][j - 2] + 0.9 : Infinity
      )
    }
  }
  const last = rows[typed.length]
  return { whole: last[word.length], start: Math.min(...last) }
}

// "curls" should find "Curl" as well. Whole words only, or a half-typed
// "pres" would find "Preacher".
const isPluralOf = (typed, words) => typed.endsWith('s') && words.includes(typed.slice(0, -1))

function typoCount(typed, name, words) {
  if (name.includes(typed) || isPluralOf(typed, words)) return 0
  if (typed.length < 3) return Infinity
  if (typed.length === 3) {
    // One edit is a third of the word, so only against words of the same length.
    return words.some((word) => word.length === 3 && editDistance(typed, word).whole <= 1) ? 1 : Infinity
  }
  // Plurals too, and neighbours joined for a missed space bar.
  const targets = [...words.map((word) => word + 's'), ...words.slice(1).map((word, i) => words[i] + word)]
  const typos = Math.min(...targets.map((word) => editDistance(typed, word).start))
  return typos <= (typed.length < 8 ? 1 : 2) ? typos : Infinity
}

// How many letters of the typed words are right before the first slip. Typing
// "aduction" is likelier to mean "adduction" than "abduction", one edit away each.
function rightFromStart(typedWords, words) {
  const shared = (a, b) => {
    let i = 0
    while (i < a.length && a[i] === b[i]) i++
    return i
  }
  return typedWords.reduce((sum, typed) => sum + Math.max(...words.map((word) => shared(typed, word))), 0)
}

// Best match first. Misspelled matches (`isClose`) are only offered when
// nothing matches as typed.
export function searchExercises(items, query) {
  const typed = normalizeExerciseName(query)
  if (!typed) return { matches: items, isClose: false }

  const typedWords = typed.split(' ')
  const joined = typedWords.join('')
  const candidates = items.map((item) => {
    const name = normalizeExerciseName(item.name)
    return { item, name, words: name.split(' ') }
  })

  function exactRank({ name, words }) {
    if (name === typed) return 0
    if (name.startsWith(typed)) return 1
    if (name.includes(typed)) return 2
    if (typedWords.every((typedWord) => words.some((word) => word.startsWith(typedWord)))) return 3
    const matches =
      typedWords.every((word) => name.includes(word) || isPluralOf(word, words)) ||
      (joined.length > 3 && words.join('').includes(joined))
    return matches ? 4 : Infinity
  }

  const ranked = (rank, tieBreak = () => 0) =>
    candidates
      .map((candidate) => ({ ...candidate, rank: rank(candidate) }))
      .filter((candidate) => candidate.rank < Infinity)
      .sort((a, b) => a.rank - b.rank || tieBreak(a, b))
      .map((candidate) => candidate.item)

  const exact = ranked(exactRank)
  if (exact.length > 0) return { matches: exact, isClose: false }

  const close = ranked(
    ({ name, words }) => typedWords.reduce((sum, word) => sum + typoCount(word, name, words), 0),
    (a, b) =>
      rightFromStart(typedWords, b.words) - rightFromStart(typedWords, a.words) || a.name.length - b.name.length
  )
  return { matches: close, isClose: close.length > 0 }
}

// The picker's list: by muscle, the best match's group on top. `library` is
// every exercise when `exercises` is only some of them: one spelled right but
// missing from the list must not offer a look-alike.
export function searchGroups(exercises, query, library = exercises) {
  const { matches, isClose } = searchExercises(exercises, query)
  if (isClose) {
    return searchExercises(library, query).isClose ? [{ key: 'close', label: 'Closest matches', items: matches }] : []
  }
  const groups = groupByMuscle(matches, (exercise) => exercise)
  if (!normalizeExerciseName(query)) return groups
  return groups.sort((a, b) => matches.indexOf(a.items[0]) - matches.indexOf(b.items[0]))
}
