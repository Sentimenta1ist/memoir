import { addDays, format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'

/** Local calendar date as YYYY-MM-DD (not UTC: the day ends at local midnight). */
export const localDay = (d: Date = new Date()): string => format(d, 'yyyy-MM-dd')

export const shiftDay = (day: string, n: number): string => localDay(addDays(parseISO(day), n))

export const weekdayRu = (day: string): string => format(parseISO(day), 'EEEE', { locale: ru })

export const dayMonthRu = (day: string): string => format(parseISO(day), 'd MMMM', { locale: ru })

export const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
