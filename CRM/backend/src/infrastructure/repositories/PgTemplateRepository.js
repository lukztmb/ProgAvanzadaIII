import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { MessageTemplate } from '../../domain/entities/MessageTemplate.js';

export class PgTemplateRepository extends PostgresBaseRepository {
  constructor() {
    super('message_templates');
  }
  
  get columns() {
    return ['id', 'name', 'template'];
  }
  
  mapToEntity(row) {
    return new MessageTemplate({
      id: row.id,
      name: row.name,
      template: row.template
    });
  }
  
  mapToRaw(entity) {
    return {
      name: entity.name,
      template: entity.template
    };
  }
}
