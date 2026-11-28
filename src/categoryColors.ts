/** Distinct, mid-tone colours that read well on both light and dark backgrounds. */
export const CATEGORY_PALETTE = [
  '#2563eb', // blue
  '#15803d', // green
  '#be185d', // pink
  '#c2410c', // orange
  '#7c3aed', // violet
  '#0e7490', // cyan
  '#a16207', // amber
  '#b91c1c', // red
  '#4338ca', // indigo
  '#047857', // emerald
  '#a21caf', // fuchsia
  '#0f766e', // teal
]

function hexToHue(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  if (delta === 0) return 0
  let hue: number
  if (max === r) hue = ((g - b) / delta) % 6
  else if (max === g) hue = (b - r) / delta + 2
  else hue = (r - g) / delta + 4
  return (hue * 60 + 360) % 360
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360
  return Math.min(diff, 360 - diff)
}

function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    const value = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/**
 * Picks a random colour for a new category, preferring colours no other
 * category uses. Once the palette is exhausted it generates random colours
 * whose hue is as far as possible from the ones already in use.
 */
export function pickCategoryColor(usedColors: string[]): string {
  const used = usedColors.map((color) => color.toLowerCase())
  const free = CATEGORY_PALETTE.filter((color) => !used.includes(color))
  if (free.length > 0) {
    return free[Math.floor(Math.random() * free.length)]
  }

  const usedHues = used.map(hexToHue)
  let best = hslToHex(Math.random() * 360, 0.6, 0.45)
  let bestDistance = -1
  for (let attempt = 0; attempt < 24; attempt++) {
    const candidate = hslToHex(Math.random() * 360, 0.6, 0.45)
    const hue = hexToHue(candidate)
    const distance = usedHues.length === 0 ? 360 : Math.min(...usedHues.map((h) => hueDistance(h, hue)))
    if (distance > bestDistance) {
      best = candidate
      bestDistance = distance
    }
  }
  return best
}
