import { v4 as uuidv4 } from 'uuid';

const INSTANCE_KEY_PATTERN = /^[a-zA-Z0-9_-]{1,100}$/;

function validateKey(key, res) {
  if (!key || typeof key !== 'string' || !INSTANCE_KEY_PATTERN.test(key)) {
    res.status(400).json({ error: true, message: 'Invalid instance key. Only alphanumeric, hyphens and underscores allowed (max 100 chars).' });
    return false;
  }
  return true;
}

export class InstanceController {
    static async create(req, res) {
        try {
            const key = req.query.key || uuidv4();
            if (req.query.key && !validateKey(key, res)) return;
            const client = req.baileysClient;
            
            await client.initInstance(key);
            
            res.json({
                error: false,
                message: 'Instance initialized successfully',
                key: key
            });
        } catch (error) {
            res.status(500).json({ error: true, message: error.message });
        }
    }

    static async list(req, res) {
        try {
            const client = req.baileysClient;
            const instances = client.listInstances();
            
            res.json({
                error: false,
                message: 'Instances fetched successfully',
                data: instances
            });
        } catch (error) {
            res.status(500).json({ error: true, message: error.message });
        }
    }
    
    static async info(req, res) {
        try {
            const key = req.query.key;
            if (!validateKey(key, res)) return;
            const client = req.baileysClient;
            const instance = client.getInstance(key);
            
            if (!instance) {
                return res.status(404).json({ error: true, message: 'Instance not found' });
            }
            
            res.json({
                error: false,
                instance_data: {
                    status: instance.status,
                    qr: instance.qr,
                }
            });
        } catch (error) {
            res.status(500).json({ error: true, message: error.message });
        }
    }

    static async verify(req, res) {
        try {
            const key = req.query.key;
            if (!validateKey(key, res)) return;
            const client = req.baileysClient;
            const isConnected = await client.verifyConnection(key);
            
            res.json({
                error: false,
                connected: isConnected
            });
        } catch (error) {
            res.status(500).json({ error: true, message: error.message });
        }
    }

    static async delete(req, res) {
        try {
            const key = req.query.key;
            if (!validateKey(key, res)) return;
            const client = req.baileysClient;

            // Cascade delete auto-reply rules for this instance
            if (req.ruleRepo) {
                await req.ruleRepo.deleteByInstanceKey(key);
            }

            // Clear in-memory rule cache if autoReplyService is available
            if (req.autoReplyService) {
                req.autoReplyService.clearRulesForInstance(key);
            }

            await client.deleteInstance(key);
            
            res.json({
                error: false,
                message: 'Instance deleted'
            });
        } catch (error) {
            res.status(500).json({ error: true, message: error.message });
        }
    }
}
