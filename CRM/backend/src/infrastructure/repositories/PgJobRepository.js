import { query } from '../database/PostgresConnection.js';

export class PgJobRepository {
  constructor() {
    this.tableName = 'scheduled_jobs';
  }

  async findAll() {
    const result = await query(`SELECT * FROM ${this.tableName} ORDER BY id`);
    return result.rows;
  }

  async findByJobName(jobName) {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE job_name = $1`, [jobName]);
    if (result.rows.length === 0) return null;
    return result.rows[0];
  }

  async findActiveJobs() {
    const result = await query(`SELECT * FROM ${this.tableName} WHERE status = 'active' ORDER BY id`);
    return result.rows;
  }

  async create(jobData) {
    const { job_name, job_type, status, last_run_at, next_run_at, error_message } = jobData;
    
    // Check if job exists, use upsert
    const text = `
      INSERT INTO ${this.tableName} (job_name, job_type, status, last_run_at, next_run_at, error_message) 
      VALUES ($1, $2, $3, $4, $5, $6) 
      ON CONFLICT (job_name) DO UPDATE SET 
        status = EXCLUDED.status,
        last_run_at = EXCLUDED.last_run_at,
        next_run_at = EXCLUDED.next_run_at,
        error_message = EXCLUDED.error_message
      RETURNING *
    `;
    const values = [job_name, job_type || 'message_cron', status || 'active', last_run_at || null, next_run_at || null, error_message || null];
    const result = await query(text, values);
    return result.rows[0];
  }

  async updateLastRun(jobName, lastRunAt, nextRunAt) {
    const text = `UPDATE ${this.tableName} SET last_run_at = $1, next_run_at = $2, updated_at = NOW() WHERE job_name = $3 RETURNING *`;
    const result = await query(text, [lastRunAt, nextRunAt, jobName]);
    if (result.rows.length === 0) return null;
    return result.rows[0];
  }

  async updateStatus(jobName, status, errorMessage = null) {
    const text = `UPDATE ${this.tableName} SET status = $1, error_message = $2, updated_at = NOW() WHERE job_name = $3 RETURNING *`;
    const result = await query(text, [status, errorMessage, jobName]);
    if (result.rows.length === 0) return null;
    return result.rows[0];
  }

  async deleteByJobName(jobName) {
    const text = `DELETE FROM ${this.tableName} WHERE job_name = $1`;
    const result = await query(text, [jobName]);
    return result.rowCount > 0;
  }
}
