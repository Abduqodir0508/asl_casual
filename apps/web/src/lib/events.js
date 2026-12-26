import { EventEmitter } from 'node:events';

const GLOBAL_KEY = '__asl_casual_event_bus__';

export function getEventBus() {
  if (!globalThis[GLOBAL_KEY]) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalThis[GLOBAL_KEY] = emitter;
  }
  return globalThis[GLOBAL_KEY];
}

export function broadcastEvent(type, payload = {}) {
  const bus = getEventBus();
  const event = {
    type,
    payload,
    ts: new Date().toISOString(),
  };
  bus.emit('change', event);
  return event;
}
