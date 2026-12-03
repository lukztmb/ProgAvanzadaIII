import { matchTrigger, compileTemplate, resolveRecipientName } from '../../domain/services/TemplateMatchService.js';
import { SESSION_EVENTS } from '../baileys/SessionEventBus.js';

function randomDelay(minMs = 5000, maxMs = 20000) {
  return new Promise(resolve => {
    const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
    setTimeout(resolve, delay);
  });
}

export class AutoReplyService {
  constructor(baileysClient, ruleRepository, templateRepository, contactRepository, messageDispatcher = null) {
    this.baileysClient = baileysClient;
    this.ruleRepository = ruleRepository;
    this.templateRepository = templateRepository;
    this.contactRepository = contactRepository;
    this.messageDispatcher = messageDispatcher;
    this.activeRulesCache = new Map();
    this._boundEventBus = null;
    this._onIncoming = ({ instanceKey, senderJid, text, pushName }) => {
      this.handleIncomingMessage(instanceKey, senderJid, text, pushName);
    };
    this._onLoggedOut = ({ instanceKey }) => {
      console.log(`[AutoReplyService] Instance "${instanceKey}" logged out; clearing in-memory rule cache.`);
      this.clearRulesForInstance(instanceKey);
    };
  }

  /**
   * Subscribes AutoReplyService to Baileys SessionEventBus for incoming messages and remote logouts.
   * @param {import('../baileys/SessionEventBus.js').SessionEventBus} eventBus
   */
  bindToEventBus(eventBus) {
    if (!eventBus || this._boundEventBus === eventBus) return;
    if (this._boundEventBus) {
      this._boundEventBus.off(SESSION_EVENTS.MESSAGE_INCOMING, this._onIncoming);
      this._boundEventBus.off(SESSION_EVENTS.LOGGED_OUT, this._onLoggedOut);
    }
    this._boundEventBus = eventBus;
    eventBus.on(SESSION_EVENTS.MESSAGE_INCOMING, this._onIncoming);
    eventBus.on(SESSION_EVENTS.LOGGED_OUT, this._onLoggedOut);
  }

  async loadAllActiveRules() {
    this.activeRulesCache.clear();
    const allRules = await this.ruleRepository.findAll();
    const activeRules = allRules.filter(rule => rule.status === 'active');
    
    // Group by instanceKey
    for (const rule of activeRules) {
      const rulesForInstance = this.activeRulesCache.get(rule.instanceKey) || [];
      rulesForInstance.push(rule);
      // Sort ascending by ID
      rulesForInstance.sort((a, b) => a.id - b.id);
      this.activeRulesCache.set(rule.instanceKey, rulesForInstance);
    }
  }

  async refreshRulesForInstance(instanceKey) {
    const activeRules = await this.ruleRepository.findActiveByInstanceKey(instanceKey);
    if (activeRules.length > 0) {
      this.activeRulesCache.set(instanceKey, activeRules);
    } else {
      this.activeRulesCache.delete(instanceKey);
    }
  }

  clearRulesForInstance(instanceKey) {
    this.activeRulesCache.delete(instanceKey);
  }

  async handleIncomingMessage(instanceKey, senderJid, messageText, pushName) {
    try {
      const activeRules = this.activeRulesCache.get(instanceKey);
      if (!activeRules || activeRules.length === 0) {
        return;
      }

      for (const rule of activeRules) {
        if (matchTrigger(rule, messageText)) {
          const template = await this.templateRepository.findById(rule.templateId);
          if (!template) {
            console.warn(`[AutoReplyService] Template ${rule.templateId} not found for rule ${rule.id}`);
            return;
          }

          const phoneNumber = senderJid.replace('@s.whatsapp.net', '');
          const contact = await this.contactRepository.findByNumber(phoneNumber);
          const name = resolveRecipientName({ contact, pushName });
          const compiledMessage = compileTemplate(template.template, { name });

          await randomDelay(5000, 20000);
          if (this.messageDispatcher) {
            await this.messageDispatcher.send({
              instanceKey,
              to: senderJid,
              text: compiledMessage,
              mode: 'queued'
            });
          } else {
            await this.baileysClient.sendMessage(instanceKey, senderJid, compiledMessage);
          }
          console.log(`[AutoReplyService] Message sent for rule ${rule.id} to ${senderJid}`);
          break;
        }
      }
    } catch (error) {
      console.error('[AutoReplyService] Error handling incoming message:', error);
    }
  }
}
