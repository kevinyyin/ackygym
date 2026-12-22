export const TOGGLEABLE_CARDS = [
  { key: 'water', label: 'Water' },
  { key: 'creatine', label: 'Creatine' },
  { key: 'calorie', label: 'Calorie calculator' },
  { key: 'calorieTracker', label: 'Calorie tracker' },
]

export const DEFAULT_CARD_VISIBILITY = Object.fromEntries(TOGGLEABLE_CARDS.map((card) => [card.key, true]))
