import express from 'express';
import { computeNextSendDate } from '../../../domain/services/DateCalculationService.js';

function parseId(raw, res) {
  const id = parseInt(raw, 10);
  if (isNaN(id) || id <= 0) {
    res.status(400).json({ success: false, error: 'Invalid ID parameter.' });
    return null;
  }
  return id;
}

export function createSchedulesRouter(scheduleRepo, contactRepo, templateRepo) {
  const schedulesRouter = express.Router();

  schedulesRouter.get('/', async (req, res) => {
    try {
      const schedules = await scheduleRepo.findAll();
      // Enrich with contact and template names for the frontend
      const enriched = [];
      for (const s of schedules) {
        const contact = await contactRepo.findById(s.contactId);
        const template = await templateRepo.findById(s.templateId);
        enriched.push({
          ...s,
          contactName: contact ? contact.name : 'Unknown Contact',
          contactNumber: contact ? contact.number : 'Unknown Number',
          templateName: template ? template.name : 'Unknown Template'
        });
      }
      res.json({ success: true, data: enriched });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  schedulesRouter.post('/', async (req, res) => {
    try {
      const { contactId, instanceKey, intervalDays, startDate, templateId } = req.body;
      
      // Auto calculate nextSendDate using DateCalculationService
      const nextSendDate = computeNextSendDate(startDate, intervalDays);

      const schedule = await scheduleRepo.create({
        contactId,
        instanceKey,
        intervalDays,
        startDate,
        nextSendDate,
        templateId,
        status: 'active'
      });
      res.status(201).json({ success: true, data: schedule });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  schedulesRouter.put('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const existing = await scheduleRepo.findById(id);
      if (!existing) return res.status(404).json({ success: false, error: 'Schedule not found' });
      
      const updates = { ...req.body };
      
      // If interval or startDate changes, recalculate nextSendDate
      if (updates.intervalDays || updates.startDate) {
        const newStartDate = updates.startDate || existing.startDate;
        const newInterval = updates.intervalDays || existing.intervalDays;
        updates.nextSendDate = computeNextSendDate(newStartDate, newInterval);
      }

      const updated = await scheduleRepo.update(id, updates);
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  schedulesRouter.patch('/:id/toggle', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const existing = await scheduleRepo.findById(id);
      if (!existing) return res.status(404).json({ success: false, error: 'Schedule not found' });
      
      const newStatus = existing.status === 'active' ? 'paused' : 'active';
      const updated = await scheduleRepo.update(id, { status: newStatus });
      
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({ success: false, error: error.message });
    }
  });

  schedulesRouter.delete('/:id', async (req, res) => {
    try {
      const id = parseId(req.params.id, res);
      if (id === null) return;
      const deleted = await scheduleRepo.delete(id);
      if (!deleted) return res.status(404).json({ success: false, error: 'Schedule not found' });
      
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  return schedulesRouter;
}
