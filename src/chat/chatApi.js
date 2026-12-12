// Thin API layer for the chat subsystem. Mirrors the style of src/api/*.js —
// one module of named functions over the shared axios instance.
import api from '../api/axios';
import { getSocketId } from './echo';

// Header carrying the current WebSocket connection id so the backend's
// broadcast()->toOthers() can skip echoing an event back to the originating tab.
function socketHeader(extra = {}) {
  const id = getSocketId();
  return id ? { 'X-Socket-Id': id, ...extra } : extra;
}

export const chatApi = {
  // ── Conversations ──────────────────────────────────────────────────────────
  listConversations: (params = {}) => api.get('/chat/conversations', { params }),
  // Direct thread with one person under a subject. Two colleagues may hold
  // several threads; the subject is what tells them apart. No subject reopens
  // the pair's untitled thread.
  startConversation: (userId, subject) =>
    api.post('/chat/conversations', { type: 'direct', user_id: userId, subject: subject || null }),
  createGroup: ({ name, subject, description, memberIds }) =>
    api.post('/chat/conversations', {
      type: 'group', name, subject: subject || null, description: description || null, member_ids: memberIds,
    }),
  updateConversation: (id, data) => api.put(`/chat/conversations/${id}`, data),
  showConversation: (id) => api.get(`/chat/conversations/${id}`),
  // Group membership.
  addMembers: (id, userIds) => api.post(`/chat/conversations/${id}/members`, { user_ids: userIds }),
  removeMember: (id, userId) => api.delete(`/chat/conversations/${id}/members/${userId}`),
  setMemberRole: (id, userId, role) => api.put(`/chat/conversations/${id}/members/${userId}/role`, { role }),
  leaveGroup: (id) => api.post(`/chat/conversations/${id}/leave`),
  getMessages: (id, params = {}) => api.get(`/chat/conversations/${id}/messages`, { params }),
  markRead: (id) => api.post(`/chat/conversations/${id}/read`, {}, { headers: socketHeader() }),
  markDelivered: (id) => api.post(`/chat/conversations/${id}/delivered`, {}, { headers: socketHeader() }),
  pin: (id, pinned) => api.post(`/chat/conversations/${id}/pin`, { pinned }),
  archive: (id, archived) => api.post(`/chat/conversations/${id}/archive`, { archived }),
  mute: (id, muted) => api.post(`/chat/conversations/${id}/mute`, { muted }),

  // ── Messages ────────────────────────────────────────────────────────────────
  // `payload` may be a plain object (text) or FormData (attachments). We let the
  // browser set the multipart boundary for FormData by clearing Content-Type.
  sendMessage: (conversationId, payload, onUploadProgress) => {
    const isForm = payload instanceof FormData;
    return api.post(`/chat/conversations/${conversationId}/messages`, payload, {
      headers: socketHeader(),
      // A 3 MB voice note on a slow line takes longer than the 15s default,
      // and the bubble then goes grey even though the person did send it.
      timeout: isForm ? 0 : undefined,
      transformRequest: isForm
        ? [(data, headers) => {
            delete headers['Content-Type'];
            return data;
          }]
        : undefined,
      onUploadProgress,
    });
  },
  // One piece of a file. Kept under 900 KB so a host whose PHP cap is 2 MB
  // still accepts it.
  uploadChunk: (payload, onUploadProgress) => api.post('/chat/uploads', payload, {
    timeout: 0,
    headers: socketHeader(),
    transformRequest: [(data, headers) => {
      delete headers['Content-Type'];
      return data;
    }],
    onUploadProgress,
  }),
  editMessage: (messageId, body) => api.put(`/chat/messages/${messageId}`, { body }, { headers: socketHeader() }),
  reactToMessage: (messageId, emoji) => api.post(`/chat/messages/${messageId}/reaction`, { emoji }, { headers: socketHeader() }),
  deleteMessage: (messageId) => api.delete(`/chat/messages/${messageId}`, { headers: socketHeader() }),
  forwardMessage: (messageId, conversationIds) =>
    api.post(`/chat/messages/${messageId}/forward`, { conversation_ids: conversationIds }),
  searchMessages: (q, conversationId) =>
    api.get('/chat/messages/search', { params: { q, conversation_id: conversationId } }),

  // ── Contacts (new-chat picker) ──────────────────────────────────────────────
  contacts: (params = {}) => api.get('/chat/contacts', { params }),

  // ── Presence ────────────────────────────────────────────────────────────────
  presenceOnline: () => api.post('/chat/presence/online'),
  presenceOffline: () => api.post('/chat/presence/offline'),

  // ── Settings ────────────────────────────────────────────────────────────────
  getSettings: () => api.get('/chat/settings'),
  updateSettings: (data) => api.put('/chat/settings', data),
};

export default chatApi;
