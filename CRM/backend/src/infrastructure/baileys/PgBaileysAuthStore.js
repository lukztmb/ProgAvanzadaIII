import { initAuthCreds, BufferJSON, proto } from '@whiskeysockets/baileys';
import { query as defaultQuery } from '../database/PostgresConnection.js';

const CREDS_KEY_ID = 'creds';

function serializeForPg(value) {
  return JSON.stringify(value, BufferJSON.replacer);
}

function deserializeFromPg(raw) {
  if (raw === null || raw === undefined) return null;
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
  return JSON.parse(text, BufferJSON.reviver);
}

/**
 * PostgreSQL-backed AuthenticationState store for Baileys.
 * Replaces ephemeral local disk storage (useMultiFileAuthState) so WhatsApp
 * sessions survive Render container suspensions, cold starts, and redeploys.
 */
export class PgBaileysAuthStore {
  /**
   * @param {Object} [options]
   * @param {Function} [options.queryFn] - Custom SQL query function (for testing/DI)
   */
  constructor({ queryFn = defaultQuery } = {}) {
    this.query = queryFn;
    this._writeChains = new Map(); // instanceKey -> Promise tail
    this._pendingWrites = new Set(); // active Promise references for graceful flush
    this._deletedInstances = new Set(); // guards against late async writes after delete
  }

  /**
   * Serializes write operations per instance so creds/keys never overwrite out of order.
   * @private
   */
  _enqueueWrite(instanceKey, task) {
    const prev = this._writeChains.get(instanceKey) || Promise.resolve();
    const run = prev
      .catch(() => {})
      .then(async () => {
        if (this._deletedInstances.has(instanceKey)) {
          return;
        }
        return await task();
      });

    this._writeChains.set(instanceKey, run);
    this._pendingWrites.add(run);

    const cleanup = () => {
      this._pendingWrites.delete(run);
      if (this._writeChains.get(instanceKey) === run) {
        this._writeChains.delete(instanceKey);
      }
    };
    run.then(cleanup, cleanup);
    return run;
  }

  async ensureInstance(instanceKey, { status = 'connecting', registered = false } = {}) {
    this._deletedInstances.delete(instanceKey);
    await this.query(
      `INSERT INTO whatsapp_instances (instance_key, status, registered, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (instance_key)
       DO UPDATE SET status = EXCLUDED.status, updated_at = NOW()`,
      [instanceKey, status, Boolean(registered)]
    );
  }

  async updateInstanceMeta(instanceKey, { status, registered, lastDisconnectCode } = {}) {
    if (this._deletedInstances.has(instanceKey)) return;

    const sets = ['updated_at = NOW()'];
    const params = [];

    if (status !== undefined) {
      params.push(status);
      sets.push(`status = $${params.length}`);
    }
    if (registered !== undefined) {
      params.push(Boolean(registered));
      sets.push(`registered = $${params.length}`);
    }
    if (lastDisconnectCode !== undefined) {
      params.push(lastDisconnectCode);
      sets.push(`last_disconnect_code = $${params.length}`);
    }

    params.push(instanceKey);
    await this.query(
      `UPDATE whatsapp_instances SET ${sets.join(', ')} WHERE instance_key = $${params.length}`,
      params
    );
  }

  async listRegisteredInstances() {
    const { rows } = await this.query(
      `SELECT instance_key, status, registered, last_disconnect_code
       FROM whatsapp_instances
       WHERE registered = TRUE
       ORDER BY updated_at ASC`
    );
    return rows.map((r) => r.instance_key);
  }

  async deleteInstance(instanceKey) {
    this._deletedInstances.add(instanceKey);

    // Wait for any in-flight write for this instance to settle before deleting
    const inflight = this._writeChains.get(instanceKey);
    if (inflight) {
      try {
        await inflight;
      } catch {
        // ignore write errors for an instance being deleted
      }
    }

    await this.query(
      'DELETE FROM whatsapp_instances WHERE instance_key = $1',
      [instanceKey]
    );
  }

