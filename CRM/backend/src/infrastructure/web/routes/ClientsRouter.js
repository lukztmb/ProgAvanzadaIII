import express from 'express';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

export function createClientsRouter(clientRepo) {
  const router = express.Router();

  router.get('/', async (req, res) => {
    try {
      const clients = await clientRepo.findAll();
      res.json({ success: true, data: clients });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const client = await clientRepo.findById(id);
      if (!client) return res.status(404).json({ success: false, error: 'Client not found' });
      res.json({ success: true, data: client });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.get('/by-contact/:contactId', async (req, res) => {
    try {
      const contactId = parseId(req.params.contactId, res);
      if (contactId === null) return;
      const client = await clientRepo.findByContactId(contactId);
      if (!client) return res.status(404).json({ success: false, error: 'Client not found for contact' });
      res.json({ success: true, data: client });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  router.post('/', async (req, res) => {
    try {
      const client = await clientRepo.create(req.body);
      res.status(201).json({ success: true, data: client });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  router.put('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const updated = await clientRepo.update(id, req.body);
      if (!updated) return res.status(404).json({ success: false, error: 'Client not found' });
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  router.delete('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const deleted = await clientRepo.delete(id);
      if (!deleted) return res.status(404).json({ success: false, error: 'Client not found' });
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return router;
}
