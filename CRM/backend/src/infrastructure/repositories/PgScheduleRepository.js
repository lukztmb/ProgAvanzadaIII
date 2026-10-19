import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { ScheduleConfig } from '../../domain/entities/ScheduleConfig.js';

export class PgScheduleRepository extends PostgresBaseRepository {
  constructor() {
    super('schedule_configs');
  }
  
  get columns() {
    return ['id', 'contact_id', 'instance_key', 'interval_days', 'start_date', 'next_send_date', 'template_id', 'status', 'last_sent_at'];
  }
  
  mapToEntity(row) {
    return new ScheduleConfig({
      id: row.id,
      contactId: row.contact_id,
      instanceKey: row.instance_key,
      intervalDays: row.interval_days,
      startDate: row.start_date,
      nextSendDate: row.next_send_date,
      templateId: row.template_id,
      status: row.status,
      lastSentAt: row.last_sent_at
    });
  }
  
  mapToRaw(entity) {
    return {
      contact_id: entity.contactId,
      instance_key: entity.instanceKey,
      interval_days: entity.intervalDays,
      start_date: entity.startDate,
      next_send_date: entity.nextSendDate,
      template_id: entity.templateId,
      status: entity.status,
      last_sent_at: entity.lastSentAt
    };
  }
}
