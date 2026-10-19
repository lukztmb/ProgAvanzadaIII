const fs = require('fs');

let content = fs.readFileSync('src/infrastructure/scheduler/jobs/debit-batch.js', 'utf8');

content = content.replace(
  /INSERT INTO payment_transactions[\s\S]*?VALUES \(\$1, \$2, \$3, 'ARS', 'debit', 'pending', \$4, \$5, \$6, NOW\(\)\) RETURNING id/,
  `INSERT INTO payment_transactions
         (payment_method_id, client_id, amount, currency, type, status, external_id, batch_id, description, provider, created_at)
         VALUES ($1, $2, $3, 'ARS', 'debit', 'pending', $4, $5, $6, $7, NOW()) RETURNING id`
);
content = content.replace(
  `[pm.method_id, pm.client_id, amount, externalRef, batchId, description]`,
  `[pm.method_id, pm.client_id, amount, externalRef, batchId, description, pm.provider]`
);

content = content.replace(
  `const client = await pool.connect();\n  try {`,
  `let client;\n  try {\n    client = await pool.connect();`
);
content = content.replace(
  `finally {\n    client.release();`,
  `finally {\n    if (client) client.release();`
);

fs.writeFileSync('src/infrastructure/scheduler/jobs/debit-batch.js', content);

let cronJob = fs.readFileSync('src/infrastructure/scheduler/jobs/message-cron.js', 'utf8');
cronJob = cronJob.replace(
  `const client = await pool.connect();\n  try {`,
  `let client;\n  try {\n    client = await pool.connect();`
);
cronJob = cronJob.replace(
  `finally {\n    client.release();`,
  `finally {\n    if (client) client.release();`
);
fs.writeFileSync('src/infrastructure/scheduler/jobs/message-cron.js', cronJob);
