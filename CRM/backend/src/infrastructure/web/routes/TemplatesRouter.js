import express from 'express';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

export function createTemplatesRouter(templateRepo, scheduleRepo, ruleRepo) {
  const templatesRouter = express.Router();

  templatesRouter.get('/', async (req, res) => {
    try {
      const templates = await templateRepo.findAll();
      res.json({ success: true, data: templates });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  templatesRouter.post('/', async (req, res) => {
    try {
      const template = await templateRepo.create(req.body);
      res.status(201).json({ success: true, data: template });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  templatesRouter.put('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const updated = await templateRepo.update(id, req.body);
      if (!updated) return res.status(404).json({ success: false, error: 'Template not found' });
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  templatesRouter.delete('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      
      // Validate if template is in use by schedules
      const schedules = await scheduleRepo.findAll();
      const inUseBySchedules = schedules.some(s => s.templateId === id);
      if (inUseBySchedules) {
        return res.status(400).json({ success: false, error: 'Cannot delete template while it is assigned to active schedules.' });
      }

      // Validate if template is in use by auto-reply rules
      const rulesUsing = await ruleRepo.findByTemplateId(id);
      if (rulesUsing.length > 0) {
        return res.status(400).json({ success: false, error: 'No se puede eliminar: esta plantilla está siendo utilizada por reglas de auto-respuesta.' });
      }

      const deleted = await templateRepo.delete(id);
      if (!deleted) return res.status(404).json({ success: false, error: 'Template not found' });
      
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return templatesRouter;
}
