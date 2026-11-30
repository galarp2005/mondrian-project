// Store compact editor state only, never work JSON or SVG. Bound memory use.
export function createHistory(initial, limit = 100) {
  let current = structuredClone(initial);
  let past = [];
  return {
    get canUndo() { return past.length > 0; },
    commit(next) {
      if (JSON.stringify(current) === JSON.stringify(next)) return false;
      past = [...past, current].slice(-Math.max(1, limit));
      current = structuredClone(next);
      return true;
    },
    undo() {
      if (!past.length) return null;
      current = past.pop();
      return structuredClone(current);
    },
    clear(next) {
      past = [];
      current = structuredClone(next);
    },
  };
}
