import axios from 'axios';
import { Capacitor } from '@capacitor/core';

// In Capacitor Android WebView, localhost refers to the WebView asset loader itself.
// Configure VITE_API_URL in Render / .env.android so no code edits are needed between environments.
const DEFAULT_BASE_URL = Capacitor.isNativePlatform()
    ? 'https://progavanzadaiii.onrender.com'
    : 'http://localhost:3333';

const rawBaseUrl = (import.meta.env.VITE_API_URL || DEFAULT_BASE_URL).trim();
const BASE_URL = rawBaseUrl.replace(/\/+$/, '');

if (import.meta.env.PROD && !import.meta.env.VITE_API_URL) {
    console.warn('[api] VITE_API_URL is not set in production build; falling back to:', BASE_URL);
}

export const apiClient = axios.create({
    baseURL: BASE_URL,
    headers: {
        'Content-Type': 'application/json'
    }
});

apiClient.interceptors.request.use((config) => {
    const token = localStorage.getItem('crm_token');
    if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

apiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            localStorage.removeItem('crm_token');
            localStorage.removeItem('crm_user');
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('auth:expired'));
            }
        }
        return Promise.reject(error);
    }
);

export const api = {
    // Auth
    login: async (username?: string, password?: string) => {
        try {
            const res = await apiClient.post('/api/v1/auth/login', { username, password });
            return res.data;
        } catch (err: any) {
            return { success: false, error: err.response?.data?.error || err.message };
        }
    },

    // Instances
    initInstance: async (key: string) => {
        const res = await apiClient.post(`/instance/init?key=${key}`);
        return res.data;
    },
    listInstances: async () => {
        const res = await apiClient.get('/instance/list');
        return res.data;
    },
    getInstanceInfo: async (key: string) => {
        const res = await apiClient.get(`/instance/info?key=${key}`);
        return res.data;
    },
    verifyConnection: async (key: string) => {
        const res = await apiClient.get(`/instance/verify?key=${key}`);
        return res.data;
    },
    deleteInstance: async (key: string) => {
        const res = await apiClient.delete(`/instance/delete?key=${key}`);
        return res.data;
    },
    
    // Messages
    sendMessage: async (key: string, to: string, message: string) => {
        const res = await apiClient.post(`/message/text?key=${key}`, {
            id: to,
            message
        });
        return res.data;
    },

    // Contacts
    getContacts: async () => {
        const res = await apiClient.get('/contacts');
        return res.data;
    },
    getContact: async (id: number) => {
        const res = await apiClient.get(`/contacts/${id}`);
        return res.data;
    },
    createContact: async (data: any) => {
        const res = await apiClient.post('/contacts', data);
        return res.data;
    },
    updateContact: async (id: number, data: any) => {
        const res = await apiClient.put(`/contacts/${id}`, data);
        return res.data;
    },
    deleteContact: async (id: number) => {
        const res = await apiClient.delete(`/contacts/${id}`);
        return res.data;
    },

    // Templates
    getTemplates: async () => {
        const res = await apiClient.get('/templates');
        return res.data;
    },
    createTemplate: async (data: { name: string; template: string }) => {
        const res = await apiClient.post('/templates', data);
        return res.data;
    },
    updateTemplate: async (id: number, data: any) => {
        const res = await apiClient.put(`/templates/${id}`, data);
        return res.data;
    },
    deleteTemplate: async (id: number) => {
        const res = await apiClient.delete(`/templates/${id}`);
        return res.data;
    },

    // Schedules
    getSchedules: async () => {
        const res = await apiClient.get('/schedules');
        return res.data;
    },
    createSchedule: async (data: any) => {
        const res = await apiClient.post('/schedules', data);
        return res.data;
    },
    updateSchedule: async (id: number, data: any) => {
        const res = await apiClient.put(`/schedules/${id}`, data);
        return res.data;
    },
    deleteSchedule: async (id: number) => {
        const res = await apiClient.delete(`/schedules/${id}`);
        return res.data;
    },
    toggleSchedule: async (id: number) => {
        const res = await apiClient.patch(`/schedules/${id}/toggle`);
        return res.data;
    },

    // Rules
    getRules: async (instanceKey?: string) => {
        const params = instanceKey ? `?instanceKey=${instanceKey}` : '';
        const { data } = await apiClient.get(`/rules${params}`);
        return data;
    },
    getRule: async (id: number) => {
        const { data } = await apiClient.get(`/rules/${id}`);
        return data;
    },
    createRule: async (ruleData: {
        name: string;
        instanceKey: string;
        triggerType: 'keyword' | 'regex';
        trigger: string;
        templateId: number;
        status: 'active' | 'paused';
    }) => {
        const { data } = await apiClient.post('/rules', ruleData);
        return data;
    },
    toggleRule: async (id: number) => {
        const { data } = await apiClient.patch(`/rules/${id}/toggle`);
        return data;
    },
    deleteRule: async (id: number) => {
        const { data } = await apiClient.delete(`/rules/${id}`);
        return data;
    },

    // Backup
    exportData: async (type: 'contacts' | 'templates' | 'schedules' | 'rules' | 'all') => {
        const res = await apiClient.get(`/backup/export?type=${type}`, { responseType: 'blob' });
        return res.data;
    },
    importData: async (file: File, type: 'contacts' | 'templates' | 'schedules' | 'rules' | 'all') => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('type', type);
        const res = await apiClient.post('/backup/import', formData, {
            headers: {
                'Content-Type': 'multipart/form-data'
            }
        });
        return res.data;
    },

    // Clients
    getClients: async () => {
        const res = await apiClient.get('/clients');
        return res.data;
    },
    getClient: async (id: number) => {
        const res = await apiClient.get(`/clients/${id}`);
        return res.data;
    },
    createClient: async (data: any) => {
        const res = await apiClient.post('/clients', data);
        return res.data;
    },
    updateClient: async (id: number, data: any) => {
        const res = await apiClient.put(`/clients/${id}`, data);
        return res.data;
    },
    deleteClient: async (id: number) => {
        const res = await apiClient.delete(`/clients/${id}`);
        return res.data;
    },

    // Payment Methods
    getPaymentMethods: async (clientId?: number) => {
        const params = clientId ? `?clientId=${clientId}` : '';
        const res = await apiClient.get(`/payments/methods${params}`);
        return res.data;
    },
    createPaymentMethod: async (data: any) => {
        const res = await apiClient.post('/payments/methods', data);
        return res.data;
    },
    updatePaymentMethod: async (id: number, data: any) => {
        const res = await apiClient.put(`/payments/methods/${id}`, data);
        return res.data;
    },
    deletePaymentMethod: async (id: number) => {
        const res = await apiClient.delete(`/payments/methods/${id}`);
        return res.data;
    },

    // Transactions
    getTransactions: async (filters?: { clientId?: number; status?: string }) => {
        const params = new URLSearchParams();
        if (filters?.clientId) params.set('clientId', String(filters.clientId));
        if (filters?.status) params.set('status', filters.status);
        const qs = params.toString() ? `?${params.toString()}` : '';
        const res = await apiClient.get(`/payments/transactions${qs}`);
        return res.data;
    },
    getTransaction: async (id: number) => {
        const res = await apiClient.get(`/payments/transactions/${id}`);
        return res.data;
    },
    sendPaymentLink: async (data: { clientId: number; amount: number; description: string; provider: string; instanceKey: string }) => {
        const res = await apiClient.post('/payments/transactions/send-link', data);
        return res.data;
    },
    syncTransaction: async (id: number) => {
        const res = await apiClient.post(`/payments/transactions/${id}/sync`);
        return res.data;
    },

    // Debit Batches
    getDebitBatches: async () => {
        const res = await apiClient.get('/payments/batches');
        return res.data;
    },
    getDebitBatch: async (id: number) => {
        const res = await apiClient.get(`/payments/batches/${id}`);
        return res.data;
    },
    generateDebitBatch: async (data?: { provider?: string; debitDate?: string }) => {
        const res = await apiClient.post('/payments/batches/generate', data || {});
        return res.data;
    },

    // === MP Subscriptions ===
    getMpSubscriptions: async () => {
        const res = await apiClient.get('/api/v1/mp/subscriptions');
        return res.data;
    },
    getMpSubscription: async (id: number) => {
        const res = await apiClient.get(`/api/v1/mp/subscriptions/${id}`);
        return res.data;
    },
    getMpSubscriptionsByClient: async (clientId: number) => {
        const res = await apiClient.get(`/api/v1/mp/subscriptions/client/${clientId}`);
        return res.data;
    },
    createMpSubscriptionPlan: async (data: { clientId: number; amount: number; reason: string }) => {
        const res = await apiClient.post('/api/v1/mp/subscriptions/plans', data);
        return res.data;
    },
    updateMpSubscriptionStatus: async (id: number, status: 'cancelled' | 'paused' | 'authorized') => {
        const res = await apiClient.patch(`/api/v1/mp/subscriptions/${id}/status`, { status });
        return res.data;
    },
    syncMpSubscription: async (id: number) => {
        const res = await apiClient.post(`/api/v1/mp/subscriptions/${id}/sync`);
        return res.data;
    }
};
