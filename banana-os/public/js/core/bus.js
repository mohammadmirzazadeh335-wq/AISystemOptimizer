// Tiny publish/subscribe bus. Shell modules communicate through events
// instead of importing each other, which keeps every module replaceable.
const handlers = new Map();

export const bus = {
  on(event, fn) {
    if (!handlers.has(event)) handlers.set(event, new Set());
    handlers.get(event).add(fn);
    return () => handlers.get(event)?.delete(fn);
  },
  emit(event, data) {
    handlers.get(event)?.forEach((fn) => {
      try {
        fn(data);
      } catch (err) {
        console.error(`[bus] handler for "${event}" failed`, err);
      }
    });
  },
};
