// Run: node src/searchExercises.check.js
import assert from 'node:assert/strict'
import { searchExercises, searchGroups } from './searchExercises.js'

const library = [
  'Ab Crunch Machine',
  'Cable Chest Press',
  'Cable Crossover',
  'Cable Rear Delt Fly',
  'Dumbbell Shoulder Press',
  'Hip Abduction',
  'Hip Adduction',
  'Incline Dumbbell Press',
  'ISO Lateral Row',
  'Leg Extensions',
  'Leg Press',
  'Lying Leg Curls',
  'Machine Preacher Curls',
  'Parallel Bar Dip',
  'Pull-Up',
  'Seated Leg Curl',
  'Smith Machine Incline Bench Press',
  'T-Bar Row with Handle',
  'Weighted Pull Ups',
  'Wide-Grip Lat Pulldown',
].map((name) => ({ name }))

const names = (query) => searchExercises(library, query).matches.map((e) => e.name)
function exact(query, expected, message) {
  assert.deepEqual(names(query), expected, message ?? query)
  assert.equal(searchExercises(library, query).isClose, false, query)
}
function close(query, expected, message) {
  assert.deepEqual(names(query), expected, message ?? query)
  assert.equal(searchExercises(library, query).isClose, true, query)
}

assert.equal(searchExercises(library, ' - ').matches.length, library.length, 'nothing typed lists everything')

// Exact
exact('down', ['Wide-Grip Lat Pulldown'], 'part of a word still matches')
exact('press incline', ['Incline Dumbbell Press', 'Smith Machine Incline Bench Press'], 'any word order')
exact('pull up', ['Pull-Up', 'Weighted Pull Ups'], 'the name itself comes first')
exact('pullup', ['Pull-Up', 'Weighted Pull Ups'])
exact('tbar', ['T-Bar Row with Handle'])
exact('leg curls', ['Lying Leg Curls', 'Seated Leg Curl'], 'a plural finds the singular too')
exact('abs', ['Ab Crunch Machine'])
assert.ok(!names('pres').includes('Machine Preacher Curls'), 'half-typed "press" is not a plural "pre"')

// One slip of each kind
close('benhc', ['Smith Machine Incline Bench Press'], 'swapped')
close('shoulfer', ['Dumbbell Shoulder Press'], 'wrong')
close('dumbell', ['Incline Dumbbell Press', 'Dumbbell Shoulder Press'], 'missing')
close('inclinne', ['Incline Dumbbell Press', 'Smith Machine Incline Bench Press'], 'extra')
close('vench', ['Smith Machine Incline Bench Press'], 'first letter')
close('benhc prss', ['Smith Machine Incline Bench Press'], 'a slip in each word')
close('shoulfe', ['Dumbbell Shoulder Press'], 'still typing')
close('abductoin', ['Hip Abduction', 'Hip Adduction'], 'nearest first')

// The space bar, missed or hit as a letter
close('legprss', ['Leg Press'])
close('legbpress', ['Leg Press'])

// Three letters only match a three-letter word
close('rpw', ['ISO Lateral Row', 'T-Bar Row with Handle'])
close('lge press', ['Leg Press'])

for (const query of ['zumba', 'rdl', 'xx', 'bench zumba']) assert.deepEqual(names(query), [], query)

// Ranking: the name, then starts with it, contains it, starts words with it, the rest
const ranked = ['Cable Chest Press', 'Press Leg Lunge', 'Seated Leg Press', 'Leg Press Machine', 'Leg Press', 'Leg Up Press']
assert.deepEqual(
  searchExercises(ranked.map((name) => ({ name })), 'leg press').matches.map((e) => e.name),
  ['Leg Press', 'Leg Press Machine', 'Seated Leg Press', 'Press Leg Lunge', 'Leg Up Press']
)
assert.equal(names('le press')[0], 'Leg Press', 'not the "le" inside "cable"')

// Typo limits
assert.deepEqual(names('shuolfr'), [], 'two typos in seven letters')
close('shuolfer', ['Dumbbell Shoulder Press'], 'two in eight')
assert.deepEqual(names('shuolfwr'), [], 'three in eight')
assert.deepEqual(names('xle press'), [], 'three letters are compared with whole words')
assert.deepEqual(names('gpr'), [], 'nor joined across words')
assert.equal(searchExercises(library, 'zumba').isClose, false)

assert.deepEqual(names('shuolfe'), [], 'two in seven')
assert.deepEqual(names('cul'), [], 'three letters are not a half-typed "curl"')

// Misspelled plurals, and look-alikes
close('leg cutls', ['Lying Leg Curls', 'Seated Leg Curl'])
close('pulll ups', ['Weighted Pull Ups', 'Pull-Up'])
close('hip aduction', ['Hip Adduction', 'Hip Abduction'], 'the longer shared start wins')
close('hip adbuction', ['Hip Abduction', 'Hip Adduction'], 'but a swap beats a wrong letter')

// The picker's list. Enter takes the top one, so its muscle group comes first.
const withMuscle = (name, muscle) => ({ name, exercise_muscles: [{ muscle, role: 'primary' }] })
const grouped = [
  withMuscle('Flat Machine Chest Press', 'chest'),
  withMuscle('Hip Abduction', 'abductors'),
  withMuscle('Wide-Grip Lat Pulldown', 'lats'),
]
const top = (...args) => searchGroups(...args)[0]?.items[0].name
assert.deepEqual(
  searchGroups([...grouped].reverse(), '').map((group) => group.key),
  ['chest', 'lats', 'abductors'],
  'with nothing typed, the usual muscle order'
)
assert.equal(top(grouped, 'lat p'), 'Wide-Grip Lat Pulldown')
assert.equal(top(grouped, 'hip abductoin', grouped), 'Hip Abduction')
assert.equal(
  top(grouped, 'hip adduction', [...grouped, withMuscle('Hip Adduction', 'adductors')]),
  undefined,
  'spelled right but not on this list: no look-alike'
)

console.log('searchExercises: ok')
