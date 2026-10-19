import path from 'node:path';
import { BaseRepository } from './BaseRepository.js';
import { MessageTemplate } from '../../domain/entities/MessageTemplate.js';

export class TemplateRepository extends BaseRepository {
  /**
   * @param {string} [dataDir='backend/data'] 
   */
  constructor(dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data')) {
    super(path.join(dataDir, 'templates.csv'), ['id', 'name', 'template']);
  }

  /**
   * @param {Object} rawRecord 
   * @returns {MessageTemplate}
   */
  mapToEntity(rawRecord) {
    return new MessageTemplate({
      id: parseInt(rawRecord.id, 10),
      name: rawRecord.name,
      template: rawRecord.template
    });
  }

  /**
   * @param {MessageTemplate} entity 
   * @returns {Object}
   */
  mapToRaw(entity) {
    return {
      id: entity.id.toString(),
      name: entity.name,
      template: entity.template
    };
  }
}
