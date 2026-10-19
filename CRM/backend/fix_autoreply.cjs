const fs = require('fs');

// Add findByNumber to PgContactRepository
let contactRepo = fs.readFileSync('src/infrastructure/repositories/PgContactRepository.js', 'utf8');
if (!contactRepo.includes('findByNumber')) {
  contactRepo = contactRepo.replace(
    /async findAll\(\) \{/,
    `async findByNumber(number) {
    const { query } = await import('../database/PostgresConnection.js');
    const result = await query(\`SELECT * FROM \${this.tableName} WHERE number = $1\`, [number]);
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  async findAll() {`
  );
  fs.writeFileSync('src/infrastructure/repositories/PgContactRepository.js', contactRepo);
}

// Fix AutoReplyService.js
let autoReply = fs.readFileSync('src/infrastructure/services/AutoReplyService.js', 'utf8');

autoReply = autoReply.replace(
  'loadAllActiveRules() {',
  'async loadAllActiveRules() {'
);
autoReply = autoReply.replace(
  'const allRules = this.ruleRepository.findAll();',
  'const allRules = await this.ruleRepository.findAll();'
);

autoReply = autoReply.replace(
  'refreshRulesForInstance(instanceKey) {',
  'async refreshRulesForInstance(instanceKey) {'
);
autoReply = autoReply.replace(
  'const activeRules = this.ruleRepository.findActiveByInstanceKey(instanceKey);',
  'const activeRules = await this.ruleRepository.findActiveByInstanceKey(instanceKey);'
);

autoReply = autoReply.replace(
  'const template = this.templateRepository.findById(rule.templateId);',
  'const template = await this.templateRepository.findById(rule.templateId);'
);
autoReply = autoReply.replace(
  'const contact = this.contactRepository.findAll().find(c => c.number === phoneNumber);',
  'const contact = await this.contactRepository.findByNumber(phoneNumber);'
);

fs.writeFileSync('src/infrastructure/services/AutoReplyService.js', autoReply);
