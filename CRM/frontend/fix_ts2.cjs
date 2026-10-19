const fs = require('fs');

let clientsPage = fs.readFileSync('src/presentation/pages/cobranzas/ClientsPage.tsx', 'utf8');
clientsPage = clientsPage.replace(/const fetchPaymentMethods = [\s\S]*?\} catch \(e\) \{[\s\S]*?\}[\s\S]*?\};/, '');
clientsPage = clientsPage.replace(/\(e\) => setNumber\(e.target.value\)/g, '() => setNumber("")');
fs.writeFileSync('src/presentation/pages/cobranzas/ClientsPage.tsx', clientsPage);

let payPage = fs.readFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', 'utf8');
payPage = payPage.replace(/inputProps=\{.*?\}/g, '');
payPage = payPage.replace(/\(e\) => setAmount\(e.target.value\)/g, '() => setAmount("")');
fs.writeFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', payPage);
