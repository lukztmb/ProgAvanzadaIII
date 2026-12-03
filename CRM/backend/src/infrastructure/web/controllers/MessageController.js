export class MessageController {
    static async sendText(req, res) {
        try {
            const { key } = req.query;
            const { id, message } = req.body;
            const client = req.baileysClient;

            if (!key || !id || !message) {
                return res.status(400).json({ error: true, message: 'Missing parameters: key (query), id (body), message (body)' });
            }

            const dispatcher = req.messageDispatcher;
            const response = dispatcher
                ? await dispatcher.send({
                    instanceKey: key,
                    to: id,
                    text: message,
                    mode: 'queued',
                    ttlMs: 5000
                  })
                : await client.sendMessage(key, id, message);

            res.json({
                error: false,
                message: 'Message sent successfully',
                data: response
            });
        } catch (error) {
            res.status(500).json({ error: true, message: error.message });
        }
    }
}
