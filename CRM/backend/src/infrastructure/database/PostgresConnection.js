import { fileURLToPath } from 'url';
import pg from 'pg';
import fs from 'fs';
import path from 'path';

const { Pool } = pg;

class PostgresConnection {
  constructor() {
    this.pool = null;
  }

  getPool() {
    if (!this.pool) {
      const config = process.env.DATABASE_URL 
        ? { connectionString: process.env.DATABASE_URL,
            ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: false } : false }
        : {
            host: process.env.PGHOST || 'localhost',
            port: process.env.PGPORT || 5432,
            database: process.env.PGDATABASE || 'crm_whatsapp',
            user: process.env.PGUSER || 'crm_user',
            password: process.env.PGPASSWORD || 'crm_password'
          };
      
      this.pool = new Pool({
        ...config,
        max: 20,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 5000
      });

      this.pool.on('error', (err, client) => {
        console.error('[PostgresConnection] Unexpected error on idle client', err);
      });
    }
    return this.pool;
  }

  async query(text, params) {
    const pool = this.getPool();
    const start = Date.now();
    try {
      const res = await pool.query(text, params);
      const duration = Date.now() - start;
      // console.log('[PostgresConnection] executed query', { text, duration, rows: res.rowCount });
      return res;
    } catch (error) {
      console.error('[PostgresConnection] Query error', { text, error: error.message });
      throw error;
    }
  }

  async getClient() {
    const pool = this.getPool();
    return await pool.connect();
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }

  async initialize() {
    try {
      const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));
      if (fs.existsSync(schemaPath)) {
        const schema = fs.readFileSync(schemaPath, 'utf8');
        await this.query(schema);
        console.log('[PostgresConnection] Database schema initialized successfully.');
      } else {
        console.warn(`[PostgresConnection] Schema file not found at ${schemaPath}`);
      }
    } catch (error) {
      console.error('[PostgresConnection] Error initializing database schema', error);
      throw error;
    }
  }
}

const postgresConnection = new PostgresConnection();

// Named exports for convenience (used by PostgresBaseRepository and main/index.js)
export const query = (text, params) => postgresConnection.query(text, params);
export const getClient = () => postgresConnection.getClient();
export const getPool = () => postgresConnection.getPool();
export const close = () => postgresConnection.close();
export const initialize = () => postgresConnection.initialize();

export { postgresConnection };
export default postgresConnection;
