/**
 * Evaluates if a message matches a rule's trigger.
 * @param {Object} rule - AutoReplyRule entity
 * @param {string} messageText - The text of the incoming message
 * @returns {boolean}
 */
export function matchTrigger(rule, messageText) {
  if (!messageText || typeof messageText !== 'string') return false;
  
  if (rule.triggerType === 'keyword') {
    const escaped = rule.trigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(messageText);
  }
  
  if (rule.triggerType === 'regex') {
    return new RegExp(rule.trigger, 'i').test(messageText);
  }
  
  return false;
}

/**
 * Replaces variables in a template string.
 * @param {string} templateText 
 * @param {Object} variables 
 * @returns {string}
 */
export function compileTemplate(templateText, variables) {
  if (!templateText || typeof templateText !== 'string') return '';
  
  return templateText.replace(/\{\{name\}\}/g, variables.name || '');
}

/**
 * Resolves the recipient name.
 * @param {Object} params
 * @param {Object} [params.contact] - Optional Contact entity
 * @param {string} [params.pushName] - WhatsApp pushName
 * @param {string} [params.fallback='Cliente'] - Fallback name
 * @returns {string}
 */
export function resolveRecipientName({ contact, pushName, fallback = 'Cliente' }) {
  return contact?.name || pushName || fallback;
}
