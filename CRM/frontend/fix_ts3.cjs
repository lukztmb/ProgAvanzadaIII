const fs = require('fs');
let payPage = fs.readFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', 'utf8');

payPage = payPage.replace(/onChange=\{\(\) => setAmount\(""\)\}\s*\}\s*fullWidth/, 'onChange={(e) => setAmount(e.target.value)} fullWidth');
fs.writeFileSync('src/presentation/pages/cobranzas/PaymentsPage.tsx', payPage);
