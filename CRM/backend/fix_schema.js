
const fs = require('fs');

// Fix PostgresConnection.js
let content = fs.readFileSync('src/infrastructure/database/PostgresConnection.js', 'utf8');
content = content.replace(
  const schemaPath = path.join(process.cwd(), 'src', 'infrastructure', 'database', 'schema.sql');,
  import { fileURLToPath } from 'url';\nconst schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));
);
if (!content.includes('import { fileURLToPath }')) {
    content = import { fileURLToPath } from 'url';\n + content;
}
if (!content.includes('rejectUnauthorized')) {
    content = content.replace(
        'connectionString: process.env.DATABASE_URL',
        'connectionString: process.env.DATABASE_URL,\n  ssl: process.env.DATABASE_URL && process.env.DATABASE_URL.includes(\\'localhost\\') ? false : { rejectUnauthorized: false }'
    );
}
fs.writeFileSync('src/infrastructure/database/PostgresConnection.js', content);

// Fix migrate.js
let migrate = fs.readFileSync('src/infrastructure/database/migrate.js', 'utf8');
migrate = migrate.replace(/SELECT MAX\\(id\\) FROM ([a-z_]+)/g, 'SELECT COALESCE(MAX(id), 1) FROM ');
fs.writeFileSync('src/infrastructure/database/migrate.js', migrate);

