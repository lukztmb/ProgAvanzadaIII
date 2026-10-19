const fs = require('fs');

let txRepo = fs.readFileSync('src/infrastructure/repositories/PgPaymentTransactionRepository.js', 'utf8');
txRepo = txRepo.replace(/get columns\(\) \{[\s\S]*?\}/, `get columns() {
    return ['id', 'payment_method_id', 'client_id', 'external_id', 'provider', 'type', 'amount', 'currency', 'status', 'idempotency_key', 'batch_id', 'raw_webhook_payload', 'description', 'created_at', 'paid_at'];
  }`);
txRepo = txRepo.replace(/mapToEntity\(row\) \{[\s\S]*?\}\s*mapToRaw/, `mapToEntity(row) {
    return new PaymentTransaction({
      id: row.id,
      clientId: row.client_id ?? row.clientId,
      paymentMethodId: row.payment_method_id ?? row.paymentMethodId,
      batchId: row.batch_id ?? row.batchId,
      amount: typeof row.amount === 'string' ? parseFloat(row.amount) : row.amount,
      currency: row.currency,
      status: row.status,
      externalId: row.external_id ?? row.externalId,
      provider: row.provider,
      type: row.type,
      idempotencyKey: row.idempotency_key ?? row.idempotencyKey,
      rawWebhookPayload: typeof row.raw_webhook_payload === 'string' ? JSON.parse(row.raw_webhook_payload) : row.raw_webhook_payload,
      description: row.description,
      createdAt: row.created_at?.toISOString?.() ?? (row.created_at || null),
      paidAt: row.paid_at?.toISOString?.() ?? (row.paid_at || null)
    });
  }

  mapToRaw`);
txRepo = txRepo.replace(/mapToRaw\(entity\) \{[\s\S]*?\}\s*async findByClientId/, `mapToRaw(entity) {
    return {
      client_id: entity.clientId,
      payment_method_id: entity.paymentMethodId,
      batch_id: entity.batchId,
      amount: entity.amount,
      currency: entity.currency,
      status: entity.status,
      external_id: entity.externalId,
      provider: entity.provider,
      type: entity.type,
      idempotency_key: entity.idempotencyKey,
      raw_webhook_payload: entity.rawWebhookPayload ? JSON.stringify(entity.rawWebhookPayload) : null,
      description: entity.description,
      paid_at: entity.paidAt
    };
  }

  async findByClientId`);
fs.writeFileSync('src/infrastructure/repositories/PgPaymentTransactionRepository.js', txRepo);

let dbRepo = fs.readFileSync('src/infrastructure/repositories/PgDebitBatchRepository.js', 'utf8');
dbRepo = dbRepo.replace(/get columns\(\) \{[\s\S]*?\}/, `get columns() {
    return ['id', 'provider', 'execution_date', 'status', 'total_amount', 'total_items', 'success_count', 'failure_count', 'provider_batch_id', 'created_at', 'completed_at'];
  }`);
dbRepo = dbRepo.replace(/mapToEntity\(row\) \{[\s\S]*?\}\s*mapToRaw/, `mapToEntity(row) {
    let executionDate = row.execution_date ?? row.executionDate;
    if (executionDate && typeof executionDate !== 'string') {
        executionDate = executionDate.toISOString().split('T')[0];
    }
    return new DebitBatch({
      id: row.id,
      provider: row.provider,
      executionDate: executionDate,
      status: row.status,
      totalAmount: typeof row.total_amount === 'string' ? parseFloat(row.total_amount) : (row.total_amount ?? row.totalAmount ?? 0),
      totalItems: row.total_items ?? row.totalItems ?? 0,
      successCount: row.success_count ?? row.successCount ?? 0,
      failureCount: row.failure_count ?? row.failureCount ?? 0,
      providerBatchId: row.provider_batch_id ?? row.providerBatchId,
      createdAt: row.created_at?.toISOString?.() ?? (row.created_at || null),
      completedAt: row.completed_at?.toISOString?.() ?? (row.completed_at || null)
    });
  }

  mapToRaw`);
dbRepo = dbRepo.replace(/mapToRaw\(entity\) \{[\s\S]*?\}\s*\}/, `mapToRaw(entity) {
    return {
      provider: entity.provider,
      execution_date: entity.executionDate,
      status: entity.status,
      total_amount: entity.totalAmount,
      total_items: entity.totalItems,
      success_count: entity.successCount,
      failure_count: entity.failureCount,
      provider_batch_id: entity.providerBatchId,
      completed_at: entity.completedAt
    };
  }
}`);
fs.writeFileSync('src/infrastructure/repositories/PgDebitBatchRepository.js', dbRepo);

// Also fix PgClientRepository
let clRepo = fs.readFileSync('src/infrastructure/repositories/PgClientRepository.js', 'utf8');
clRepo = clRepo.replace(/return new Client\(\{\n[\s\S]*?\}\);/, `return new Client({
      id: row.id,
      contactId: row.contact_id ?? row.contactId,
      name: row.name, // from contacts
      number: row.number, // from contacts
      info: row.info, // from contacts
      email: row.email,
      domicilio: row.domicilio,
      localidad: row.localidad,
      provincia: row.provincia,
      cuit: row.cuit,
      razonSocial: row.razon_social ?? row.razonSocial,
      notas: row.notas,
      createdAt: row.created_at?.toISOString?.() ?? (row.created_at || null),
      updatedAt: row.updated_at?.toISOString?.() ?? (row.updated_at || null)
    });`);
fs.writeFileSync('src/infrastructure/repositories/PgClientRepository.js', clRepo);
