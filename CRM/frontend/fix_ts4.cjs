const fs = require('fs');
let clientsPage = fs.readFileSync('src/presentation/pages/cobranzas/ClientsPage.tsx', 'utf8');
clientsPage = clientsPage.replace(/const fetchPaymentMethods =[\s\S]*?\} catch \(error\) \{[\s\S]*?\}[\s\S]*?\};/, '');
clientsPage = clientsPage.replace(/onChange=\{\(e\) => setNumber\(/g, 'onChange={() => setNumber(');
fs.writeFileSync('src/presentation/pages/cobranzas/ClientsPage.tsx', clientsPage);

let payPage = fs.readFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', 'utf8');
payPage = payPage.replace(/onChange=\{\(e\) => setDescription\(/g, 'onChange={() => setDescription(');
fs.writeFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', payPage);
