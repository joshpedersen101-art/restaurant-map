const EMOJI: [RegExp, string][] = [
  [/pizza/i, '🍕'], [/burger|american|diner/i, '🍔'], [/sushi|japan/i, '🍣'], [/ramen|noodle|pho|vietnam/i, '🍜'],
  [/mexic|taco|latin/i, '🌮'], [/cafe|coffee/i, '☕'], [/bakery|bread|donut/i, '🥐'], [/dessert|ice cream|sweet/i, '🍦'],
  [/bar|pub|brew/i, '🍺'], [/chinese|dim sum/i, '🥡'], [/indian|curry/i, '🍛'], [/thai/i, '🍲'], [/korean/i, '🥘'],
  [/italian|pasta/i, '🍝'], [/seafood|fish/i, '🦞'], [/steak|bbq|barbecue|grill/i, '🥩'], [/breakfast|brunch/i, '🥞'],
  [/vegan|vegetarian|salad/i, '🥗'], [/greek|mediterr|middle east|kebab/i, '🥙'], [/french/i, '🥖'], [/chicken/i, '🍗'],
  [/sandwich|deli/i, '🥪'], [/fast/i, '🍟'], [/hawai|poke/i, '🌺'],
];

export function cuisineEmoji(cuisine: string | null | undefined): string {
  if (!cuisine) return '🍽️';
  return EMOJI.find(([re]) => re.test(cuisine))?.[1] ?? '🍽️';
}
