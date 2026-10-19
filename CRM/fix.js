const fs = require('fs');

function fixFile(path) {
  if (!fs.existsSync(path)) return;
  let content = fs.readFileSync(path, 'utf8');

  // Fix Typography textAlign and fontWeight props to sx={{ ... }}
  content = content.replace(/textAlign=(["'])([^"']+)\1/g, 'sx={{ textAlign: \'$2\' }}');
  content = content.replace(/fontWeight=(["'])([^"']+)\1/g, 'sx={{ fontWeight: \'$2\' }}');

  // Fix React imports
  content = content.replace(/import React(?:,\s*\{([^}]+)\})?\s*from\s*['"]react['"];?/g, (match, p1) => {
      if (p1) return `import { ${p1} } from 'react';`;
      return '';
  });
  content = content.replace(/import\s*\{([^}]*?)ReactNode([^}]*?)\}\s*from\s*['"]react['"];?/g, 'import type { ReactNode } from "react";\nimport { $1 $2 } from "react";');
  
  // Fix unused useEffect in AuthContext
  content = content.replace(/import \{.*?useEffect.*?\}.*?;/g, (m) => m.replace(/,\s*useEffect|useEffect\s*,?/, ''));

  fs.writeFileSync(path, content, 'utf8');
}

fixFile('frontend/src/presentation/components/PaymentMethodsModal.tsx');
fixFile('frontend/src/presentation/pages/auth/LoginPage.tsx');
fixFile('frontend/src/presentation/components/common/ProtectedRoute.tsx');
fixFile('frontend/src/presentation/context/AuthContext.tsx');
