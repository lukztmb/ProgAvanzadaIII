const fs = require('fs');
let content = fs.readFileSync('src/infrastructure/repositories/PgJobRepository.js', 'utf8');

content = content.replace(
  'const { job_name, status, last_run_at, next_run_at, error_message } = jobData;',
  'const { job_name, job_type, status, last_run_at, next_run_at, error_message } = jobData;'
);

content = content.replace(
  'INSERT INTO ${this.tableName} (job_name, status, last_run_at, next_run_at, error_message)',
  'INSERT INTO ${this.tableName} (job_name, job_type, status, last_run_at, next_run_at, error_message)'
);

content = content.replace(
  'VALUES ($1, $2, $3, $4, $5)',
  'VALUES ($1, $2, $3, $4, $5, $6)'
);

content = content.replace(
  "const values = [job_name, status || 'active', last_run_at || null, next_run_at || null, error_message || null];",
  "const values = [job_name, job_type || 'message_cron', status || 'active', last_run_at || null, next_run_at || null, error_message || null];"
);

content = content.replace(
  'UPDATE ${this.tableName} SET last_run_at = $1, next_run_at = $2 WHERE job_name = $3 RETURNING *',
  'UPDATE ${this.tableName} SET last_run_at = $1, next_run_at = $2, updated_at = NOW() WHERE job_name = $3 RETURNING *'
);

content = content.replace(
  'UPDATE ${this.tableName} SET status = $1, error_message = $2 WHERE job_name = $3 RETURNING *',
  'UPDATE ${this.tableName} SET status = $1, error_message = $2, updated_at = NOW() WHERE job_name = $3 RETURNING *'
);

fs.writeFileSync('src/infrastructure/repositories/PgJobRepository.js', content);
