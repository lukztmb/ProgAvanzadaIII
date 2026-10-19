import { initialize, query, close } from './src/infrastructure/database/PostgresConnection.js';
import { PgClientRepository } from './src/infrastructure/repositories/PgClientRepository.js';
import { PgPaymentTransactionRepository } from './src/infrastructure/repositories/PgPaymentTransactionRepository.js';
import { PgDebitBatchRepository } from './src/infrastructure/repositories/PgDebitBatchRepository.js';
import { PgJobRepository } from './src/infrastructure/repositories/PgJobRepository.js';
import { PostgresBaseRepository } from './src/infrastructure/repositories/PostgresBaseRepository.js';

async function testDB() {
    try {
        console.log("Initializing DB schema...");
        await initialize();

        console.log("Testing PgJobRepository schema compatibility...");
        const jobRepo = new PgJobRepository();
        await jobRepo.create({
            job_name: 'test_job_1',
            job_type: 'message_cron',
            status: 'active'
        });

        console.log("Testing PgClientRepository (BaseRepository create/update)...");
        // Contacts exist?
        const { rows } = await query("INSERT INTO contacts (name, number) VALUES ('Test Client', '5491112345678') RETURNING id");
        const contactId = rows[0].id;

        const clientRepo = new PgClientRepository();
        const newClient = await clientRepo.create({
            contactId: contactId,
            email: 'test@example.com',
            cuit: '20-12345678-9'
        });
        console.log("Client created:", newClient.id);

        const updatedClient = await clientRepo.update(newClient.id, {
            email: 'updated@example.com'
        });
        console.log("Client updated email:", updatedClient.email);

        console.log("Testing PgDebitBatchRepository...");
        const dbRepo = new PgDebitBatchRepository();
        const batch = await dbRepo.create({
            provider: 'pagos360',
            executionDate: '2026-10-02',
            totalAmount: 1500,
            totalItems: 1
        });
        console.log("Batch created:", batch.id);

        console.log("Testing PgPaymentTransactionRepository...");
        const txRepo = new PgPaymentTransactionRepository();
        const tx = await txRepo.create({
            clientId: newClient.id,
            provider: 'pagos360',
            type: 'debit',
            amount: 1500,
            currency: 'ARS',
            batchId: batch.id
        });
        console.log("Transaction created:", tx.id);

        // cleanup
        await query("DELETE FROM scheduled_jobs WHERE job_name = 'test_job_1'");
        await query("DELETE FROM contacts WHERE id = $1", [contactId]);

        console.log("ALL TESTS PASSED");
    } catch (e) {
        console.error("TEST FAILED:", e);
    } finally {
        await close();
    }
}

testDB();
