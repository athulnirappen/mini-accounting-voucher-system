// Field-by-field difference between two versions of a record, for the History tab:
// [{ field: 'lines.1.qty', from: 3, to: 4 }, { field: 'totals.total', from: ..., to: ... }]
// Nested objects and arrays become dotted paths. Bookkeeping fields are left out.
const IGNORED_ROOT_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'updatedBy',
  '__v',
  'linkedAt',
  'idempotencyKey',
]);

const isObjectId = (v) => v?._bsontype === 'ObjectId';

function normalize(value) {
  if (value instanceof Date) return value.toISOString();
  if (isObjectId(value)) return value.toString();
  return value;
}

function flatten(value, prefix, out) {
  const isContainer =
    value !== null && typeof value === 'object' && !(value instanceof Date) && !isObjectId(value);
  if (!isContainer) {
    out[prefix] = normalize(value);
    return out;
  }
  const entries = Array.isArray(value)
    ? value.map((v, i) => [String(i), v])
    : Object.entries(value);
  for (const [key, child] of entries) {
    if (!prefix && IGNORED_ROOT_FIELDS.has(key)) continue;
    flatten(child, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

export function diffRecords(before, after) {
  const a = flatten(before ?? {}, '', {});
  const b = flatten(after ?? {}, '', {});
  const fields = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return fields
    .filter((f) => JSON.stringify(a[f]) !== JSON.stringify(b[f]))
    .map((f) => ({ field: f, from: a[f] ?? null, to: b[f] ?? null }));
}
