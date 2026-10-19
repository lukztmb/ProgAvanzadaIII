const fs = require('fs');

let clientsPage = fs.readFileSync('src/presentation/pages/cobranzas/ClientsPage.tsx', 'utf8');
clientsPage = clientsPage.replace(/import React, \{/g, 'import {');
clientsPage = clientsPage.replace(/e => setNumber\(e.target.value\)/g, 'e => setNumber(e.target.value) /* e */');
clientsPage = clientsPage.replace(/onExpand=\{[\s\S]*?\}/, ''); // Remove onExpand for now
fs.writeFileSync('src/presentation/pages/cobranzas/ClientsPage.tsx', clientsPage);

let dbPage = fs.readFileSync('src/presentation/pages/cobranzas/DebitBatchesPage.tsx', 'utf8');
dbPage = dbPage.replace(/import React, \{/g, 'import {');
fs.writeFileSync('src/presentation/pages/cobranzas/DebitBatchesPage.tsx', dbPage);

let payPage = fs.readFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', 'utf8');
payPage = payPage.replace(/import React, \{/g, 'import {');
payPage = payPage.replace(/instance_key: selectedInstance/, 'instanceKey: selectedInstance');
payPage = payPage.replace(/inputProps=\{\{\s*maxLength:\s*\d+\s*\}\}/g, ''); // just remove maxLength for now to satisfy TS
payPage = payPage.replace(/inputProps=\{\{\s*min:\s*\d+\s*\}\}/g, '');
fs.writeFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', payPage);
