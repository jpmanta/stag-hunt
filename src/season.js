// Dec 14 (Jonathan: "reapply, like with seasons", after Y Combinator's batches): founder applications belong to a
// Hunting Season, the same quarters as the homepage dial: Winter Jan-Mar, Spring Apr-Jun, Summer Jul-Sep, Fall Oct-Dec,
// in Eastern time. No deadlines: a founder may apply any day, once per company per season.
const NAMES = ["Winter", "Spring", "Summer", "Fall"];

export function seasonOf(secs) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "numeric" })
    .formatToParts(new Date(secs * 1000));
  const year = Number(p.find((x) => x.type === "year").value), month = Number(p.find((x) => x.type === "month").value);
  return `${NAMES[Math.floor((month - 1) / 3)]} ${year}`;
}

// The season after this one, e.g. "Fall 2026" -> "Winter 2027".
export function nextSeason(season) {
  const [name, year] = String(season).split(" "), i = NAMES.indexOf(name);
  if (i < 0 || !/^\d{4}$/.test(year)) return null;
  return i === 3 ? `Winter ${Number(year) + 1}` : `${NAMES[i + 1]} ${year}`;
}
