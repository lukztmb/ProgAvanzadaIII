import cron from 'node-cron';
import { ScheduleRepository } from '../repositories/ScheduleRepository.js';
import { ContactRepository } from '../repositories/ContactRepository.js';
import { TemplateRepository } from '../repositories/TemplateRepository.js';
import { advanceNextSendDate, formatDDMMYYYY } from '../../domain/services/DateCalculationService.js';

export class MessageCronJob {
  constructor(baileysClient) {
    this.scheduleRepo = new ScheduleRepository();
    this.contactRepo = new ContactRepository();
    this.templateRepo = new TemplateRepository();
    this.baileysClient = baileysClient;
  }

  start() {
    // Run daily at 06:00:00 AM GMT-3
    cron.schedule('* * * * *', async () => {
      console.log(`[Cron] Waking up at 06:00 AM (GMT-3) to process scheduled messages.`);
      await this.processSchedules();
    }, {
      scheduled: true,
      timezone: 'America/Argentina/Buenos_Aires'
    });
    console.log('[Cron] Scheduled task registered for 06:00 AM (America/Argentina/Buenos_Aires).');
  }

  async processSchedules() {
    try {
      // Formatear hoy
      const now = new Date();
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/Argentina/Buenos_Aires',
        year: 'numeric', month: 'numeric', day: 'numeric'
      });
      const nowGMT3 = new Date(formatter.format(now));
      const todayStr = formatDDMMYYYY(nowGMT3);

      const allSchedules = this.scheduleRepo.findAll();
      const dueSchedules = allSchedules.filter(s => s.status === 'active' && (s.nextSendDate === todayStr || s.startDate === todayStr));

      if (dueSchedules.length === 0) {
        console.log(`[Cron] No messages scheduled for today (${todayStr}).`);
        return;
      }

      for (const schedule of dueSchedules) {
        try {
          const contact = this.contactRepo.findById(schedule.contactId);
          const template = this.templateRepo.findById(schedule.templateId);

          if (!contact || !template) {
            console.error(`[Cron] Schedule ${schedule.id} missing contact or template. Skipping.`);
            continue;
          }

          // Compile message
          const compiledMessage = template.template.replace(/\{\{name\}\}/g, contact.name);

          console.log(`[Cron] Sending message to ${contact.number} via instance ${schedule.instanceKey}:\n"${compiledMessage}"`);

          if (this.baileysClient) {
            await this.baileysClient.sendMessage(schedule.instanceKey, contact.number, compiledMessage);
          } else {
            console.warn(`[Cron] Warning: BaileysClient not provided, skipping actual send.`);
          }

          // Advance date on success
          const newNextSendDate = advanceNextSendDate(schedule.nextSendDate, schedule.intervalDays);

          // Timestamp for lastSentAt
          const timeFormatter = new Intl.DateTimeFormat('en-US', {
            timeZone: 'America/Argentina/Buenos_Aires',
            year: 'numeric', month: 'numeric', day: 'numeric',
            hour: 'numeric', minute: 'numeric', second: 'numeric',
            hour12: false
          });
          const timeParts = timeFormatter.format(now).split(', '); // "8/24/2026, 06:00:02"
          const [m, d, y] = timeParts[0].split('/');
          const timeStr = timeParts[1];
          const lastSentAt = `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y} ${timeStr}`;

          this.scheduleRepo.update(schedule.id, {
            nextSendDate: newNextSendDate,
            lastSentAt: lastSentAt
          });

          console.log(`[Cron] Successfully processed schedule ${schedule.id}. Next send: ${newNextSendDate}`);
        } catch (err) {
          console.error(`[Cron] Failed to process schedule ${schedule.id}:`, err);
        }
      }
    } catch (err) {
      console.error(`[Cron] Fatal error during schedule processing:`, err);
    }
  }
}
