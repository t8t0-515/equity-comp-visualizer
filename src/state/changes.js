// Applies a change map ({ 'plan.sale.date': '2029-04-26' }) to state without
// mutating it. Fixes, the Settings editor draft and the answer key all use
// this one shape (CLAUDE.md section 4).

export function setPath(obj, path, value) {
  const [head, ...rest] = path.split('.');
  if (!(head in obj)) throw new Error(`Unknown state path: ${path}`);
  if (rest.length === 0) return Array.isArray(obj) ? Object.assign([...obj], { [head]: value }) : { ...obj, [head]: value };
  const child = obj[head];
  if (child === null || typeof child !== 'object') throw new Error(`Unknown state path: ${path}`);
  const next = setPath(child, rest.join('.'), value);
  return Array.isArray(obj) ? Object.assign([...obj], { [head]: next }) : { ...obj, [head]: next };
}

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function applyChanges(state, changes) {
  return Object.entries(changes).reduce((s, [path, value]) => setPath(s, path, value), state);
}

const isPlainObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

/** Deep equality for plain JSON data. Key order doesn't matter. */
export function isEqual(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => isEqual(v, b[i]));
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => k in b && isEqual(a[k], b[k]));
  }
  return false;
}

/**
 * Dotted paths of the leaves that differ between a and b. Arrays and values
 * that change type count as one leaf: changedPaths(defaults, state) lists
 * 'events' once however many events were added.
 */
export function changedPaths(a, b, prefix = '') {
  if (isPlainObject(a) && isPlainObject(b)) {
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])];
    return keys.flatMap((k) => changedPaths(a[k], b[k], prefix ? `${prefix}.${k}` : k));
  }
  return isEqual(a, b) ? [] : [prefix];
}
