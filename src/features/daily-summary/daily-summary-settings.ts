import { getSetting, setSetting } from '@/db/app-settings.repo';
import { formatTime } from '@/shared/utils/date';

// The daily summary is off until the user turns it on, from the offer card on
// the Add tab or from Settings. "Not now" on the card turns it off for good, so
// the card shows only while the user has not chosen.

const ON_KEY = 'dailySummary.on'; // '1' on, '0' off, missing: not chosen yet
const TIME_KEY = 'dailySummary.minutes'; // minutes after local midnight
export const DEFAULT_MINUTES = 22 * 60;

export enum SummaryChoice {
  NotChosen = 'notChosen',
  On = 'on',
  Off = 'off',
}

export function getSummaryChoice(): SummaryChoice {
  const value = getSetting(ON_KEY);
  if (value === '1') return SummaryChoice.On;
  return value === '0' ? SummaryChoice.Off : SummaryChoice.NotChosen;
}

export function setSummaryOn(on: boolean): void {
  setSetting(ON_KEY, on ? '1' : '0');
}

export function getSummaryMinutes(): number {
  const text = getSetting(TIME_KEY);
  const value = text === null ? NaN : Number(text);
  return Number.isInteger(value) && value >= 0 && value < 24 * 60 ? value : DEFAULT_MINUTES;
}

export function setSummaryMinutes(minutes: number): void {
  setSetting(TIME_KEY, String(minutes));
}

// A fixed date at the given minutes, for the time picker and for labels. Only
// the clock time is used, so render stays pure.
export function timeOfDay(minutes: number): Date {
  return new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
}

export function minutesOf(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

// "10:00 pm"
export function summaryTimeLabel(minutes: number): string {
  return formatTime(timeOfDay(minutes).getTime());
}
