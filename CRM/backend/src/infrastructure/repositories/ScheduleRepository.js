import path from 'node:path';
import { BaseRepository } from './BaseRepository.js';
import { ScheduleConfig } from '../../domain/entities/ScheduleConfig.js';

export class ScheduleRepository extends BaseRepository {
  /**
   * @param {string} [dataDir='backend/data'] 
   */
  constructor(dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data')) {
    super(path.join(dataDir, 'schedules.csv'), [
      'id', 'contactId', 'instanceKey', 'intervalDays', 
      'startDate', 'nextSendDate', 'templateId', 'status', 'lastSentAt'
    ]);
  }

  /**
   * @param {Object} rawRecord 
   * @returns {ScheduleConfig}
   */
  mapToEntity(rawRecord) {
    return new ScheduleConfig({
      id: parseInt(rawRecord.id, 10),
      contactId: parseInt(rawRecord.contactId, 10),
      instanceKey: rawRecord.instanceKey,
      intervalDays: parseInt(rawRecord.intervalDays, 10),
      startDate: rawRecord.startDate,
      nextSendDate: rawRecord.nextSendDate,
      templateId: parseInt(rawRecord.templateId, 10),
      status: rawRecord.status,
      lastSentAt: rawRecord.lastSentAt === '' ? null : rawRecord.lastSentAt
    });
  }

  /**
   * @param {ScheduleConfig} entity 
   * @returns {Object}
   */
  mapToRaw(entity) {
    return {
      id: entity.id.toString(),
      contactId: entity.contactId.toString(),
      instanceKey: entity.instanceKey,
      intervalDays: entity.intervalDays.toString(),
      startDate: entity.startDate,
      nextSendDate: entity.nextSendDate,
      templateId: entity.templateId.toString(),
      status: entity.status,
      lastSentAt: entity.lastSentAt === null ? '' : entity.lastSentAt
    };
  }
}
