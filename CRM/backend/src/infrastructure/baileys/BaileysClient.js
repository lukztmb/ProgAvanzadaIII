import { makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'fs';
import path from 'path';

const logger = pino({ level: 'info' });

export class BaileysClient {
    constructor() {
        this.instances = new Map(); // instance_key -> sock
        this.onMessageReceived = null; // callback: (instanceKey, senderJid, text, pushName) => void
    }

    /**
     * Registers a callback to be invoked when a valid incoming text message is received.
     * @param {Function} callback - (instanceKey, senderJid, text, pushName) => void
     */
    setOnMessageReceived(callback) {
        this.onMessageReceived = callback;
    }

    async loadSavedInstances() {
        const authBaseFolder = path.join(process.cwd(), 'auth_info');
        if (!fs.existsSync(authBaseFolder)) return;

        const folders = fs.readdirSync(authBaseFolder);
        for (const folder of folders) {
            const folderPath = path.join(authBaseFolder, folder);
            if (fs.lstatSync(folderPath).isDirectory()) {
                console.log(`Loading saved instance: ${folder}`);
                await this.initInstance(folder);
            }
        }
    }


    async initInstance(key, force = false) {
        if (!force && this.instances.has(key)) {
            return this.instances.get(key);
        }

        const authFolder = path.join(process.cwd(), 'auth_info', key);
        if (!fs.existsSync(authFolder)) {
            fs.mkdirSync(authFolder, { recursive: true });
        }

        const { state, saveCreds } = await useMultiFileAuthState(authFolder);

        const sock = makeWASocket({
            auth: state,
            logger: logger,
            browser: ['Ubuntu', 'Chrome', '10.15.7'], // Common workaround for WA connection loops
        });

        sock.ev.on('creds.update', saveCreds);

        const instanceData = {
            key,
            sock,
            qr: '',
            status: 'connecting',
        };

        this.instances.set(key, instanceData);

        sock.ev.on('connection.update', (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                console.log(`[Baileys] QR Code generated for instance: ${key}`);
                console.log(`[Baileys] QR Data: ${qr}`);
                instanceData.qr = qr;
                instanceData.status = 'qr_ready';
            }

            if (connection === 'close') {
                const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut;
                instanceData.status = 'disconnected';
                instanceData.qr = '';
                
                if (shouldReconnect) {
                    setTimeout(() => {
                        this.initInstance(key, true); // reconnect, forcing new socket
                    }, 2000);
                } else {
                    this.instances.delete(key);
                    fs.rmSync(authFolder, { recursive: true, force: true });
                }
            } else if (connection === 'open') {
                instanceData.status = 'connected';
                instanceData.qr = '';
            }
        });

        // Incoming message listener — delegates to registered callback
        sock.ev.on('messages.upsert', async ({ messages, type }) => {
            if (type !== 'notify') return;
            if (!this.onMessageReceived) return;

            for (const msg of messages) {
                if (!msg.message || msg.key.fromMe) continue;
                if (msg.key.remoteJid?.endsWith('@g.us')) continue;

                const text = msg.message.conversation
                    || msg.message.extendedTextMessage?.text
                    || null;
                if (!text) continue;

                const pushName = msg.pushName || null;
                this.onMessageReceived(key, msg.key.remoteJid, text, pushName);
            }
        });

        return instanceData;
    }

    getInstance(key) {
        return this.instances.get(key);
    }

    async sendMessage(key, to, message) {
        const instance = this.instances.get(key);
        if (!instance || instance.status !== 'connected') {
            throw new Error(`Instance ${key} is not connected`);
        }

        // WhatsApp IDs are typically phone@s.whatsapp.net
        const jid = to.includes('@') ? to : `${to}@s.whatsapp.net`;
        return await instance.sock.sendMessage(jid, { text: message });
    }

    listInstances() {
        const result = [];
        for (const [key, data] of this.instances.entries()) {
            result.push({
                instance_key: key,
                status: data.status,
                qr: data.qr
            });
        }
        return result;
    }

    async verifyConnection(key) {
        const instance = this.instances.get(key);
        if (!instance || instance.status !== 'connected') {
            return false;
        }
        try {
            // Send a packet to Baileys/WhatsApp to verify active connection
            if (instance.sock && instance.sock.user && instance.sock.user.id) {
                await instance.sock.presenceSubscribe(instance.sock.user.id);
                return true;
            }
            return false;
        } catch (error) {
            console.error('Verify connection error:', error);
            return false;
        }
    }
    async deleteInstance(key) {
        const instance = this.instances.get(key);
        if (instance) {
            if (instance.sock) {
                try { instance.sock.logout(); } catch (e) {}
                try { instance.sock.end(); } catch (e) {}
            }
            this.instances.delete(key);
        }
        const authFolder = path.join(process.cwd(), 'auth_info', key);
        if (fs.existsSync(authFolder)) {
            fs.rmSync(authFolder, { recursive: true, force: true });
        }
    }
}
