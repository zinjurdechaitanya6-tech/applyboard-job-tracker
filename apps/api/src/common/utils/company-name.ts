export function normalizeCompanyName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\b(inc|llc|ltd|corp|corporation|co|gmbh|plc)\.?$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
