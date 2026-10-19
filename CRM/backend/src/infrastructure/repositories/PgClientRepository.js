import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { Client } from '../../domain/entities/Client.js';
import { query } from '../database/PostgresConnection.js';

export class PgClientRepository extends PostgresBaseRepository {
  constructor() {
    super('clients');
  }

  get columns() {
    return ['id', 'contact_id', 'email', 'domicilio', 'localidad', 'provincia', 'cuit', 'razon_social', 'notas'];
  }

  mapToEntity(row) {
    // Requires joined fields from contacts
    return new Client({
      id: row.id,
      contactId: row.contact_id ?? row.contactId,
      name: row.name, // from contacts
      number: row.number, // from contacts
      info: row.info, // from contacts
      email: row.email,
      domicilio: row.domicilio,
      localidad: row.localidad,
      provincia: row.provincia,
      cuit: row.cuit,
      razonSocial: row.razon_social ?? row.razonSocial,
      notas: row.notas,
      createdAt: row.created_at?.toISOString?.() ?? (row.created_at || null),
      updatedAt: row.updated_at?.toISOString?.() ?? (row.updated_at || null)
    });
  }

  mapToRaw(entity) {
    return {
      contact_id: entity.contactId,
      email: entity.email,
      domicilio: entity.domicilio,
      localidad: entity.localidad,
      provincia: entity.provincia,
      cuit: entity.cuit,
      razon_social: entity.razonSocial,
      notas: entity.notas
    };
  }

  async findAll() {
    const text = `
      SELECT c.*, ct.name, ct.number, ct.info 
      FROM ${this.tableName} c 
      JOIN contacts ct ON c.contact_id = ct.id 
      ORDER BY c.id
    `;
    const result = await query(text);
    return result.rows.map(row => this.mapToEntity(row));
  }

  async findById(id) {
    const text = `
      SELECT c.*, ct.name, ct.number, ct.info 
      FROM ${this.tableName} c 
      JOIN contacts ct ON c.contact_id = ct.id 
      WHERE c.id = $1
    `;
    const result = await query(text, [id]);
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  async findByContactId(contactId) {
    const text = `
      SELECT c.*, ct.name, ct.number, ct.info 
      FROM ${this.tableName} c 
      JOIN contacts ct ON c.contact_id = ct.id 
      WHERE c.contact_id = $1
    `;
    const result = await query(text, [contactId]);
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  async create(data) {
    const rawData = this.mapToRaw(data); // Don't validate through mapToEntity yet to avoid join needs
    if (data.id) rawData.id = data.id;

    const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined);
    const values = keys.map(k => rawData[k]);
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const columns = keys.join(', ');

    const text = `INSERT INTO ${this.tableName} (${columns}) VALUES (${placeholders}) RETURNING *`;
    const result = await query(text, values);
    
    // Fetch the complete entity to join with contacts
    return this.findById(result.rows[0].id);
  }

  async update(id, partialData) {
    const existing = await this.findById(id);
    if (!existing) {
        throw new Error(`Record with id ${id} not found in ${this.tableName}`);
    }
    
    const mergedData = { ...existing, ...partialData };
    const rawData = this.mapToRaw(mergedData);

    const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined);
    const values = keys.map(k => rawData[k]);
    const setClause = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
    
    const text = `UPDATE ${this.tableName} SET ${setClause} WHERE id = $${keys.length + 1} RETURNING *`;
    await query(text, [...values, id]);
    
    // Fetch the complete entity to join with contacts
    return this.findById(id);
  }

  async delete(id) {
    const text = `DELETE FROM ${this.tableName} WHERE id = $1`;
    const result = await query(text, [id]);
    return result.rowCount > 0;
  }
}
