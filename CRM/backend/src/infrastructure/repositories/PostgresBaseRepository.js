import { query, getClient } from '../database/PostgresConnection.js';

export class PostgresBaseRepository {
  /**
   * @param {string} tableName
   */
  constructor(tableName) {
    this.tableName = tableName;
  }

  mapToEntity(row) { throw new Error('mapToEntity must be implemented'); }
  mapToRaw(entity) { throw new Error('mapToRaw must be implemented'); }
  get columns() { throw new Error('columns getter must be implemented'); }

  async findAll() {
    const text = `SELECT * FROM ${this.tableName} ORDER BY id`;
    const result = await query(text);
    return result.rows.map(row => this.mapToEntity(row));
  }

  async findById(id) {
    const text = `SELECT * FROM ${this.tableName} WHERE id = $1`;
    const result = await query(text, [id]);
    if (result.rows.length === 0) return null;
    return this.mapToEntity(result.rows[0]);
  }

  async create(data) {
    // Validate through entity constructor using a temp id if none provided
    const tempData = data.id ? data : { ...data, id: 1 };
    const rawData = this.mapToRaw(tempData);
    
    // Only include id in INSERT if explicitly provided (otherwise let SERIAL handle it)
    if (!data.id) {
      delete rawData.id;
    } else {
      rawData.id = data.id;
    }
    
    const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined);
    const values = keys.map(k => rawData[k]);
    const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
    const columns = keys.join(', ');

    const text = `INSERT INTO ${this.tableName} (${columns}) VALUES (${placeholders}) RETURNING *`;
    const result = await query(text, values);
    return this.mapToEntity(result.rows[0]);
  }

  async update(id, partialData) {
    const existing = await this.findById(id);
    if (!existing) return null;
    
    const mergedData = { ...existing, ...partialData };
    const rawData = this.mapToRaw(mergedData);

    const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined);
    const values = keys.map(k => rawData[k]);
    const setClause = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
    
    const text = `UPDATE ${this.tableName} SET ${setClause} WHERE id = $${keys.length + 1} RETURNING *`;
    const result = await query(text, [...values, id]);
    return this.mapToEntity(result.rows[0]);
  }

  async delete(id) {
    const text = `DELETE FROM ${this.tableName} WHERE id = $1`;
    const result = await query(text, [id]);
    return result.rowCount > 0;
  }

  async upsertMany(records) {
    if (!records || records.length === 0) return 0;
    
    const client = await getClient();
    try {
      await client.query('BEGIN');
      
      let upsertCount = 0;
      for (const record of records) {
        const rawData = this.mapToRaw(record);
        if (record.id) rawData.id = record.id;
        
        const keys = Object.keys(rawData).filter(k => rawData[k] !== undefined);
        const values = keys.map(k => rawData[k]);
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
        const columns = keys.join(', ');
        const setClause = keys.map(k => `${k} = EXCLUDED.${k}`).join(', ');
        
        const text = `
          INSERT INTO ${this.tableName} (${columns}) 
          VALUES (${placeholders}) 
          ON CONFLICT (id) DO UPDATE SET ${setClause}
        `;
        
        await client.query(text, values);
        upsertCount++;
      }
      
      await client.query('COMMIT');
      return upsertCount;
    } catch (err) {
      await client.query('ROLLBACK');
      console.error(`[PostgresBaseRepository] Error in upsertMany for ${this.tableName}:`, err);
      throw err;
    } finally {
      client.release();
    }
  }
}
