export function roundMoney(value: number): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return NaN;
  const sign = number < 0 ? -1 : 1;
  return Math.round((number + sign * 1e-9) * 100) / 100;
}

export function safeDelta(
  current: number,
  previous: number,
  minimumBaseline: number,
): number | null {
  const cur = Number(current);
  const prev = Number(previous);
  const floor = Number(minimumBaseline) || 0;
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev <= 0 || prev < floor) {
    return null;
  }
  const pct = ((cur - prev) / prev) * 100;
  if (!Number.isFinite(pct) || Math.abs(pct) > 500) return null;
  return pct;
}

/** SQL expression for the shop's readable timestamp label. */
export function dateLabelSql(expression: string): string {
  return `to_char((${expression}) AT TIME ZONE 'Asia/Manila', 'DD Mon YYYY, HH12:MI AM')`;
}

/** SQL expression for the shop's YYYY-MM-DD date key. */
export function dateKeySql(expression: string): string {
  return `to_char((${expression}) AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD')`;
}

/** SQL expression for a nullable timestamp's readable label. */
export function nullableDateLabelSql(expression: string): string {
  return `CASE WHEN ${expression} IS NULL THEN '' ELSE ${dateLabelSql(expression)} END`;
}

/** SQL expression for a nullable timestamp's YYYY-MM-DD key. */
export function nullableDateKeySql(expression: string): string {
  return `CASE WHEN ${expression} IS NULL THEN '' ELSE ${dateKeySql(expression)} END`;
}

/** Numeric ordering key for AGC-#### receipt numbers (numeric-aware sort). */
export function receiptNoOrderSql(expression: string): string {
  return `substring(${expression} from 5)::bigint`;
}

/** Escaped ILIKE contains pattern for literal user search text. */
export function containsPattern(search: string): string {
  return `%${search.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
}

/**
 * Natural, case-insensitive ordering key that compares digit runs by value,
 * matching the old app's numeric-aware locale sort for document numbers.
 */
export function naturalOrderSql(expression: string): string {
  return `COALESCE((
    SELECT string_agg(
             CASE
               WHEN chunk ~ '^[0-9]+$' THEN '0' || lpad(chunk, 40, '0')
               ELSE '1' || chunk
             END,
             '' ORDER BY ord
           )
      FROM regexp_matches(lower(${expression}), '([0-9]+|[^0-9]+)', 'g')
           WITH ORDINALITY AS m(chunks, ord)
     CROSS JOIN LATERAL (SELECT m.chunks[1] AS chunk) x
  ), '')`;
}
