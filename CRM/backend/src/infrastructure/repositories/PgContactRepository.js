import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { Contact } from '../../domain/entities/Contact.js';
import { query } from '../database/PostgresConnection.js';

export class PgContactRepository extends PostgresBaseRepository {
  constructor() {
    super('contacts');
  }
  
  get columns() { 
    return ['id', 'name', 'number', 'info']; 
  }
  
  mapToEntity(row) {
    return new Contact({
      id: row.id,
      name: row.name,
      number: row.number,
      info: row.info || null
    });
  }
  
  mapToRaw(entity) {
    return {
      name: entity.name,
      number: entity.number,
      info: entity.info
    };
  }

  async findByNumber(number) {
    const text = `SELECT * FROM ${this.tableName} WHERE number = $1`;
    const result = await query(text, [number]);
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }
}
