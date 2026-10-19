import path from 'node:path';
import { BaseRepository } from './BaseRepository.js';
import { Contact } from '../../domain/entities/Contact.js';

export class ContactRepository extends BaseRepository {
  /**
   * @param {string} [dataDir='backend/data'] 
   */
  constructor(dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data')) {
    super(path.join(dataDir, 'contacts.csv'), ['id', 'name', 'number', 'info']);
  }

  /**
   * @param {Object} rawRecord 
   * @returns {Contact}
   */
  mapToEntity(rawRecord) {
    return new Contact({
      id: parseInt(rawRecord.id, 10),
      name: rawRecord.name,
      number: rawRecord.number,
      info: rawRecord.info === '' ? null : rawRecord.info
    });
  }

  /**
   * @param {Contact} entity 
   * @returns {Object}
   */
  mapToRaw(entity) {
    return {
      id: entity.id.toString(),
      name: entity.name,
      number: entity.number,
      info: entity.info === null ? '' : entity.info
    };
  }
}
