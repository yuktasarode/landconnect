type Handler<T> = (event: T) => void;
export function createRealtimeHarness<T>() {
  const handlers = new Set<Handler<T>>();
  let subscribed = true;
  return {
    subscribe(handler: Handler<T>) { handlers.add(handler); return () => handlers.delete(handler); },
    emit(event: T) { if (subscribed) handlers.forEach((handler) => handler(event)); },
    reconnect() { subscribed = true; },
    disconnect() { subscribed = false; },
    listenerCount() { return handlers.size; },
  };
}
