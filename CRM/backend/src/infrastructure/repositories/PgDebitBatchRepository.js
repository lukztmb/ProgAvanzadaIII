import { PostgresBaseRepository } from './PostgresBaseRepository.js';
import { DebitBatch } from '../../domain/entities/DebitBatch.js';

export class PgDebitBatchRepository extends PostgresBaseRepository {
  constructor() {
    super('debit_batches');
  }

  get columns() {
    return ['id', 'provider', 'execution_date', 'status', 'total_amount', 'total_items', 'success_count', 'failure_count', 'provider_batch_id', 'created_at', 'completed_at'];
  }

  mapToEntity(row) {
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

  mapToRaw(entity) {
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
}
