/* eslint-disable react-refresh/only-export-components */
// This module intentionally co-locates the provider component, the useChat hook
// and a few pure helpers — a standard React context file shape.
import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { useAuth } from '../admin/context/AuthContext';
import { chatApi } from './chatApi';
import { ensureEcho, disconnectEcho, isRealtimeLive } from './echo';
import { pollParams, receiveSignals } from './callSignals';
import { API_BASE_URL } from '../api/axios';
import { richTextToPlain } from '../utils/richText';
import Swal from 'sweetalert2';

const ChatContext = createContext(null);
const ORIGIN = (API_BASE_URL || 'http://localhost:8000').replace(/\/api\/?$/, '');

// Under the host's 2 MB PHP upload cap, including the multipart wrapper.
const CHUNK_BYTES = 900 * 1024;

async function stageLargeFile(file, onPiece) {
  const uploadId = crypto.randomUUID();
  const total = Math.ceil(file.size / CHUNK_BYTES);
  let sent = 0;
  for (let index = 0; index < total; index += 1) {
    const blob = file.slice(index * CHUNK_BYTES, Math.min(file.size, (index + 1) * CHUNK_BYTES));
    const form = new FormData();
    form.append('upload_id', uploadId);
    form.append('index', String(index));
    form.append('total', String(total));
    form.append('name', file.name || 'file');
    form.append('mime', file.type || 'application/octet-stream');
    form.append('size', String(file.size));
    form.append('chunk', blob, file.name || 'file');
    await chatApi.uploadChunk(form, (ev) => {
      onPiece?.(Math.min(sent + (ev.loaded || 0), file.size));
    });
    sent += blob.size;
  }
  return uploadId;
}

// A short two-note WhatsApp-style chime, synthesised (no audio asset shipped).
let _audioCtx = null;
function playChime() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    _audioCtx = _audioCtx || new Ctx();
    const ctx = _audioCtx;
    if (ctx.state === 'suspended') ctx.resume();
    const tone = (freq, start, dur) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur + 0.05);
    };
    tone(880, 0, 0.14);
    tone(1175, 0.16, 0.2);
  } catch { /* ignore */ }
}

