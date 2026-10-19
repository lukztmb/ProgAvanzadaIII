import express from 'express';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

/**
 * Creates the Rules router with dependency-injected repositories.
 * @param {Object} autoReplyService
 * @param {Object} ruleRepo - PgAutoReplyRuleRepository instance
 * @param {Object} templateRepo - PgTemplateRepository instance
 * @returns {express.Router}
 */
export function createRulesRouter(autoReplyService, ruleRepo, templateRepo) {
  const rulesRouter = express.Router();

  // GET /rules — List all rules, optionally filter by instanceKey
  rulesRouter.get('/', async (req, res) => {
    try {
      const { instanceKey } = req.query;
      let rules;
      if (instanceKey) {
        rules = await ruleRepo.findByInstanceKey(instanceKey);
      } else {
        rules = await ruleRepo.findAll();
      }

      // Enrich with template name
      const enriched = [];
      for (const r of rules) {
        const template = await templateRepo.findById(r.templateId);
        enriched.push({
          ...r,
          templateName: template ? template.name : 'Plantilla eliminada'
        });
      }

      res.json({ success: true, data: enriched });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // GET /rules/:id — Get a rule by ID
  rulesRouter.get('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const rule = await ruleRepo.findById(id);
      if (!rule) return res.status(404).json({ success: false, error: 'Rule not found' });

      const template = await templateRepo.findById(rule.templateId);
      res.json({
        success: true,
        data: {
          ...rule,
          templateName: template ? template.name : 'Plantilla eliminada'
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // POST /rules — Create a new rule
  rulesRouter.post('/', async (req, res) => {
    try {
      const { name, instanceKey, triggerType, trigger, templateId, status } = req.body;

      // Validate template exists
      const template = await templateRepo.findById(templateId);
      if (!template) {
        return res.status(400).json({ success: false, error: 'La plantilla referenciada no existe.' });
      }

      // Validate active rules limit (only if creating as active)
      const ruleStatus = status || 'active';
      if (ruleStatus === 'active') {
        const activeCount = await ruleRepo.countActiveByInstance(instanceKey);
        if (activeCount >= 5) {
          return res.status(400).json({
            success: false,
            error: 'Máximo 5 reglas activas por instancia. Cree la regla en estado pausado o desactive una regla existente.'
          });
        }
      }

      // Generate createdAt timestamp in GMT-3
      const now = new Date();
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Argentina/Buenos_Aires',
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
        hour12: false
      });
      const parts = formatter.format(now).split(', ');
      const [m, d, y] = parts[0].split('/');
      const timeStr = parts[1];
      const createdAt = `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y} ${timeStr}`;

      const rule = await ruleRepo.create({
        name,
        instanceKey,
        triggerType,
        trigger,
        templateId,
        status: ruleStatus,
        createdAt
      });

      // Refresh in-memory cache if rule is active
      if (ruleStatus === 'active' && autoReplyService) {
        await autoReplyService.refreshRulesForInstance(instanceKey);
      }

      res.status(201).json({ success: true, data: rule });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  // PATCH /rules/:id/toggle — Toggle status active <-> paused
  rulesRouter.patch('/:id/toggle', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const existing = await ruleRepo.findById(id);
      if (!existing) return res.status(404).json({ success: false, error: 'Regla no encontrada.' });

      const newStatus = existing.status === 'active' ? 'paused' : 'active';

      // If activating, check limit
      if (newStatus === 'active') {
        const activeCount = await ruleRepo.countActiveByInstance(existing.instanceKey);
        if (activeCount >= 5) {
          return res.status(400).json({
            success: false,
            error: 'Máximo 5 reglas activas por instancia alcanzado.'
          });
        }
      }

      const updated = await ruleRepo.update(id, { status: newStatus });

      // Refresh in-memory cache
      if (autoReplyService) {
        await autoReplyService.refreshRulesForInstance(existing.instanceKey);
      }

      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  // DELETE /rules/:id — Delete a rule permanently
  rulesRouter.delete('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const existing = await ruleRepo.findById(id);
      if (!existing) return res.status(404).json({ success: false, error: 'Regla no encontrada.' });

      const { instanceKey } = existing;
      const deleted = await ruleRepo.delete(id);
      if (!deleted) return res.status(404).json({ success: false, error: 'Regla no encontrada.' });

      // Refresh in-memory cache
      if (autoReplyService) {
        await autoReplyService.refreshRulesForInstance(instanceKey);
      }

      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return rulesRouter;
}
