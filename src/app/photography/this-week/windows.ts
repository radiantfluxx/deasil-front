import { PHOTO_FIELDS } from "../[...slug]/utils";

// Builds per-year date windows around a month/day and the GROQ query that fetches photos inside them.

const DAY_MS = 86_400_000;

export type YearWindow = { year: number; start: string; end: string };

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Windows of [-before, +after] days around month/day in each year (UTC math; Feb 29 → Feb 28 in non-leap years). */
export function buildWindows(
  month: number, // 0-based
  day: number,
  years: number[],
  before = 3,
  after = 3,
): YearWindow[] {
  return years.map((year) => {
    const d = month === 1 && day === 29 && !isLeapYear(year) ? 28 : day;
    const center = Date.UTC(year, month, d);
    return {
      year,
      start: new Date(center - before * DAY_MS).toISOString(),
      end: new Date(center + (after + 1) * DAY_MS).toISOString(), // exclusive
    };
  });
}

export function buildQuery(windows: YearWindow[]): { query: string; params: Record<string, string> } {
  const params: Record<string, string> = {};
  const clauses = windows.map((w, i) => {
    params[`s${i}`] = w.start;
    params[`e${i}`] = w.end;
    return `(captureDateTime >= $s${i} && captureDateTime < $e${i})`;
  });
  const query = `*[_type == "photograph" && defined(captureDateTime) && (${clauses.join(" || ")})]
    | order(captureDateTime desc) { ${PHOTO_FIELDS} }`;
  return { query, params };
}
