import { EventEmitter } from 'node:events';

export const SESSION_EVENTS = Object.freeze({
  CONNECTED: 'instance:connected',
  DISCONNECTED: 'instance:disconnected',
  LOGGED_OUT: 'instance:logged_out',
  QR_READY: 'instance:qr_ready',
  MESSAGE_INCOMING: 'message:incoming'
});

/**
 * Lightweight internal EventBus decoupling BaileysClient session lifecycle events
 * from downstream backend modules (AutoReplyService, MessageDispatcher, etc.).
 */
export class SessionEventBus extends EventEmitter {
  constructor() {
    super();
    this.setMaxListeners(50);
  }
}