export function ChatProvider({ children }) {
  const { user, isAuthenticated, hasPermission, hasRole } = useAuth();
  const myId = user?.id;

  /* The chat is a staff channel. Without its access and notification grants nothing below runs: no
   * conversation list, no websocket, no presence ping — a parent account
   * simply has no chat, rather than a chat that 403s. */
  const canUseChat = Boolean(isAuthenticated && (
    hasRole?.('super-admin')
    || (hasPermission?.('chat.access') && hasPermission?.('chat.notifications'))
  ));
  const canCreateGroups = Boolean(canUseChat && (hasRole?.('super-admin') || hasPermission?.('chat.groups.create')));

  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [onlineIds, setOnlineIds] = useState(() => new Set());
  const [activeId, setActiveId] = useState(null);
  const [activeConversationSnapshot, setActiveConversationSnapshot] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [typingPeers, setTypingPeers] = useState({}); // { conversationId: { userId: name } }
  const [soundEnabled, setSoundEnabled] = useState(true);

  const activeChannelRef = useRef(null);   // Echo channel for the open conversation
  const activeIdRef = useRef(null);        // latest activeId (for event handlers)
  const openRef = useRef(false);
  const typingTimersRef = useRef({});

  useEffect(() => { activeIdRef.current = activeId; }, [activeId]);
  useEffect(() => { openRef.current = open; }, [open]);

  // ── Bootstrapping: settings + conversation list ────────────────────────────
  /* The filters the list is currently showing — archived, and which category
   * chip is pressed. Remembered so a refresh triggered from somewhere else
   * (a message arriving in a thread we have not loaded) reloads the SAME view
   * rather than silently resetting it to everything while the chips still
   * show a selection. */
  const listParams = useRef({});
  const refreshConversations = useCallback(async (params) => {
    if (params) listParams.current = params;
    try {
      const res = await chatApi.listConversations(listParams.current);
      setConversations(res.data?.data || []);
      if (typeof res.data?.unread_total === 'number') setUnreadTotal(res.data.unread_total);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (!canUseChat) return;
    refreshConversations();
    chatApi.getSettings()
      .then((r) => setSoundEnabled(r.data?.data?.sound_enabled ?? true))
      .catch(() => {});
  }, [canUseChat, refreshConversations]);


  // ── Presence: keep last_seen fresh + join the presence roster ──────────────
  /* The websocket client is fetched on demand — it is the largest dependency
   * in the app and nothing before login needs it — so the connection arrives a
   * moment after sign-in rather than on first read. Holding it in state is what
   * lets the subscriptions below start the moment it does. */
  const [echo, setEcho] = useState(null);

  useEffect(() => {
    if (!canUseChat) { setEcho(null); return; }

    let cancelled = false;
    ensureEcho().then((instance) => {
      if (!cancelled) setEcho(instance);
    });

    return () => { cancelled = true; };
  }, [canUseChat]);

  useEffect(() => {
    if (!canUseChat || !myId) return;

    chatApi.presenceOnline().catch(() => {});

    if (echo) {
      echo.join('chat')
        .here((members) => setOnlineIds(new Set(members.map((m) => m.id))))
        .joining((m) => setOnlineIds((prev) => new Set(prev).add(m.id)))
        .leaving((m) => setOnlineIds((prev) => {
          const next = new Set(prev); next.delete(m.id); return next;
        }))
        .error(() => {});
    }

    const onVisible = () => {
      if (document.hidden) {
        chatApi.presenceOffline().catch(() => {});
      } else {
        chatApi.presenceOnline().catch(() => {});
      }
    };
    // Fire even as the page tears down (keepalive so the request survives unload).
    const onLeave = () => {
      try {
        fetch(`${ORIGIN}/api/chat/presence/offline`, {
          method: 'POST',
          keepalive: true,
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token')}`,
            Accept: 'application/json',
          },
        });
      } catch { /* ignore */ }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pagehide', onLeave);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pagehide', onLeave);
      try { echo?.leave('chat'); } catch { /* ignore */ }
    };
  }, [canUseChat, myId, echo]);

  // ── Personal channel: new-message notifications across all conversations ────
  useEffect(() => {
    if (!canUseChat || !isAuthenticated || !myId) return;
    if (!echo) return;

    const channel = echo.private(`chat.user.${myId}`);
    channel.listen('.message.new', (payload) => {
      const { message, conversation_id, unread_total } = payload;
      setUnreadTotal(unread_total ?? 0);

      const isActiveOpen = openRef.current && activeIdRef.current === conversation_id;

      // Acknowledge delivery immediately (drives the sender's double tick).
      chatApi.markDelivered(conversation_id).catch(() => {});

      // Bump the conversation in the sidebar list (and its unread count). If
      // the conversation isn't loaded yet (someone messaged us for the first
      // time), pull a fresh list so it appears instantly.
      setConversations((prev) => {
        if (!prev.some((c) => c.id === conversation_id)) {
          refreshConversations();
          return prev;
        }
        return bumpConversation(prev, conversation_id, message, isActiveOpen ? 0 : payload.conversation_unread);
      });

      if (isActiveOpen) {
        // The open thread renders it via the conversation channel; just keep it read.
        chatApi.markRead(conversation_id).catch(() => {});
      } else {
        const muted = conversations.find((c) => c.id === conversation_id)?.is_muted;
        if (!muted) {
          if (soundEnabled) playChime();
          maybeNotify(message);
        }
      }
    });

    // An audio/video call ringing for us — handed to <CallManager>, which
    // rings on whatever page this tab is showing.
    channel.listen('.call.incoming', (payload) => {
      window.dispatchEvent(new CustomEvent('wen:call-incoming', { detail: payload }));
    });

    // Offer, answer, ICE, join, and hang-up travel on the same user socket.
    channel.listen('.call.signal', (payload) => {
      window.dispatchEvent(new CustomEvent('wen:call-signal', { detail: payload }));
    });

    return () => {
      try { echo.leave(`chat.user.${myId}`); } catch { /* ignore */ }
    };
    // `conversations`/`soundEnabled` are read via closures that are cheap to
    // rebind; re-subscribing on myId change only is intentional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUseChat, isAuthenticated, myId, soundEnabled, echo]);

  // ── Active conversation channel: live thread + receipts + typing ───────────
  useEffect(() => {
    if (!echo || !activeId) return;

    const channel = echo.private(`chat.conversation.${activeId}`);
    activeChannelRef.current = channel;

    channel.listen('.message.sent', ({ message }) => {
      if (message.conversation_id !== activeIdRef.current) return;
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      // We're looking at it — mark read right away.
      chatApi.markRead(message.conversation_id).catch(() => {});
    });

    channel.listen('.message.updated', ({ message }) => {
      setMessages((prev) => prev.map((m) => (m.id === message.id ? message : m)));
    });

    channel.listen('.messages.read', ({ reader_id, read_at }) => {
      if (reader_id === myId) return;
      setMessages((prev) => prev.map((m) => (
        m.sender_id === myId && !m.seen_at ? { ...m, seen_at: read_at, delivered_at: m.delivered_at || read_at } : m
      )));
    });

    channel.listen('.messages.delivered', ({ recipient_id, delivered_at }) => {
      if (recipient_id === myId) return;
      setMessages((prev) => prev.map((m) => (
        m.sender_id === myId && !m.delivered_at ? { ...m, delivered_at } : m
      )));
    });

    channel.listenForWhisper('typing', ({ user_id, name, typing }) => {
      if (user_id === myId) return;
      setTypingPeers((prev) => {
        const forConv = { ...(prev[activeId] || {}) };
        if (typing) forConv[user_id] = name; else delete forConv[user_id];
        return { ...prev, [activeId]: forConv };
      });
      // Auto-clear a stuck "typing…" after 4s of silence.
      clearTimeout(typingTimersRef.current[user_id]);
      if (typing) {
        typingTimersRef.current[user_id] = setTimeout(() => {
          setTypingPeers((prev) => {
            const forConv = { ...(prev[activeId] || {}) };
            delete forConv[user_id];
            return { ...prev, [activeId]: forConv };
          });
        }, 4000);
      }
    });

    return () => {
      try { echo.leave(`chat.conversation.${activeId}`); } catch { /* ignore */ }
      activeChannelRef.current = null;
    };
  }, [activeId, myId, echo]);

  // ── Actions ────────────────────────────────────────────────────────────────
  const openConversation = useCallback(async (conversation) => {
    const id = typeof conversation === 'object' ? conversation.id : conversation;
    const selected = typeof conversation === 'object'
      ? conversation
      : conversations.find((item) => item.id === id) || null;
    setActiveConversationSnapshot(selected);
    setActiveId(id);
    setMessages([]);
    setHasMore(false);
    setLoadingMessages(true);
    try {
      const res = await chatApi.getMessages(id, { limit: 30 });
      const list = (res.data?.data || []).slice().reverse(); // oldest → newest
      setMessages(list);
      setHasMore(Boolean(res.data?.has_more));
      chatApi.markRead(id).then((res) => {
        if (typeof res?.data?.unread_total === 'number') setUnreadTotal(res.data.unread_total);
        setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unread_count: 0 } : c)));
      }).catch(() => {});
    } finally {
      setLoadingMessages(false);
    }
  }, [conversations]);

  // The paginated conversation list can temporarily omit a newly-created
  // thread while background polling is in flight. Keep the open thread usable
  // until it appears in a later list response.
  useEffect(() => {
    if (!activeId) {
      setActiveConversationSnapshot(null);
      return;
    }
    const listed = conversations.find((conversation) => conversation.id === activeId);
    if (listed) setActiveConversationSnapshot(listed);
  }, [activeId, conversations]);

  /* ?chat=<id> — where the "Reply in WEN" button in an email lands. The email
   * used to link to the home page and leave the reader to find the thread
   * themselves, which made the button close to useless; now the link carries
   * the conversation and this opens it. The parameter is then wiped from the
   * address bar, or every later refresh would reopen the drawer. */
  const deepLinked = useRef(false);
  useEffect(() => {
    if (!canUseChat || deepLinked.current) return;
    const id = Number(new URLSearchParams(window.location.search).get('chat'));
    if (!id) return;
    deepLinked.current = true;
    setOpen(true);
    openConversation(id);
    const url = new URL(window.location.href);
    url.searchParams.delete('chat');
    url.searchParams.delete('from');
    window.history.replaceState({}, '', url.pathname + url.search + url.hash);
  }, [canUseChat, openConversation]);

  const loadOlder = useCallback(async () => {
    if (!activeId || !messages.length || !hasMore) return;
    const oldest = messages[0];
    const res = await chatApi.getMessages(activeId, { before_id: oldest.id, limit: 30 });
    const older = (res.data?.data || []).slice().reverse();
    setMessages((prev) => [...older, ...prev]);
    setHasMore(Boolean(res.data?.has_more));
  }, [activeId, messages, hasMore]);

  const startChatWith = useCallback(async (userObj, subject) => {
    const res = await chatApi.startConversation(userObj.id, subject);
    const conv = res.data?.data;
    if (!conv) return;
    setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
    await openConversation(conv);
    return conv;
  }, [openConversation]);

  const createGroup = useCallback(async ({ name, subject, description, memberIds }) => {
    const res = await chatApi.createGroup({ name, subject, description, memberIds });
    const conv = res.data?.data;
    if (!conv) return;
    setConversations((prev) => [conv, ...prev]);
    await openConversation(conv);
    return conv;
  }, [openConversation]);

  /* Replace one conversation in the list with the server's fresh copy — every
   * group/subject change comes back as a full ConversationResource. */
  const replaceConversation = useCallback((conv) => {
    if (!conv) return;
    setConversations((prev) => prev.map((c) => (c.id === conv.id ? { ...c, ...conv } : c)));
  }, []);

  const updateConversation = useCallback(async (id, data) => {
    const res = await chatApi.updateConversation(id, data);
    replaceConversation(res.data?.data);
    return res.data?.data;
  }, [replaceConversation]);

  const addMembers = useCallback(async (id, userIds) => {
    const res = await chatApi.addMembers(id, userIds);
    replaceConversation(res.data?.data);
    return res.data?.data;
  }, [replaceConversation]);

  const removeMember = useCallback(async (id, userId) => {
    const res = await chatApi.removeMember(id, userId);
    replaceConversation(res.data?.data);
    return res.data?.data;
  }, [replaceConversation]);

  const setMemberRole = useCallback(async (id, userId, role) => {
    const res = await chatApi.setMemberRole(id, userId, role);
    replaceConversation(res.data?.data);
    return res.data?.data;
  }, [replaceConversation]);

  const leaveGroup = useCallback(async (id) => {
    await chatApi.leaveGroup(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    setActiveId((cur) => (cur === id ? null : cur));
  }, []);

  const sendMessage = useCallback(async ({ body, attachments = [], replyTo, notifyByEmail = false, tag = null, immediateAttention = false }) => {
    if (!activeId) return;
    const tempId = `tmp-${Date.now()}`;
    /* The bubble shows the image straight away, from a local object URL, with
     * an upload bar over it — otherwise a 4 MB photo is a blank bubble for a
     * few seconds and the sender taps Send again. The URLs are released once
     * the server copy replaces the optimistic one. */
    const localAttachments = attachments.map((f, i) => ({
      id: `${tempId}-${i}`,
      kind: f.type?.startsWith('image/') ? 'image' : 'file',
      mime_type: f.type,
      original_name: f.name,
      size: f.size,
      _local_url: URL.createObjectURL(f),
    }));
    const optimistic = {
      id: tempId, conversation_id: activeId, sender_id: myId, body, tag, immediate_attention: immediateAttention,
      type: attachments.length ? (attachments[0].type?.startsWith('image/') ? 'image' : 'file') : 'text',
      created_at: new Date().toISOString(), _pending: true, _progress: attachments.length ? 0 : null,
      reply_to_id: replyTo?.id || null,
      reply_to: replyTo ? { id: replyTo.id, sender_id: replyTo.sender_id, body: replyTo.body, type: replyTo.type } : null,
      attachments: localAttachments,
    };
    setMessages((prev) => [...prev, optimistic]);
    const releaseLocal = () => localAttachments.forEach((a) => URL.revokeObjectURL(a._local_url));

    try {
      let payload;
      if (attachments.length) {
        const direct = [];
        const staged = [];
        const totalBytes = attachments.reduce((sum, file) => sum + (file.size || 0), 0) || 1;
        let doneBytes = 0;
        for (const file of attachments) {
          if ((file.size || 0) > CHUNK_BYTES) {
            const id = await stageLargeFile(file, (loaded) => {
              const pct = Math.round(((doneBytes + loaded) / totalBytes) * 100);
              setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, _progress: pct } : m)));
            });
            staged.push(id);
            doneBytes += file.size || 0;
          } else {
            direct.push(file);
          }
        }
        payload = new FormData();
        if (body) payload.append('body', body);
        if (replyTo?.id) payload.append('reply_to_id', replyTo.id);
        if (notifyByEmail) payload.append('notify_by_email', '1');
        if (tag) payload.append('tag', tag);
        if (immediateAttention) payload.append('immediate_attention', '1');
        direct.forEach((f) => payload.append('attachments[]', f));
        staged.forEach((id) => payload.append('staged_uploads[]', id));
      } else {
        payload = { body };
        if (replyTo?.id) payload.reply_to_id = replyTo.id;
        if (notifyByEmail) payload.notify_by_email = true;
        if (tag) payload.tag = tag;
        if (immediateAttention) payload.immediate_attention = true;
      }
      const onProgress = attachments.length
        ? (ev) => {
            const pct = ev.total ? Math.round((ev.loaded / ev.total) * 100) : null;
            setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, _progress: pct } : m)));
          }
        : undefined;
      const res = await chatApi.sendMessage(activeId, payload, onProgress);
      const saved = res.data?.data;
      setMessages((prev) => prev.map((m) => (m.id === tempId ? saved : m)));
      setConversations((prev) => bumpConversation(prev, activeId, saved, 0));
      setActiveConversationSnapshot((prev) => (
        prev?.id === activeId
          ? { ...prev, last_message: saved, last_message_at: saved.created_at, unread_count: 0 }
          : prev
      ));
      releaseLocal();
      // "Notify via email" used to fail silently when a member had no real
      // address. The server now says who it went to and who it could not reach.
      const report = res.data?.email;
      if (report) {
        const sent = report.sent || [];
        const missing = report.no_address || [];
        Swal.fire({
          toast: true, position: 'top-end', timer: missing.length ? 6000 : 2500, showConfirmButton: false,
          icon: missing.length ? 'warning' : 'success',
          title: missing.length
            ? (sent.length ? 'Emailed — but some people have no real email address' : 'Not emailed — no real email address')
            : 'Email sent',
          text: [...sent.map((n) => `✓ ${n}`), ...missing.map((n) => `✗ ${n}`)].join('   '),
        });
      }
    } catch (e) {
      // Keep the local preview on a failed send so the sender can see what
      // did not go through. The grey bubble is this failure, not a weak line.
      const data = e.response?.data;
      const first = data?.errors && Object.values(data.errors)[0];
      const reason = (Array.isArray(first) && first[0])
        || (typeof data?.message === 'string' && data.message)
        || (e.response?.status === 404 ? 'The server refused this file. Deploy the chat upload update.' : 'Could not send this file.');
      setMessages((prev) => prev.map((m) => (m.id === tempId ? { ...m, _failed: true, _pending: false, _progress: null, _error: reason } : m)));
      throw e;
    }
  }, [activeId, myId]);

  const sendTyping = useCallback((typing) => {
    const ch = activeChannelRef.current;
    if (!ch) return;
    try { ch.whisper('typing', { user_id: myId, name: user?.name, typing }); } catch { /* ignore */ }
  }, [myId, user?.name]);

  const editMessage = useCallback(async (messageId, body) => {
    const res = await chatApi.editMessage(messageId, body);
    const saved = res.data?.data;
    setMessages((prev) => prev.map((m) => (m.id === messageId ? saved : m)));
  }, []);

  const reactToMessage = useCallback(async (messageId, emoji) => {
    const res = await chatApi.reactToMessage(messageId, emoji);
    const saved = res.data?.data;
    setMessages((prev) => prev.map((m) => (m.id === messageId ? saved : m)));
  }, []);

  const deleteMessage = useCallback(async (messageId) => {
    await chatApi.deleteMessage(messageId);
    setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, is_deleted: true, body: null } : m)));
  }, []);

  const setPinned = useCallback(async (id, pinned) => {
    await chatApi.pin(id, pinned);
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, is_pinned: pinned } : c)));
  }, []);

  const setArchived = useCallback(async (id, archived) => {
    await chatApi.archive(id, archived);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) setActiveId(null);
  }, [activeId]);

  const setMuted = useCallback(async (id, muted) => {
    await chatApi.mute(id, muted);
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, is_muted: muted } : c)));
  }, []);

  /**
   * Polling fallback — the guarantee behind the WebSocket.
   *
   * Reverb is the fast path, but it is not always there: the deployed build
   * may carry a Reverb host the visitor's browser cannot reach, the daemon
   * may be down, or a proxy may block the upgrade. In every one of those
   * cases the socket fails quietly and messages appear only on refresh —
   * which is exactly the bug this exists to remove.
   *
   * So: while the socket is NOT live, poll. Conversations every 5s keeps the
   * sidebar and unread badge moving; the open thread every 3s so a reply
   * lands quickly. Both stop the moment the socket connects, and while the
   * tab is hidden, so a backgrounded tab costs nothing.
   */
  useEffect(() => {
    if (!canUseChat || !isAuthenticated || !myId) return;

    let stopped = false;
    /* One poll at a time, and slower when the server is slow.
     *
     * A fixed 5-second interval with no guard meant that on a server taking
     * longer than that to answer (the single-threaded dev server, or a busy
     * host) every tick started a NEW request while the previous ones were
     * still queued. They piled up until each hit the 15-second timeout, the
     * whole app's requests sat behind them, clicks stopped responding, and
     * after a long enough session the machine ran out of sockets. Now a tick
     * is skipped while one is in flight, and after a slow or failed round
     * the wait doubles (up to 30 s) — dropping back to 5 s as soon as a round
     * completes quickly again. */
    let inFlight = false;
    let delay = 5000;
    const BASE = 5000;
    const MAX = 30000;
    let timer = null;

    const tick = async () => {
      // Re-checked every tick: if Reverb comes up mid-session the polling
      // goes quiet on its own, and if it drops we resume without a reload.
      if (stopped) return;
      // Nothing to do this round — but keep the clock running, so polling
      // resumes by itself when the socket drops or the tab comes back.
      if (isRealtimeLive() || document.hidden || inFlight) { schedule(); return; }
      inFlight = true;
      const started = Date.now();
      let ok = true;

      try {
        // The same request also brings any waiting call signals (a ring, an
        // answer) — so an idle browser hears a call without asking separately.
        const res = await chatApi.listConversations(pollParams());
        if (stopped) return;
        receiveSignals(res.data?.calls);
        setConversations(res.data?.data || []);
        if (typeof res.data?.unread_total === 'number') setUnreadTotal(res.data.unread_total);
      } catch { ok = false; /* offline or 401 — the next tick retries */ }

      const id = activeIdRef.current;
      if (!id || !openRef.current) { settle(started, ok); return; }

      try {
        const res = await chatApi.getMessages(id, { limit: 30 });
        if (stopped || activeIdRef.current !== id) { settle(started, ok); return; }
        const fresh = (res.data?.data || []).slice().reverse();
        let appended = false;

        setMessages((prev) => {
          // Merge rather than replace: replacing would drop an optimistic
          // bubble the user just sent and make the thread flicker on every
          // tick. Only genuinely new ids are appended.
          const seen = new Set(prev.map((m) => m.id));
          const added = fresh.filter((m) => !seen.has(m.id));
          if (added.length === 0) {
            // No new messages, but receipts may have moved (delivered/seen).
            const byId = new Map(fresh.map((m) => [m.id, m]));
            let changed = false;
            const merged = prev.map((m) => {
              const s = byId.get(m.id);
              const reactionsChanged = s?.reactions
                && JSON.stringify(s.reactions) !== JSON.stringify(m.reactions || []);
              if (s && (s.seen_at !== m.seen_at || s.delivered_at !== m.delivered_at || reactionsChanged)) {
                changed = true;
                return {
                  ...m,
                  seen_at: s.seen_at,
                  delivered_at: s.delivered_at,
                  reactions: s.reactions || m.reactions,
                };
              }
              return m;
            });
            return changed ? merged : prev;
          }
          appended = true;
          return [...prev, ...added];
        });

        // We are looking at the thread, so anything new is read. Only when
        // something new arrived — a read receipt every 5 s for a thread that
        // has not moved was a third request per tick for nothing.
        if (appended) chatApi.markRead(id).catch(() => {});
      } catch { ok = false; }
      settle(started, ok);
    };

    // Decide how long to wait before the next round: back off after a slow
    // or failed one, return to the base rate after a quick one.
    const settle = (started, ok) => {
      inFlight = false;
      const took = Date.now() - started;
      delay = (!ok || took > BASE) ? Math.min(MAX, delay * 2) : BASE;
      schedule();
    };
    const schedule = () => {
      if (stopped) return;
      clearTimeout(timer);
      timer = setTimeout(tick, delay);
    };

    // Catch up immediately when the tab comes back rather than waiting a tick.
    const onVisible = () => { if (!document.hidden) { delay = BASE; tick(); } };
    document.addEventListener('visibilitychange', onVisible);
    tick();

    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [canUseChat, isAuthenticated, myId]);
  // Tear the socket down on logout / when auth is lost.
  useEffect(() => {
    if (!isAuthenticated) {
      disconnectEcho();
      setConversations([]); setMessages([]); setActiveId(null);
      setUnreadTotal(0); setOnlineIds(new Set()); setOpen(false);
    }
  }, [isAuthenticated]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId)
      || (activeConversationSnapshot?.id === activeId ? activeConversationSnapshot : null),
    [conversations, activeId, activeConversationSnapshot],
  );

  const value = useMemo(() => ({
    open, setOpen,
    openDrawer: () => setOpen(true),
    closeDrawer: () => setOpen(false),
    conversations, refreshConversations,
    unreadTotal,
    onlineIds,
    isOnline: (id) => onlineIds.has(id),
    activeId, activeConversation, openConversation, closeConversation: () => setActiveId(null),
    messages, hasMore, loadOlder, loadingMessages,
    typingPeers: typingPeers[activeId] || {},
    startChatWith, sendMessage, sendTyping, editMessage, reactToMessage, deleteMessage,
    setPinned, setArchived, setMuted,
    soundEnabled, setSoundEnabled,
    me: user,
    // Access + groups.
    canUseChat, canCreateGroups,
    createGroup, updateConversation, addMembers, removeMember, setMemberRole, leaveGroup,
  }), [
    open, conversations, unreadTotal, onlineIds, activeId, activeConversation, messages,
    hasMore, loadOlder, loadingMessages, typingPeers, openConversation, startChatWith,
    sendMessage, sendTyping, editMessage, reactToMessage, deleteMessage, setPinned, setArchived, setMuted,
    soundEnabled, refreshConversations, user,
    canUseChat, canCreateGroups, createGroup, updateConversation, addMembers, removeMember, setMemberRole, leaveGroup,
  ]);

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used within a <ChatProvider>');
  return ctx;
}

