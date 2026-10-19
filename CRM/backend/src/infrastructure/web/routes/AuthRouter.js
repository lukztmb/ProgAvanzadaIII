import express from 'express';
import jwt from 'jsonwebtoken';

export function createAuthRouter() {
  const authRouter = express.Router();

  authRouter.post('/login', (req, res) => {
    const { username, password } = req.body;

    const adminUser = process.env.ADMIN_USERNAME || 'admin';
    const adminPass = process.env.ADMIN_PASSWORD || 'admin';
    const jwtSecret = process.env.JWT_SECRET || 'crm-whatsapp-mvp-super-secret-key';

    if (username === adminUser && password === adminPass) {
      const token = jwt.sign(
        { id: 1, role: 'admin', username: adminUser },
        jwtSecret,
        { expiresIn: '12h' }
      );
      
      return res.json({
        success: true,
        data: {
          token,
          user: { username: adminUser }
        }
      });
    }

    return res.status(401).json({ success: false, error: 'Credenciales inválidas' });
  });

  return authRouter;
}
