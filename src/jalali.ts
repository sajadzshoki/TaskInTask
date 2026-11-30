// Solar Hijri (Jalali / Persian) calendar arithmetic. Pure functions, no dependencies.
// Verified against Intl's Persian calendar (see the test in the project notes).

export interface JalaliDate {
  year: number
  /** 1 (Farvardin) to 12 (Esfand). */
  month: number
  /** 1 to 31. */
  day: number
}

export interface GregorianDate {
  year: number
  /** 1 to 12. */
  month: number
  /** 1 to 31. */
  day: number
}

// Years at which the Jalali leap-year pattern changes (the algorithm used by jalaali-js).
const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394,
  2456, 3178,
]

const div = (a: number, b: number) => Math.trunc(a / b)
const mod = (a: number, b: number) => a - b * div(a, b)

/** Julian day number of a Gregorian date. */
function gregorianToDay(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752
  return d
}

/** Gregorian date of a Julian day number. */
function dayToGregorian(jdn: number): GregorianDate {
  let j = 4 * jdn + 139361631
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908
  const i = div(mod(j, 1461), 4) * 5 + 308
  const day = div(mod(i, 153), 5) + 1
  const month = mod(div(i, 153), 12) + 1
  const year = div(j, 1461) - 100100 + div(8 - month, 6)
  return { year, month, day }
}

/** Leap-year data for a Jalali year: the leap position and the Gregorian day of 1 Farvardin's March anchor. */
function jalaliCycle(jy: number): { leap: number; gy: number; march: number } {
  const gy = jy + 621
  let leapJ = -14
  let jp = BREAKS[0]
  let jump = 0
  let n = 0
  if (jy < jp || jy >= BREAKS[BREAKS.length - 1]) {
    throw new RangeError(`Jalali year out of range: ${jy}`)
  }
  for (let i = 1; i < BREAKS.length; i += 1) {
    const jm = BREAKS[i]
    jump = jm - jp
    if (jy < jm) break
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4)
    jp = jm
  }
  n = jy - jp
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4)
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1
  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150
  const march = 20 + leapJ - leapG
  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33
  let leap = mod(mod(n + 1, 33) - 1, 4)
  if (leap === -1) leap = 4
  return { leap, gy, march }
}

/** Julian day number of a Jalali date. */
function jalaliToDay(jy: number, jm: number, jd: number): number {
  const cycle = jalaliCycle(jy)
  return gregorianToDay(cycle.gy, 3, cycle.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1
}

export function isJalaliLeapYear(jy: number): boolean {
  return jalaliCycle(jy).leap === 0
}

export function jalaliDaysInMonth(jy: number, jm: number): number {
  if (jm <= 6) return 31
  if (jm <= 11) return 30
  return isJalaliLeapYear(jy) ? 30 : 29
}

/** Converts a Gregorian calendar date to the Jalali calendar. */
export function gregorianToJalali(date: GregorianDate): JalaliDate {
  const jdn = gregorianToDay(date.year, date.month, date.day)
  let jy = dayToGregorian(jdn).year - 621
  const cycle = jalaliCycle(jy)
  const startOfYear = gregorianToDay(cycle.gy, 3, cycle.march)
  let k = jdn - startOfYear
  if (k >= 0) {
    const nextStart = jalaliToDay(jy + 1, 1, 1)
    if (jdn >= nextStart) {
      jy += 1
      k = jdn - nextStart
    }
  } else {
    jy -= 1
    k = jdn - jalaliToDay(jy, 1, 1)
  }
  if (k <= 185) {
    return { year: jy, month: 1 + div(k, 31), day: mod(k, 31) + 1 }
  }
  k -= 186
  return { year: jy, month: 7 + div(k, 30), day: mod(k, 30) + 1 }
}

/** Converts a Jalali date to the Gregorian calendar. */
export function jalaliToGregorian(date: JalaliDate): GregorianDate {
  return dayToGregorian(jalaliToDay(date.year, date.month, date.day))
}

/** Day of the week for a Jalali day: 0 = Saturday ... 6 = Friday (Iran's week starts on Saturday). */
export function jalaliWeekdayIndex(date: JalaliDate): number {
  const g = jalaliToGregorian(date)
  const jsDay = new Date(Date.UTC(g.year, g.month - 1, g.day)).getUTCDay() // 0 = Sunday
  return (jsDay + 1) % 7
}
