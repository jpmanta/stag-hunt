// Dec 10: the interviewer doesn't ask for runway; it's the raise divided by monthly burn.
// The drafting model was asked to do the division but skipped it in 2 of 7 test transcripts, so code does it.

// "$1.5M", "1,5 millones", "$400K", "$40k a month", "250,000" -> dollars, or null when it can't tell
export function dollars(text) {
  const m = String(text || "").replace(/,(?=\d{3}\b)/g, "").match(/(\d+(?:[.,]\d+)?)\s*(k|thousand|m|mm|million|millones|milhões|millions|b|billion)?\b/i);
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  const u = (m[2] || "").toLowerCase();
  const x = u === "k" || u === "thousand" ? 1e3 : u.startsWith("m") ? 1e6 : u.startsWith("b") ? 1e9 : 1;
  return Number.isFinite(n) && n > 0 ? n * x : null;
}

// Adds "About N months of runway (estimated)." to round_buys when runway wasn't said and both numbers are there.
export function withRunway(f) {
  const raise = dollars(f.raise_amount), burn = dollars(f.burn);
  let buys = String(f.round_buys || "").replace(/\s*Runway[^.]*\b(not said|not stated|not mentioned|unknown)[^.]*\.?/i, "").replace(/\s*Runway:\s*$/i, "").trim();
  if (/runway|\b\d+\s*months\b/i.test(buys) || !raise || !burn || burn >= raise) return buys === (f.round_buys || "") ? f : { ...f, round_buys: buys };
  const months = Math.round(raise / burn);
  if (months < 1 || months > 120) return { ...f, round_buys: buys };
  return { ...f, round_buys: (buys ? buys.replace(/[.\s]*$/, ". ") : "") + `About ${months} months of runway (estimated).` };
}
