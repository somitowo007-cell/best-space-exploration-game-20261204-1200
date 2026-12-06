// The discovery log: every find the Lantern makes, in the order it made them.
//
// The log is the survey's memory and half of what the game is judged on, so each entry keeps
// the mission time, the site and the line that was found there. The HUD shows the latest
// entries; the end screens show the whole log as the survey's report.

/** An empty log. */
export function createLog() {
  return { entries: [] };
}

/** Seconds as the mission clock prints them: T+04:37. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return 'T+' + String(minutes).padStart(2, '0') + ':' + String(rest).padStart(2, '0');
}

/** Record one discovery: { time, title, text }. Returns the entry. */
export function recordDiscovery(log, time, title, text) {
  const entry = { time, title, text };
  log.entries.push(entry);
  return entry;
}

/** The latest `count` entries, newest first — what the HUD panel shows. */
export function latestEntries(log, count) {
  return log.entries.slice(-count).reverse();
}

/** One entry as a single line of text, for the end-of-survey report. */
export function entryLine(entry) {
  return formatClock(entry.time) + '  ' + entry.title + ' — ' + entry.text;
}