  /**
   * Waits for all in-flight credential/key writes across all instances to finish.
   * Used during SIGTERM/SIGINT graceful shutdown on Render.
   * @param {number} [timeoutMs=8000]
   */
  async flushPendingWrites(timeoutMs = 8000) {
    const pending = Array.from(this._pendingWrites);
    if (pending.length === 0) return;

    let timer;
    try {
      await Promise.race([
        Promise.allSettled(pending),
        new Promise((resolve) => {
          timer = setTimeout(resolve, timeoutMs);
        })
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Builds a Baileys-compatible { state, saveCreds } object backed by PostgreSQL.
   * @param {string} instanceKey
   */
  async useAuthState(instanceKey) {
    this._deletedInstances.delete(instanceKey);
    await this.ensureInstance(instanceKey, { status: 'connecting' });

    const { rows } = await this.query(
      'SELECT data FROM whatsapp_auth_state WHERE instance_key = $1 AND key_id = $2',
      [instanceKey, CREDS_KEY_ID]
    );

    const creds = rows.length > 0 && rows[0].data
      ? deserializeFromPg(rows[0].data)
      : initAuthCreds();

    const saveCreds = async () => {
      return this._enqueueWrite(instanceKey, async () => {
        const serialized = serializeForPg(creds);
        const isRegistered = Boolean(creds?.registered);

        await this.query(
          `INSERT INTO whatsapp_instances (instance_key, status, registered, updated_at)
           VALUES ($1, 'connecting', $2, NOW())
           ON CONFLICT (instance_key)
           DO UPDATE SET registered = EXCLUDED.registered, updated_at = NOW()`,
          [instanceKey, isRegistered]
        );

        await this.query(
          `INSERT INTO whatsapp_auth_state (instance_key, key_id, data, updated_at)
           VALUES ($1, $2, $3::jsonb, NOW())
           ON CONFLICT (instance_key, key_id)
           DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
          [instanceKey, CREDS_KEY_ID, serialized]
        );
      });
    };

    const keys = {
      get: async (type, ids) => {
        const result = {};
        if (!Array.isArray(ids) || ids.length === 0) return result;

        const keyIds = ids.map((id) => `${type}-${id}`);
        const { rows: keyRows } = await this.query(
          `SELECT key_id, data
           FROM whatsapp_auth_state
           WHERE instance_key = $1 AND key_id = ANY($2::varchar[])`,
          [instanceKey, keyIds]
        );

        const rowMap = new Map();
        for (const row of keyRows) {
          rowMap.set(row.key_id, row.data);
        }

        for (const id of ids) {
          const fullKey = `${type}-${id}`;
          let value = rowMap.has(fullKey) ? deserializeFromPg(rowMap.get(fullKey)) : null;
          if (type === 'app-state-sync-key' && value) {
            value = proto.Message.AppStateSyncKeyData.fromObject(value);
          }
          result[id] = value;
        }
        return result;
      },

      set: async (data) => {
        return this._enqueueWrite(instanceKey, async () => {
          const toUpsertKeys = [];
          const toUpsertValues = [];
          const toDeleteKeys = [];

          for (const category of Object.keys(data)) {
            const entries = data[category];
            if (!entries) continue;
            for (const id of Object.keys(entries)) {
              const value = entries[id];
              const keyId = `${category}-${id}`;
              if (value !== null && value !== undefined) {
                toUpsertKeys.push(keyId);
                toUpsertValues.push(serializeForPg(value));
              } else {
                toDeleteKeys.push(keyId);
              }
            }
          }

          if (toUpsertKeys.length > 0) {
            await this.query(
              `INSERT INTO whatsapp_auth_state (instance_key, key_id, data, updated_at)
               SELECT $1, k, d::jsonb, NOW()
               FROM UNNEST($2::varchar[], $3::text[]) AS t(k, d)
               ON CONFLICT (instance_key, key_id)
               DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
              [instanceKey, toUpsertKeys, toUpsertValues]
            );
          }

          if (toDeleteKeys.length > 0) {
            await this.query(
              `DELETE FROM whatsapp_auth_state
               WHERE instance_key = $1 AND key_id = ANY($2::varchar[])`,
              [instanceKey, toDeleteKeys]
            );
          }
        });
      }
    };

    return {
      state: { creds, keys },
      saveCreds
    };
  }
}
