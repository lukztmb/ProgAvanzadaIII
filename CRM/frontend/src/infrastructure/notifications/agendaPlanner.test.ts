import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENDA_ID_OFFSET,
  buildContent,
  isDueToday,
  planNotifications,
  todayDDMMYYYY,
  type AgendaLike
} from './agendaPlanner.ts';

test('todayDDMMYYYY formats local date as DD/MM/YYYY', () => {
  const sampleDate = new Date(2026, 10, 17, 9, 30, 0); // 17/11/2026
  assert.strictEqual(todayDDMMYYYY(sampleDate), '17/11/2026');
});

test('isDueToday matches active agendas by nextSendDate or lastSentAt', () => {
  const now = new Date(2026, 10, 17, 10, 0, 0); // 17/11/2026 10:00

  const dueByNextSend: AgendaLike = {
    id: 1,
    status: 'active',
    nextSendDate: '17/11/2026',
    lastSentAt: null,
    contactName: 'Juan Pérez',
    templateName: 'Recordatorio',
    instanceKey: 'ventas'
  };
  assert.strictEqual(isDueToday(dueByNextSend, now), true);

  const dueByLastSentToday: AgendaLike = {
    id: 2,
    status: 'active',
    nextSendDate: '02/12/2026', // already advanced by 06:00 cron
    lastSentAt: '17/11/2026 06:00:02',
    contactName: 'María Gómez',
    templateName: 'Bienvenida',
    instanceKey: 'soporte'
  };
  assert.strictEqual(isDueToday(dueByLastSentToday, now), true);

  const pausedAgenda: AgendaLike = {
    ...dueByNextSend,
    id: 3,
    status: 'paused'
  };
  assert.strictEqual(isDueToday(pausedAgenda, now), false);

  const futureAgenda: AgendaLike = {
    ...dueByNextSend,
    id: 4,
    nextSendDate: '18/11/2026'
  };
  assert.strictEqual(isDueToday(futureAgenda, now), false);
});

test('buildContent formats notification title and body', () => {
  const agenda: AgendaLike = {
    id: 5,
    status: 'active',
    nextSendDate: '17/11/2026',
    contactName: 'Carlos López',
    templateName: 'Aviso Mensual',
    instanceKey: 'instancia-1'
  };

  const content = buildContent(agenda);
  assert.strictEqual(content.title, '📅 Envío programado para hoy');
  assert.strictEqual(
    content.body,
    'Carlos López · Plantilla «Aviso Mensual» · Instancia instancia-1'
  );
});

test('planNotifications separates scheduled (future 08:00) and immediate (today >= 08:00)', () => {
  const agendas: AgendaLike[] = [
    {
      id: 10,
      status: 'active',
      nextSendDate: '17/11/2026',
      lastSentAt: null,
      contactName: 'Cliente Hoy',
      templateName: 'Cobro',
      instanceKey: 'main'
    },
    {
      id: 11,
      status: 'active',
      nextSendDate: '18/11/2026',
      lastSentAt: null,
      contactName: 'Cliente Mañana',
      templateName: 'Cobro',
      instanceKey: 'main'
    },
    {
      id: 12,
      status: 'paused',
      nextSendDate: '17/11/2026',
      lastSentAt: null,
      contactName: 'Cliente Pausado',
      templateName: 'Cobro',
      instanceKey: 'main'
    }
  ];

  // Case A: Before 08:00 (07:00 on 17/11/2026) -> both 17/11 and 18/11 are scheduled for 08:00, none immediate
  const before8am = new Date(2026, 10, 17, 7, 0, 0);
  const planBefore = planNotifications(agendas, before8am);
  assert.strictEqual(planBefore.scheduled.length, 2);
  assert.strictEqual(planBefore.immediate.length, 0);
  assert.strictEqual(planBefore.scheduled[0].notificationId, AGENDA_ID_OFFSET + 10);

  // Case B: After 08:00 (10:30 on 17/11/2026) -> 17/11 is immediate, 18/11 is scheduled for tomorrow 08:00
  const after8am = new Date(2026, 10, 17, 10, 30, 0);
  const planAfter = planNotifications(agendas, after8am);
  assert.strictEqual(planAfter.scheduled.length, 1);
  assert.strictEqual(planAfter.scheduled[0].notificationId, AGENDA_ID_OFFSET + 11);
  assert.strictEqual(planAfter.immediate.length, 1);
  assert.strictEqual(planAfter.immediate[0].id, 10);
});
