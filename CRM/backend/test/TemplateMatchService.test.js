import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchTrigger, compileTemplate, resolveRecipientName } from '../src/domain/services/TemplateMatchService.js';
import { AutoReplyRule } from '../src/domain/entities/AutoReplyRule.js';

test('TemplateMatchService - matchTrigger', () => {
  const keywordRule = new AutoReplyRule({ id: 1, name: 'A', instanceKey: 'i', triggerType: 'keyword', trigger: 'hola', templateId: 1, status: 'active', createdAt: 'date' });
  
  // 1. keyword 'hola' matches 'hola mundo' → true
  assert.strictEqual(matchTrigger(keywordRule, 'hola mundo'), true);
  
  // 2. keyword 'hola' matches '¡hola!' → true (punctuation doesn't break boundary)
  assert.strictEqual(matchTrigger(keywordRule, '¡hola!'), true);
  
  // 3. keyword 'hola' does NOT match 'holaa' → false (word boundary)
  assert.strictEqual(matchTrigger(keywordRule, 'holaa'), false);
  
  // 4. keyword 'hola' does NOT match 'bienvenidos' → false
  assert.strictEqual(matchTrigger(keywordRule, 'bienvenidos'), false);
  
  // 5. keyword match is case-insensitive: 'Hola' matches 'HOLA MUNDO' → true
  assert.strictEqual(matchTrigger(keywordRule, 'HOLA MUNDO'), true);

  const regexRule = new AutoReplyRule({ id: 2, name: 'B', instanceKey: 'i', triggerType: 'regex', trigger: '(?:precio|costo)', templateId: 1, status: 'active', createdAt: 'date' });
  
  // 6. regex '(?:precio|costo)' matches '¿cuál es el precio?' → true
  assert.strictEqual(matchTrigger(regexRule, '¿cuál es el precio?'), true);
  
  // 7. regex '(?:precio|costo)' does NOT match 'buen día' → false
  assert.strictEqual(matchTrigger(regexRule, 'buen día'), false);
  
  // 8. Empty message text returns false
  assert.strictEqual(matchTrigger(keywordRule, ''), false);
  
  // 9. Null/undefined message text returns false
  assert.strictEqual(matchTrigger(keywordRule, null), false);
  assert.strictEqual(matchTrigger(keywordRule, undefined), false);
});

test('TemplateMatchService - compileTemplate', () => {
  // 10. Replaces {{name}} with provided value
  assert.strictEqual(compileTemplate('Hola {{name}}', { name: 'Juan' }), 'Hola Juan');
  
  // 11. Replaces multiple {{name}} occurrences
  assert.strictEqual(compileTemplate('{{name}}, hola {{name}}', { name: 'Ana' }), 'Ana, hola Ana');
  
  // 12. Returns original text if no {{name}} placeholder
  assert.strictEqual(compileTemplate('Hola mundo', { name: 'Juan' }), 'Hola mundo');
  
  // 13. Returns empty string for falsy template
  assert.strictEqual(compileTemplate('', { name: 'Juan' }), '');
  assert.strictEqual(compileTemplate(null, { name: 'Juan' }), '');
});

test('TemplateMatchService - resolveRecipientName', () => {
  // 14. Contact name takes priority over pushName
  assert.strictEqual(resolveRecipientName({ contact: { name: 'Maria' }, pushName: 'Push' }), 'Maria');
  
  // 15. Falls back to pushName when no contact
  assert.strictEqual(resolveRecipientName({ contact: null, pushName: 'PushName' }), 'PushName');
  
  // 16. Falls back to 'Cliente' when neither contact nor pushName
  assert.strictEqual(resolveRecipientName({}), 'Cliente');
  
  // 17. Custom fallback is used when provided
  assert.strictEqual(resolveRecipientName({ fallback: 'Amigo' }), 'Amigo');
});
