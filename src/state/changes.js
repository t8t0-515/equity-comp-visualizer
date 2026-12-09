// Applies a change map ({ 'plan.sale.date': '2029-04-26' }) to state without
// mutating it. Fixes, the Settings editor draft and the answer key all use
// this one shape (CLAUDE.md section 4).

export function setPath(obj, path, value) {
  const [head, ...rest] = path.split('.');
  if (!(head in obj)) throw new Error(`Unknown state path: ${path}`);
  if (rest.length === 0) return Array.isArray(obj) ? Object.assign([...obj], { [head]: value }) : { ...obj, [head]: value };
  const child = obj[head];
  if (child === null || typeof child !== 'object') throw new Error(`Unknown state path: ${path}`);
  return { ...obj, [head]: setPath(child, rest.join('.'), value) };
}

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function applyChanges(state, changes) {
  return Object.entries(changes).reduce((s, [path, value]) => setPath(s, path, value), state);
}
