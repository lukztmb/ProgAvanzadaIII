import express from 'express';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

export function createContactsRouter(contactRepo, scheduleRepo) {
  const contactsRouter = express.Router();

  contactsRouter.get('/', async (req, res) => {
    try {
      const contacts = await contactRepo.findAll();
      res.json({ success: true, data: contacts });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  contactsRouter.get('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const contact = await contactRepo.findById(id);
      if (!contact) return res.status(404).json({ success: false, error: 'Contact not found' });
      res.json({ success: true, data: contact });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  contactsRouter.post('/', async (req, res) => {
    try {
      const contact = await contactRepo.create(req.body);
      res.status(201).json({ success: true, data: contact });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  contactsRouter.put('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const updated = await contactRepo.update(id, req.body);
      if (!updated) return res.status(404).json({ success: false, error: 'Contact not found' });
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  contactsRouter.delete('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const deleted = await contactRepo.delete(id);
      if (!deleted) return res.status(404).json({ success: false, error: 'Contact not found' });
      
      // Cascade delete schedules associated with this contact
      const schedules = await scheduleRepo.findAll();
      const contactSchedules = schedules.filter(s => s.contactId === id);
      for (const s of contactSchedules) {
        await scheduleRepo.delete(s.id);
      }

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return contactsRouter;
}
