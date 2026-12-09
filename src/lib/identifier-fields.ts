/**
 * Report tables build columns straight from API row keys and format every
 * numeric value as a quantity (16236 -> "16,236"). Identifiers such as fab_id
 * or job_number are labels, not quantities: they must be shown as-is, never
 * grouped, rounded or summed.
 */
const IDENTIFIER_KEY = /(^|_)(id|number|no)$/i;

/** True for keys like `id`, `fab_id`, `job_number`, `job_no`. */
export function isIdentifierKey(key: string): boolean {
  return IDENTIFIER_KEY.test(key);
}