// ── helpers ───────────────────────────────────────────────────────────────────

// Move a conversation to the top of the list, refresh its last message and set
// its unread count. Inserts a stub if the conversation isn't loaded yet.
function bumpConversation(list, conversationId, message, unreadCount) {
  const idx = list.findIndex((c) => c.id === conversationId);
  if (idx === -1) return list; // not in list yet — refreshConversations will pull it in
  const conv = {
    ...list[idx],
    last_message: message,
    last_message_at: message.created_at,
    unread_count: unreadCount != null ? unreadCount : list[idx].unread_count,
  };
  const rest = list.filter((_, i) => i !== idx);
  // keep pinned items ahead
  const pinned = rest.filter((c) => c.is_pinned);
  const unpinned = rest.filter((c) => !c.is_pinned);
  return conv.is_pinned ? [conv, ...pinned, ...unpinned] : [...pinned, conv, ...unpinned];
}

// Fire a browser notification when the tab is hidden and permission is granted.
function maybeNotify(message) {
  try {
    if (typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    if (!document.hidden) return;
    const body = message.type === 'image' ? '📷 Photo'
      : message.type === 'file' ? '📎 Attachment'
      : (richTextToPlain(message.body) || 'New message');
    const n = new Notification(message.sender?.name || 'New message', { body, tag: `chat-${message.conversation_id}` });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* ignore */ }
}
