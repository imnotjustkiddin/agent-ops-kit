// The time the kit believes it is, written as local time: 2027-01-12T09:30.
// The sample campaign uses a fixed time so that every run gives the same answer.
import { InputError } from "./files.mjs";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const utc = s => Date.parse(s.slice(0, 10) + "T00:00:00Z");
const pad = n => String(n).padStart(2, "0");

export function makeClock(value) {
  if (!value) {
    const d = new Date();
    value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  if (/^\d{4}-\d\d-\d\d$/.test(value)) value += "T09:30";
  if (!isDate(value) || !/^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(value))
    throw new InputError(`"${value}" is not a date I can read. Use 2027-01-12 or 2027-01-12T09:30.`);
  return value;
}
export const isDate = s => /^\d{4}-\d\d-\d\d/.test(s || "") && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().slice(0, 10) === s.slice(0, 10);
export const day = s => s.slice(0, 10);
export const weekday = s => DAYS[new Date(utc(s)).getUTCDay()];
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 86400000);
export const addDays = (s, n) => new Date(utc(s) + n * 86400000).toISOString().slice(0, 10);
export const minutes = hhmm => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const hhmm = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
