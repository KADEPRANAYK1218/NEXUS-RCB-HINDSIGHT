import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bot,
  Brain,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Database,
  Eraser,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Film,
  Headphones,
  History,
  Image as ImageIcon,
  Lightbulb,
  Loader2,
  Mail,
  MessageSquarePlus,
  Mic,
  MicOff,
  Monitor,
  MonitorPlay,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  UserCheck,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useVoice } from '../hooks/useVoice';
import type {
  ChatMessage,
  Conversation,
  Customer,
  MemoryItem,
  NavPage,
  ReturningOffer,
  WorkspaceSettings,
} from '../types';

interface NewChatPageProps {
  customers: Customer[];
  selectedCustomerId: string;
  onSelectCustomerId: (id: string) => void;
  activeConversationId: string | null;
  onConversationChange: (id: string | null) => void;
  settings: WorkspaceSettings;
  onNavigate: (page: NavPage) => void;
  onDataChanged: () => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
}

interface PendingFile {
  id: string;
  file: File;
  previewUrl?: string;
}

const WELCOME_BOT_IMAGE = '/src/assets/images/support_bot_welcome_1797597083404.jpg';

function renderInlineText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function renderFormattedContent(content: string) {
  const lines = content.split('\n').filter((l) => l.trim().length > 0);
  return (
    <div className="space-y-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
      {lines.map((line, idx) => {
        const stepMatch = line.trim().match(/^(\d+)[.)]\s+(.+)$/);
        if (stepMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-600 text-[11px] font-bold text-white tabular-nums">
                {stepMatch[1]}
              </span>
              <span>{renderInlineText(stepMatch[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineText(line)}</p>;
      })}
    </div>
  );
}

export function NewChatPage({
  customers,
  selectedCustomerId,
  onSelectCustomerId,
  activeConversationId,
  onConversationChange,
  settings,
  onNavigate,
  onDataChanged,
  initialPrompt,
  onConsumeInitialPrompt,
}: NewChatPageProps) {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [useMemory, setUseMemory] = useState(true);
  const [voiceModeActive, setVoiceModeActive] = useState(false);
  const [voiceOverEnabled, setVoiceOverEnabled] = useState(settings.enableVoiceOverReplies);
  const [attachTrayOpen, setAttachTrayOpen] = useState(true);
  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [rightTab, setRightTab] = useState<'info' | 'memory'>('info');
  const [memoryModalItems, setMemoryModalItems] = useState<MemoryItem[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customerMemories, setCustomerMemories] = useState<MemoryItem[]>([]);
  const [customerLastConv, setCustomerLastConv] = useState<Conversation | null>(null);
  const [welcomeChoiceDismissed, setWelcomeChoiceDismissed] = useState(false);
  const [returningOffer, setReturningOffer] = useState<ReturningOffer | null>(null);
  const [savedMemoryToast, setSavedMemoryToast] = useState(false);
  const [clearedToast, setClearedToast] = useState(false);
  const [recentChats, setRecentChats] = useState<Conversation[]>([]);
  const [ticketStatus, setTicketStatus] = useState<string>('In Progress');
  const [ticketToast, setTicketToast] = useState<string | null>(null);
  const [sessionCustomer, setSessionCustomer] = useState<Customer | null>(null);

  // Camera capture modal state
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const justCreatedConvIdRef = useRef<string | null>(null);
  const voiceModeRef = useRef(voiceModeActive);
  voiceModeRef.current = voiceModeActive;

  const isAutoMode = selectedCustomerId === '__auto__' || !selectedCustomerId;

  const activeCustomer = useMemo(() => {
    if (isAutoMode) return null;
    const fromList = customers.find((c) => c.id === selectedCustomerId);
    if (fromList) return fromList;
    if (sessionCustomer && sessionCustomer.id === selectedCustomerId) return sessionCustomer;
    return null;
  }, [customers, isAutoMode, selectedCustomerId, sessionCustomer]);

  useEffect(() => {
    setVoiceOverEnabled(settings.enableVoiceOverReplies);
  }, [settings.enableVoiceOverReplies]);

  useEffect(() => {
    return () => {
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    };
  }, []);

  // Load customer's memories and latest conversation for right panel + returning prompt
  const fetchCustomerContext = useCallback(async (custId: string) => {
    try {
      const [memRes, convRes] = await Promise.all([
        fetch(`/api/memory?customerId=${encodeURIComponent(custId)}`),
        fetch(`/api/conversations?customerId=${encodeURIComponent(custId)}`),
      ]);
      if (memRes.ok) {
        const json = (await memRes.json()) as { memories: MemoryItem[] };
        setCustomerMemories(json.memories || []);
      }
      if (convRes.ok) {
        const json = (await convRes.json()) as { conversations: Conversation[] };
        setCustomerLastConv(json.conversations?.[0] || null);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchRecentChats = useCallback(async () => {
    try {
      const res = await fetch('/api/conversations');
      if (res.ok) {
        const json = (await res.json()) as { conversations: Conversation[] };
        const nonEmpty = (json.conversations || []).filter(
          (c) => (c.total_messages ?? 1) > 0
        );
        setRecentChats(nonEmpty.slice(0, 5));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void fetchRecentChats();
  }, [fetchRecentChats]);

  useEffect(() => {
    setWelcomeChoiceDismissed(false);
    if (activeCustomer?.id) {
      void fetchCustomerContext(activeCustomer.id);
    } else {
      setCustomerMemories([]);
      setCustomerLastConv(null);
    }
  }, [activeCustomer?.id, fetchCustomerContext]);

  // Load active conversation if selected from Chat History or Customer Details
  useEffect(() => {
    if (!activeConversationId) {
      justCreatedConvIdRef.current = null;
      setConversation(null);
      setMessages([]);
      setReturningOffer(null);
      setSessionCustomer(null);
      setChatError(null);
      return;
    }
    if (justCreatedConvIdRef.current === activeConversationId) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/conversations/${encodeURIComponent(activeConversationId)}`);
        if (!res.ok) return;
        const json = (await res.json()) as {
          conversation: Conversation;
          messages: ChatMessage[];
        };
        if (cancelled) return;
        setConversation(json.conversation);
        setMessages(json.messages || []);
        setTicketStatus(json.conversation.status || 'In Progress');
        if (json.conversation.customer_id) {
          onSelectCustomerId(json.conversation.customer_id);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeConversationId, onSelectCustomerId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessageRef = useRef<(textOverride?: string) => Promise<void>>(async () => {});
  const returningActionRef = useRef<{
    offer: ReturningOffer | null;
    linkChat: (targetConvId: string) => Promise<void>;
    linkProfile: (targetCustomerId: string) => Promise<void>;
    keepFresh: () => Promise<void>;
  }>({
    offer: null,
    linkChat: async () => {},
    linkProfile: async () => {},
    keepFresh: async () => {},
  });

  const voice = useVoice({
    language: settings.language,
    onFinalTranscript: (transcript) => {
      setInputText(transcript);
      void sendMessageRef.current(transcript);
    },
    onListeningEnd: () => {
      setVoiceModeActive(false);
    },
  });

  const handleSendMessage = useCallback(
    async (textOverride?: string) => {
      const text = (textOverride !== undefined ? textOverride : inputText).trim();
      if (!text && pendingFiles.length === 0) return;
      if (sending) return;

      const activeOffer = returningActionRef.current.offer;
      if (activeOffer && pendingFiles.length === 0) {
        const wantsLink =
          /^(?:yes|yeah|yep|sure|ok|okay|please)?[\s,]*(?:link(?:\s+it|\s+that|\s+previous|\s+the\s+chat|\s+chat|\s+profile|\s+them|\s+to\s+this)?|connect(?:\s+it|\s+that|\s+chat)?|merge(?:\s+it)?|continue(?:\s+previous(?:\s+chat)?)?|yes\s+link)[.!?\s]*$/i.test(
            text
          ) && !/\b(?:no|don'?t|do not|fresh|ignore)\b/i.test(text);
        const wantsFresh =
          /^(?:no|nope|nah|don'?t|do not)?[\s,]*(?:keep(?:\s+it)?\s+fresh|kept(?:\s+it)?\s+fresh|start\s+fresh|fresh\s+chat|keep\s+new|ignore|new\s+chat|stay\s+fresh)[.!?\s]*$/i.test(
            text
          );

        if (wantsLink) {
          setInputText('');
          if (activeOffer.lastConversation) {
            await returningActionRef.current.linkChat(activeOffer.lastConversation.id);
          } else {
            await returningActionRef.current.linkProfile(activeOffer.customerId);
          }
          return;
        }
        if (wantsFresh) {
          setInputText('');
          await returningActionRef.current.keepFresh();
          const nowIso = new Date().toISOString();
          setMessages((prev) => [
            ...prev,
            {
              id: `local-u-${Date.now()}`,
              conversation_id: activeConversationId || 'fresh',
              role: 'user',
              content: text,
              memories: [],
              attachments: [],
              created_at: nowIso,
            },
            {
              id: `local-a-${Date.now() + 1}`,
              conversation_id: activeConversationId || 'fresh',
              role: 'assistant',
              content: 'Got it — I have kept this chat fresh without linking the earlier conversation. How can I help you today?',
              memories: [],
              attachments: [],
              created_at: nowIso,
            },
          ]);
          return;
        }
      }

      setChatError(null);
      setSending(true);
      setSavedMemoryToast(false);
      setInputText('');

      const filesToSend = [...pendingFiles];
      setPendingFiles([]);

      const tempUserId = `temp-u-${Date.now()}`;
      const tempBotId = `temp-a-${Date.now()}`;
      const tempUserMsg: ChatMessage = {
        id: tempUserId,
        conversation_id: activeConversationId || 'pending',
        role: 'user',
        content: text || `Uploaded ${filesToSend.map((f) => f.file.name).join(', ')}`,
        memories: [],
        attachments: filesToSend.map((f) => ({
          name: f.file.name,
          mimeType: f.file.type,
          size: f.file.size,
          kind: f.file.type.startsWith('image/') ? 'image' : 'document',
          previewUrl: f.previewUrl,
        })),
        created_at: new Date().toISOString(),
      };
      const streamingBotMsg: ChatMessage = {
        id: tempBotId,
        conversation_id: activeConversationId || 'pending',
        role: 'assistant',
        content: '',
        memories: [],
        attachments: [],
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, tempUserMsg, streamingBotMsg]);

      try {
        const buildFormData = () => {
          const fd = new FormData();
          fd.append('customerId', isAutoMode ? '__auto__' : activeCustomer?.id || '__auto__');
          if (activeConversationId) {
            fd.append('conversationId', activeConversationId);
          }
          fd.append('message', text);
          fd.append('useMemory', String(useMemory));
          for (const item of filesToSend) {
            fd.append('files', item.file);
          }
          return fd;
        };

        let resolvedConvId = activeConversationId;
        let finalReplyText = '';
        let activeCustId = activeCustomer?.id || '';
        let offerCustId = '';

        try {
          const res = await fetch('/api/chat/stream', {
            method: 'POST',
            body: buildFormData(),
          });

          if (res.ok && res.body) {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';

            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() || '';

              for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                let evt: {
                  type: 'meta' | 'delta' | 'done' | 'error';
                  conversation?: Conversation;
                  userMessage?: ChatMessage;
                  assistantMessage?: ChatMessage;
                  identifiedCustomer?: Customer | null;
                  returningOffer?: ReturningOffer | null;
                  memories?: MemoryItem[];
                  text?: string;
                  memorySaved?: boolean;
                  error?: string;
                };
                try {
                  evt = JSON.parse(trimmed);
                } catch {
                  continue;
                }

                if (evt.type === 'error') {
                  throw new Error(evt.error || 'Chat request failed.');
                }

                if (evt.type === 'meta') {
                  if (evt.conversation) {
                    setConversation(evt.conversation);
                    setTicketStatus(evt.conversation.status || 'In Progress');
                    resolvedConvId = evt.conversation.id;
                    justCreatedConvIdRef.current = evt.conversation.id;
                  }
                  if (evt.identifiedCustomer) {
                    activeCustId = evt.identifiedCustomer.id;
                    setSessionCustomer(evt.identifiedCustomer);
                    onSelectCustomerId(evt.identifiedCustomer.id);
                  }
                  if (evt.returningOffer) {
                    offerCustId = evt.returningOffer.customerId;
                    setReturningOffer(evt.returningOffer);
                  }
                  setMessages((prev) =>
                    prev.map((m) => {
                      if (m.id === tempUserId && evt.userMessage) return evt.userMessage;
                      if (m.id === tempBotId && evt.memories) return { ...m, memories: evt.memories };
                      return m;
                    })
                  );
                } else if (evt.type === 'delta' && evt.text) {
                  finalReplyText += evt.text;
                  const accumulated = finalReplyText;
                  setMessages((prev) =>
                    prev.map((m) => (m.id === tempBotId ? { ...m, content: accumulated } : m))
                  );
                } else if (evt.type === 'done' && evt.assistantMessage) {
                  finalReplyText = evt.assistantMessage.content;
                  setMessages((prev) =>
                    prev.map((m) => (m.id === tempBotId ? evt.assistantMessage! : m))
                  );
                  if (evt.returningOffer) {
                    offerCustId = evt.returningOffer.customerId;
                    setReturningOffer(evt.returningOffer);
                  }
                  if (evt.memorySaved) {
                    setSavedMemoryToast(true);
                    setTimeout(() => setSavedMemoryToast(false), 3500);
                  }
                }
              }
            }
          }
        } catch (streamErr) {
          // Only abort immediately on explicit server validation errors; otherwise fall back to /api/chat
          if (streamErr instanceof Error && !/failed to fetch|network|abort|body/i.test(streamErr.message)) {
            throw streamErr;
          }
        }

        // Graceful fallback to non-streaming /api/chat if stream failed or returned empty
        if (!finalReplyText.trim()) {
          let fallbackRes: Response;
          try {
            fallbackRes = await fetch('/api/chat', {
              method: 'POST',
              body: buildFormData(),
            });
          } catch {
            await new Promise((r) => setTimeout(r, 350));
            fallbackRes = await fetch('/api/chat', {
              method: 'POST',
              body: buildFormData(),
            });
          }
          const data = (await fallbackRes.json()) as {
            error?: string;
            conversation?: Conversation;
            userMessage?: ChatMessage;
            assistantMessage?: ChatMessage;
            identifiedCustomer?: Customer | null;
            returningOffer?: ReturningOffer | null;
            memorySaved?: boolean;
          };
          if (!fallbackRes.ok || !data.assistantMessage) {
            throw new Error(data.error || 'Unable to reach AI support.');
          }
          if (data.conversation) {
            setConversation(data.conversation);
            setTicketStatus(data.conversation.status || 'In Progress');
            resolvedConvId = data.conversation.id;
            justCreatedConvIdRef.current = data.conversation.id;
          }
          if (data.identifiedCustomer) {
            activeCustId = data.identifiedCustomer.id;
            setSessionCustomer(data.identifiedCustomer);
            onSelectCustomerId(data.identifiedCustomer.id);
          }
          if (data.returningOffer) {
            offerCustId = data.returningOffer.customerId;
            setReturningOffer(data.returningOffer);
          }
          finalReplyText = data.assistantMessage.content;
          setMessages((prev) =>
            prev.map((m) => {
              if (m.id === tempUserId && data.userMessage) return data.userMessage;
              if (m.id === tempBotId && data.assistantMessage) return data.assistantMessage;
              return m;
            })
          );
          if (data.memorySaved) {
            setSavedMemoryToast(true);
            setTimeout(() => setSavedMemoryToast(false), 3500);
          }
        }

        const targetCustId = activeCustId || offerCustId || activeCustomer?.id || '';
        if (targetCustId) {
          void fetchCustomerContext(targetCustId);
        }
        if (resolvedConvId && resolvedConvId !== activeConversationId) {
          justCreatedConvIdRef.current = resolvedConvId;
          onConversationChange(resolvedConvId);
        }
        void fetchRecentChats();
        onDataChanged();

        if ((voiceModeRef.current || voiceOverEnabled) && finalReplyText) {
          voice.speakText(finalReplyText, () => {
            if (voiceModeRef.current) {
              void voice.startListening(true);
            }
          });
        }
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== tempBotId || m.content.trim().length > 0));
        const msg =
          err instanceof Error && /failed to fetch/i.test(err.message)
            ? 'Unable to reach the server right now. Please make sure the server is running and try again.'
            : err instanceof Error
            ? err.message
            : 'Unable to send message.';
        setChatError(msg);
      } finally {
        setSending(false);
      }
    },
    [
      activeConversationId,
      activeCustomer?.id,
      fetchCustomerContext,
      fetchRecentChats,
      inputText,
      isAutoMode,
      onConversationChange,
      onDataChanged,
      onSelectCustomerId,
      pendingFiles,
      sending,
      useMemory,
      voice,
      voiceOverEnabled,
    ]
  );

  sendMessageRef.current = handleSendMessage;

  useEffect(() => {
    if (initialPrompt && (activeCustomer || isAutoMode)) {
      const prompt = initialPrompt;
      onConsumeInitialPrompt?.();
      void handleSendMessage(prompt);
    }
  }, [initialPrompt, activeCustomer, isAutoMode, onConsumeInitialPrompt, handleSendMessage]);

  const handleNewChat = () => {
    voice.stopListening();
    voice.stopSpeaking();
    setVoiceModeActive(false);
    justCreatedConvIdRef.current = null;
    setSessionCustomer(null);
    setConversation(null);
    setMessages([]);
    setInputText('');
    setPendingFiles([]);
    setReturningOffer(null);
    setWelcomeChoiceDismissed(false);
    setChatError(null);
    onConversationChange(null);
    onSelectCustomerId('__auto__');
    void fetchRecentChats();
  };

  const handleClearChat = () => {
    handleNewChat();
    setClearedToast(true);
    setTimeout(() => setClearedToast(false), 2500);
  };

  const handleContinuePreviousContext = async (targetConvId: string) => {
    if (conversation?.id && conversation.id !== targetConvId) {
      try {
        const res = await fetch(
          `/api/conversations/${encodeURIComponent(conversation.id)}/continue/${encodeURIComponent(targetConvId)}`,
          { method: 'POST' }
        );
        if (res.ok) {
          const json = (await res.json()) as {
            conversation: Conversation;
            customer?: Customer | null;
            messages: ChatMessage[];
          };
          justCreatedConvIdRef.current = json.conversation.id;
          setConversation(json.conversation);
          setMessages(json.messages || []);
          setTicketStatus(json.conversation.status || 'In Progress');
          if (json.customer) {
            setSessionCustomer(json.customer);
            onSelectCustomerId(json.customer.id);
            void fetchCustomerContext(json.customer.id);
          } else if (json.conversation.customer_id) {
            onSelectCustomerId(json.conversation.customer_id);
            void fetchCustomerContext(json.conversation.customer_id);
          }
          onConversationChange(json.conversation.id);
          setReturningOffer(null);
          void fetchRecentChats();
          onDataChanged();
          return;
        }
      } catch {
        // fallback below
      }
    }
    setReturningOffer(null);
    onConversationChange(targetConvId);
  };

  const handleUseMatchCustomer = async (targetCustomerId: string) => {
    if (!conversation?.id) {
      onSelectCustomerId(targetCustomerId);
      setReturningOffer(null);
      return;
    }
    try {
      const res = await fetch(
        `/api/conversations/${encodeURIComponent(conversation.id)}/use-match/${encodeURIComponent(targetCustomerId)}`,
        { method: 'POST' }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          conversation: Conversation;
          customer: Customer;
        };
        setConversation(json.conversation);
        setSessionCustomer(json.customer);
        onSelectCustomerId(json.customer.id);
        void fetchCustomerContext(json.customer.id);
        setReturningOffer(null);
        void fetchRecentChats();
        onDataChanged();
      }
    } catch {
      setReturningOffer(null);
    }
  };

  const handleIgnoreMatch = async () => {
    if (!conversation?.id) {
      handleNewChat();
      return;
    }
    const isGuestLookup =
      returningOffer?.isLookupQuery &&
      !returningOffer?.identifiedFromMessage &&
      (!sessionCustomer || sessionCustomer.email === 'guest@supportmemory.local');
    if (isGuestLookup) {
      setCustomerMemories([]);
      setCustomerLastConv(null);
      setReturningOffer(null);
      return;
    }
    try {
      const preferredName =
        returningOffer?.identifiedFromMessage && returningOffer.customerName
          ? returningOffer.customerName.split(' ')[0]
          : 'New Customer';
      const res = await fetch(
        `/api/conversations/${encodeURIComponent(conversation.id)}/ignore-match`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: preferredName }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          customer: Customer;
          conversation: Conversation;
        };
        setConversation(json.conversation);
        setSessionCustomer(json.customer);
        setCustomerMemories([]);
        setCustomerLastConv(null);
        onSelectCustomerId(json.customer.id);
        setReturningOffer(null);
        void fetchRecentChats();
        onDataChanged();
        return;
      }
    } catch {
      // fallback below
    }
    setReturningOffer(null);
  };

  returningActionRef.current = {
    offer: returningOffer,
    linkChat: handleContinuePreviousContext,
    linkProfile: handleUseMatchCustomer,
    keepFresh: handleIgnoreMatch,
  };

  const toggleVoiceMode = async () => {
    if (!settings.enableVoiceMode) {
      voice.setVoiceError('Voice Mode is disabled in Settings > General. Enable it to use voice.');
      return;
    }
    if (voiceModeActive || voice.isListening) {
      setVoiceModeActive(false);
      voice.stopListening();
      voice.stopSpeaking();
      return;
    }
    const ok = await voice.startListening(true);
    if (ok) {
      setVoiceModeActive(true);
    }
  };

  const triggerFilePicker = (accept: string) => {
    if (!fileInputRef.current) return;
    fileInputRef.current.accept = accept;
    fileInputRef.current.click();
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList) return;
    const next: PendingFile[] = [];
    for (const file of Array.from(fileList)) {
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined;
      next.push({ id: `${Date.now()}-${Math.random()}`, file, previewUrl });
    }
    setPendingFiles((prev) => [...prev, ...next].slice(0, 5));
    e.target.value = '';
  };

  // Real Camera Capture
  const openCameraModal = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      cameraStreamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      triggerFilePicker('image/*');
    }
  };

  const closeCameraModal = () => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    setCameraOpen(false);
  };

  const captureCameraPhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const file = new File([blob], `camera-capture-${Date.now()}.png`, { type: 'image/png' });
      setPendingFiles((prev) => [
        ...prev,
        { id: `${Date.now()}`, file, previewUrl: URL.createObjectURL(blob) },
      ]);
      closeCameraModal();
    }, 'image/png');
  };

  // Real Screen Capture
  const captureScreenshot = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      triggerFilePicker('image/*');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      stream.getTracks().forEach((t) => t.stop());
      canvas.toBlob((blob) => {
        if (!blob) return;
        const file = new File([blob], `Screenshot-${Date.now()}.png`, { type: 'image/png' });
        setPendingFiles((prev) => [
          ...prev,
          { id: `${Date.now()}`, file, previewUrl: URL.createObjectURL(blob) },
        ]);
      }, 'image/png');
    } catch {
      triggerFilePicker('image/*');
    }
  };

  const handleTicketStatusUpdate = async (nextStatus: string) => {
    setTicketStatus(nextStatus);
    if (!conversation?.id) return;
    try {
      await fetch(`/api/conversations/${encodeURIComponent(conversation.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      onDataChanged();
    } catch {
      // ignore
    }
  };

  const handleCreateTicketFromChat = async () => {
    if (!activeCustomer) return;
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    const title = conversation?.title || lastUserMsg?.content.slice(0, 60) || 'Customer Support Request';
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: activeCustomer.id,
          conversationId: conversation?.id || null,
          title,
          description: lastUserMsg?.content || '',
          status: 'Open',
          priority: 'Medium',
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setTicketToast(`Created ticket ${json.ticket.ticket_number}`);
        onDataChanged();
        setTimeout(() => setTicketToast(null), 3000);
      }
    } catch {
      // ignore
    }
  };

  const showWelcome = messages.length === 0;

  const attachmentButtons = [
    { label: 'Photos', icon: ImageIcon, color: 'text-blue-600 bg-blue-50', onClick: () => triggerFilePicker('image/*') },
    { label: 'Videos', icon: Film, color: 'text-cyan-600 bg-cyan-50', onClick: () => triggerFilePicker('video/*') },
    { label: 'Camera', icon: Camera, color: 'text-emerald-600 bg-emerald-50', onClick: () => void openCameraModal() },
    { label: 'Screenshots', icon: Monitor, color: 'text-sky-600 bg-sky-50', onClick: () => void captureScreenshot() },
    { label: 'PDF', icon: FileText, color: 'text-rose-600 bg-rose-50', onClick: () => triggerFilePicker('.pdf') },
    { label: 'PPT', icon: MonitorPlay, color: 'text-orange-600 bg-orange-50', onClick: () => triggerFilePicker('.ppt,.pptx') },
    { label: 'HTML', icon: FileCode2, color: 'text-amber-600 bg-amber-50', onClick: () => triggerFilePicker('.html,.htm') },
    { label: 'CSV', icon: FileSpreadsheet, color: 'text-green-600 bg-green-50', onClick: () => triggerFilePicker('.csv') },
    { label: 'ZIP', icon: FileArchive, color: 'text-yellow-700 bg-yellow-50', onClick: () => triggerFilePicker('.zip') },
    { label: 'Documents', icon: FileText, color: 'text-indigo-600 bg-indigo-50', onClick: () => triggerFilePicker('.doc,.docx,.txt,.md,.json,.log') },
    { label: 'Voice', icon: Mic, color: 'text-teal-600 bg-teal-50', onClick: () => void toggleVoiceMode() },
  ];

  const composerSection = (
    <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900/95">
      {/* Pending File Chips */}
      {pendingFiles.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {pendingFiles.map((pf) => (
            <div
              key={pf.id}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-2 pr-3 dark:border-slate-700 dark:bg-slate-800"
            >
              {pf.previewUrl ? (
                <img
                  src={pf.previewUrl}
                  alt={pf.file.name}
                  referrerPolicy="no-referrer"
                  className="h-10 w-14 rounded-lg object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/50 dark:text-blue-300">
                  <FileText className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="max-w-[160px] truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {pf.file.name}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {Math.max(1, Math.round(pf.file.size / 1024))} KB
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingFiles((prev) => prev.filter((x) => x.id !== pf.id))}
                aria-label={`Remove ${pf.file.name}`}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Voice Live Banner */}
      {(voice.isListening || voice.isSpeaking || voice.voiceError) && (
        <div
          className={`mb-2.5 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-xs ${
            voice.voiceError
              ? 'border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300'
              : 'border border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {voice.voiceError ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <Mic className={`h-4 w-4 shrink-0 ${voice.isListening ? 'animate-pulse text-rose-500' : ''}`} />
            )}
            <span className="truncate font-medium">
              {voice.voiceError
                ? voice.voiceError
                : voice.isListening
                ? voice.interimTranscript || 'Listening... speak your support question now.'
                : 'Speaking AI reply aloud...'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              voice.setVoiceError(null);
              voice.stopListening();
              voice.stopSpeaking();
              setVoiceModeActive(false);
            }}
            className="shrink-0 font-semibold underline"
          >
            Stop
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        {/* Expandable Attach Files / Media Tray */}
        <div className="lg:col-span-5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-800/50">
          <button
            type="button"
            onClick={() => setAttachTrayOpen((v) => !v)}
            className="flex w-full items-center justify-between px-1 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <span>Attach Files / Media</span>
            {attachTrayOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {attachTrayOpen && (
            <div className="mt-2 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-6 gap-1.5">
              {attachmentButtons.map((btn) => {
                const Icon = btn.icon;
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={btn.onClick}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200/70 bg-white px-1 py-2 text-[10px] font-semibold text-slate-700 transition-all hover:border-cyan-300 hover:shadow-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <span className={`flex h-6 w-6 items-center justify-center rounded-lg ${btn.color}`}>
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate max-w-full">{btn.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Message Input + Voice & Send Controls */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-2.5">
          <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2 focus-within:border-cyan-500 focus-within:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:focus-within:bg-slate-900">
            <button
              type="button"
              onClick={() => setAttachTrayOpen((v) => !v)}
              title="Toggle file attachments"
              className="mt-1 text-slate-400 hover:text-cyan-600"
            >
              <Paperclip className="h-4 w-4" />
            </button>
            <textarea
              rows={2}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSendMessage();
                }
              }}
              placeholder="Type a message or ask anything..."
              className="w-full resize-none bg-transparent text-sm text-slate-800 placeholder-slate-400 focus:outline-none dark:text-slate-100"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleVoiceMode()}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  voiceModeActive || voice.isListening
                    ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {voice.isListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-blue-600" />}
                <span>{voice.isListening ? 'Stop Voice' : 'Voice Mode'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !voiceOverEnabled;
                  setVoiceOverEnabled(next);
                  if (!next) voice.stopSpeaking();
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  voiceOverEnabled
                    ? 'border-cyan-300 bg-cyan-50 text-cyan-800 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {voiceOverEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-cyan-600" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span>Voice Over Reply</span>
              </button>
            </div>

            <button
              type="button"
              disabled={sending || (!inputText.trim() && pendingFiles.length === 0)}
              onClick={() => void handleSendMessage()}
              className="inline-flex items-center gap-2 rounded-xl accent-gradient px-5 py-2 text-xs font-semibold text-white shadow-md transition-opacity hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>Send</span>
            </button>
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleFilesSelected}
      />
    </div>
  );

  return (
    <div className="flex h-full flex-col gap-4">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleNewChat}
            className="inline-flex items-center gap-2 rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white shadow-sm whitespace-nowrap"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>New Chat</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleVoiceMode()}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              voiceModeActive || voice.isListening
                ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300'
                : 'border-slate-200 bg-white/95 text-slate-700 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Mic className="h-3.5 w-3.5 text-cyan-600" />
            <span>{voice.isListening ? 'Listening...' : 'Voice Mode'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearChat}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-rose-950/50 dark:hover:text-rose-300 whitespace-nowrap"
          >
            <Eraser className="h-3.5 w-3.5" />
            <span>Clear Chat</span>
          </button>

          {activeCustomer && activeCustomer.email !== 'guest@supportmemory.local' && (
            <div className="inline-flex items-center gap-2 rounded-xl border border-cyan-200/80 bg-cyan-50/90 px-3 py-1.5 text-xs font-semibold text-cyan-900 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200">
              <UserCheck className="h-3.5 w-3.5 text-cyan-600" />
              <span>{activeCustomer.name}</span>
              <span className="text-[11px] font-medium text-cyan-700/80 dark:text-cyan-300/80 tabular-nums">
                {activeCustomer.customer_code}
              </span>
            </div>
          )}
        </div>

        {/* Memory ON/OFF Switch */}
        <div className="flex items-center gap-2">
          {clearedToast && (
            <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <CheckCircle2 className="h-3.5 w-3.5 text-cyan-600" />
              Chat cleared
            </span>
          )}
          {savedMemoryToast && (
            <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Saved to Memory
            </span>
          )}
          <button
            type="button"
            onClick={() => setUseMemory((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              useMemory
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <Brain className="h-3.5 w-3.5" />
            <span>Hindsight Memory: {useMemory ? 'ON' : 'OFF'}</span>
          </button>
        </div>
      </div>

      {/* Main Chat Layout */}
      {showWelcome ? (
        <div className="flex flex-1 flex-col justify-between gap-6 rounded-3xl border border-white/80 bg-white/90 p-5 sm:p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mx-auto flex w-full max-w-4xl flex-col items-center justify-center py-2">
            {/* Returning Customer Continue-vs-New Prompt Card */}
            {activeCustomer && customerLastConv && !welcomeChoiceDismissed && (
              <div className="mb-5 flex w-full flex-col gap-3 rounded-2xl border border-cyan-200/80 bg-gradient-to-r from-cyan-50/90 via-sky-50/80 to-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-cyan-900 dark:from-cyan-950/50 dark:via-slate-900 dark:to-slate-900">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white">
                    <UserCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <span>Welcome back, {activeCustomer.name}!</span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-cyan-700 border border-cyan-200 dark:bg-slate-800 dark:border-cyan-800 dark:text-cyan-300">
                        {customerMemories.length} memories found
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      Last conversation: <strong>{customerLastConv.title}</strong> ({customerLastConv.status}). Continue with that context or start fresh?
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleContinuePreviousContext(customerLastConv.id)}
                    className="rounded-xl accent-gradient px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
                  >
                    Continue Old Context
                  </button>
                  <button
                    type="button"
                    onClick={() => setWelcomeChoiceDismissed(true)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
                  >
                    Start New Topic
                  </button>
                </div>
              </div>
            )}

            {/* Hero Robot + Greeting matching NEW_CHAT_4f1b1a02.png */}
            <div className="flex flex-col items-center gap-6 md:flex-row md:gap-10">
              <div className="relative h-44 w-56 shrink-0 overflow-hidden rounded-3xl bg-gradient-to-br from-sky-100 to-indigo-100 shadow-sm dark:from-slate-800 dark:to-slate-900">
                <img
                  src={WELCOME_BOT_IMAGE}
                  alt="SupportMemory AI Support Assistant"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="text-center md:text-left">
                <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  Hello! <span aria-hidden="true">👋</span>
                </h1>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  How can I help you today?
                </h2>
                <p className="mt-2.5 text-sm text-slate-500 dark:text-slate-400">
                  {activeCustomer && activeCustomer.slug !== 'new-customer-guest' ? (
                    <>
                      Chatting with{' '}
                      <span className="font-semibold text-cyan-700 dark:text-cyan-400">
                        {activeCustomer.name}
                      </span>
                      . Ask any question below or choose a quick option:
                    </>
                  ) : (
                    'Ask anything or introduce yourself naturally — SupportMemory remembers your issues and past fixes automatically.'
                  )}
                </p>
              </div>
            </div>

            {/* 2x3 Quick Options Grid */}
            <div className="mt-8 grid w-full grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    activeCustomer
                      ? `Hi, I am ${activeCustomer.name}. Can you help me troubleshoot an issue?`
                      : `Hi! I need help troubleshooting a technical issue.`
                  )
                }
                className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/80"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/50 dark:text-blue-300">
                  <Headphones className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Get Support
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Solve your issue</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    `What is the current status of my support tickets and recent requests?`
                  )
                }
                className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/80"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-900/50 dark:text-violet-300">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Check Ticket Status
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Track your request</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    `What are the most important support guidelines and troubleshooting policies I should know?`
                  )
                }
                className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/80"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-500 dark:bg-amber-900/50 dark:text-amber-300">
                  <Lightbulb className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Learn More
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Explore FAQs</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('chat-history')}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/80"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-300">
                  <History className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    View My History
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">See past chats</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleSendMessage(
                    `What do you remember about my previous issues, device setup, and fixes?`
                  )
                }
                className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-purple-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/80"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-purple-50 text-purple-600 dark:bg-purple-900/50 dark:text-purple-300">
                  <Brain className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Memory Insights
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">Know what I remember</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-100 bg-white p-4 text-left shadow-xs transition-all hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/80"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-50 text-sky-600 dark:bg-sky-900/50 dark:text-sky-300">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Analytics
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">View performance</div>
                </div>
              </button>
            </div>

            {/* Recent Chats Used Section */}
            {recentChats.length > 0 && (
              <div className="mt-6 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <History className="h-4 w-4 text-cyan-600" />
                    <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Recent Chats Used
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('chat-history')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                  >
                    <span>All Demo &amp; Past Chats</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {recentChats.slice(0, 4).map((rc) => (
                    <button
                      key={rc.id}
                      type="button"
                      onClick={() => {
                        justCreatedConvIdRef.current = null;
                        onConversationChange(rc.id);
                      }}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-left transition-all hover:border-cyan-300 hover:shadow-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                          {rc.title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          <span>{rc.customer_name || 'Customer'}</span>
                          <span>•</span>
                          <span>{new Date(rc.updated_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rc.status === 'Resolved'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                        }`}
                      >
                        {rc.status}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mx-auto w-full max-w-4xl space-y-2">
            {composerSection}
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              <Lightbulb className="mr-1 inline h-3.5 w-3.5 text-amber-500" />
              <strong>Tip:</strong> You can upload images, documents, or speak your question with Voice Mode!
            </p>
          </div>
        </div>
      ) : (
        /* Active Chat + Right Customer/Memory Panel matching DASHBOARD_835b0e41.jpeg */
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Chat Thread + Composer */}
          <div className="flex min-h-[520px] flex-col justify-between gap-3 xl:col-span-8">
            <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-white/80 bg-white/80 p-4 sm:p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/85">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const timeStr = new Date(msg.created_at).toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                });
                if (isUser) {
                  return (
                    <div key={msg.id} className="flex items-start justify-end gap-3">
                      <div className="max-w-[82%] space-y-2">
                        <div className="rounded-2xl rounded-tr-sm bg-[#dce9fb] px-4 py-3 text-sm text-slate-800 shadow-xs dark:bg-blue-900/60 dark:text-slate-100">
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                          <div className="mt-1.5 text-right text-[11px] text-slate-500 tabular-nums dark:text-slate-300">
                            {timeStr} ✓✓
                          </div>
                        </div>
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap justify-end gap-2">
                            {msg.attachments.map((att, idx) => (
                              <div
                                key={idx}
                                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 text-xs shadow-xs dark:border-slate-700 dark:bg-slate-800"
                              >
                                {att.previewUrl ? (
                                  <img
                                    src={att.previewUrl}
                                    alt={att.name}
                                    referrerPolicy="no-referrer"
                                    className="h-9 w-12 rounded object-cover"
                                  />
                                ) : (
                                  <FileText className="h-4 w-4 text-blue-600" />
                                )}
                                <div>
                                  <div className="font-semibold text-slate-800 dark:text-slate-100">
                                    {att.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400 tabular-nums">
                                    {Math.max(1, Math.round(att.size / 1024))} KB
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: activeCustomer?.avatar_color || '#6366f1' }}
                      >
                        {(activeCustomer?.name || 'C').charAt(0)}
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 text-white shadow-xs">
                      <Bot className="h-5 w-5" />
                    </div>
                    <div className="max-w-[85%] flex-1 rounded-2xl rounded-tl-sm border border-slate-100 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-800/90">
                      {msg.content ? (
                        renderFormattedContent(msg.content)
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-600" />
                          <span>Thinking &amp; recalling memories...</span>
                        </div>
                      )}

                      {/* Memory Usage Strip */}
                      {msg.memories && msg.memories.length > 0 && (
                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span>
                              This response uses your past support history ({msg.memories.length} memory item
                              {msg.memories.length === 1 ? '' : 's'}).
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setMemoryModalItems(msg.memories)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 shadow-2xs hover:bg-blue-50 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
                          >
                            <Database className="h-3.5 w-3.5" />
                            <span>View Memory</span>
                          </button>
                        </div>
                      )}

                      <div className="mt-2.5 flex items-center justify-end gap-2 text-[11px] text-slate-400 tabular-nums">
                        <span>{timeStr}</span>
                        {msg.response_time_ms ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                            {(msg.response_time_ms / 1000).toFixed(1)}s
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => voice.speakText(msg.content)}
                          title="Read reply aloud"
                          className="rounded p-1 hover:bg-slate-100 hover:text-cyan-600 dark:hover:bg-slate-700"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(msg.content);
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId(null), 1500);
                          }}
                          title="Copy reply"
                          className="rounded p-1 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Interactive Remembered Profile & Link vs Keep Fresh Prompt */}
              {returningOffer && (
                <div className="flex flex-col gap-3 rounded-2xl border border-cyan-200 bg-gradient-to-r from-cyan-50 via-sky-50/70 to-white p-4 text-xs shadow-xs dark:border-cyan-900 dark:from-cyan-950/60 dark:to-slate-900">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-600 text-white">
                        <Users className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {returningOffer.sameNameMatches && returningOffer.sameNameMatches.length > 1
                            ? `Remembered ${returningOffer.sameNameMatches.length} profiles matching "${returningOffer.customerName.split(' ')[0]}"`
                            : returningOffer.isLookupQuery
                            ? `Remembered ${returningOffer.customerName}`
                            : `Found existing profile: ${returningOffer.customerName}`}
                          {returningOffer.memoryCount > 0 ? (
                            <span className="ml-2 rounded-md border border-cyan-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-cyan-700 dark:border-cyan-800 dark:bg-slate-800 dark:text-cyan-300">
                              {returningOffer.memoryCount} memories
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {returningOffer.lastConversation
                            ? `Should I link "${returningOffer.lastConversation.title}" to this chat, or keep this chat fresh?`
                            : `Should I link ${returningOffer.customerName}'s profile to this chat, or keep this chat fresh?`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {returningOffer.lastConversation ? (
                        <button
                          type="button"
                          onClick={() => void handleContinuePreviousContext(returningOffer.lastConversation!.id)}
                          className="rounded-xl accent-gradient px-3.5 py-1.5 font-semibold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
                        >
                          Link Previous Chat
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleUseMatchCustomer(returningOffer.customerId)}
                          className="rounded-xl accent-gradient px-3.5 py-1.5 font-semibold text-white shadow-xs hover:opacity-95 whitespace-nowrap"
                        >
                          Link {returningOffer.customerName}
                        </button>
                      )}
                      {returningOffer.lastConversation && (
                        <button
                          type="button"
                          onClick={() => void handleUseMatchCustomer(returningOffer.customerId)}
                          className="rounded-xl border border-cyan-200 bg-cyan-50/70 px-3 py-1.5 font-semibold text-cyan-800 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-200 whitespace-nowrap"
                        >
                          Link Profile Only
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleIgnoreMatch()}
                        className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
                      >
                        Keep Fresh Chat
                      </button>
                    </div>
                  </div>

                  {/* Clickable Matching Profiles & Recent Chats */}
                  {returningOffer.sameNameMatches && returningOffer.sameNameMatches.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 border-t border-cyan-200/70 pt-2.5 sm:grid-cols-2 dark:border-cyan-900/70">
                      {returningOffer.sameNameMatches.map((cand) => (
                        <div
                          key={cand.id}
                          className="rounded-xl border border-slate-200/80 bg-white/90 p-2.5 dark:border-slate-700 dark:bg-slate-900/80"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              {cand.name}{' '}
                              <span className="font-normal text-slate-400 tabular-nums">
                                {cand.customer_code}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleUseMatchCustomer(cand.id)}
                              className="text-[11px] font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                            >
                              Link Profile
                            </button>
                          </div>
                          {cand.recentConversations.length > 0 ? (
                            <div className="mt-1.5 space-y-1">
                              {cand.recentConversations.slice(0, 2).map((rc) => (
                                <button
                                  key={rc.id}
                                  type="button"
                                  onClick={() => void handleContinuePreviousContext(rc.id)}
                                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-slate-50 px-2 py-1 text-left text-[11px] text-slate-700 hover:bg-cyan-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-cyan-950/60"
                                >
                                  <span className="truncate font-medium">{rc.title}</span>
                                  <span className="shrink-0 text-[10px] font-semibold text-cyan-700 dark:text-cyan-400">
                                    Link Chat →
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <div className="mt-1 text-[11px] text-slate-400">No previous chats yet</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {sending && messages[messages.length - 1]?.role !== 'assistant' && (
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cyan-600 text-white">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                  <span>Recalling Hindsight memories &amp; composing answer...</span>
                </div>
              )}

              {chatError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
                  {chatError}
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {composerSection}

            {/* Live "What I Remember" Strip matching real-time video behavior */}
            {useMemory && customerMemories.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-white/95 px-4 py-3 shadow-xs dark:border-slate-700 dark:bg-slate-900/95">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-display font-bold text-slate-800 dark:text-white">
                    <Brain className="h-3.5 w-3.5 text-cyan-600" />
                    <span>What I Remember</span>
                  </span>
                  <span className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
                    {customerMemories.length} saved
                  </span>
                </div>
                <ol className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {customerMemories.slice(0, 4).map((mem, idx) => (
                    <li key={mem.id} className="flex items-start gap-2">
                      <span className="font-semibold text-cyan-700 dark:text-cyan-400 tabular-nums">
                        {idx + 1}.
                      </span>
                      <span className="line-clamp-1">{mem.content}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>

          {/* Right Context Panel matching DASHBOARD_835b0e41.jpeg */}
          <aside className="flex flex-col gap-4 rounded-2xl border border-white/80 bg-white/95 p-4 shadow-sm xl:col-span-4 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRightTab('info')}
                className={`flex-1 pb-2.5 text-xs font-bold transition-colors ${
                  rightTab === 'info'
                    ? 'border-b-2 border-cyan-600 text-slate-900 dark:text-white'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Customer Info
              </button>
              <button
                type="button"
                onClick={() => setRightTab('memory')}
                className={`flex-1 pb-2.5 text-xs font-bold transition-colors ${
                  rightTab === 'memory'
                    ? 'border-b-2 border-cyan-600 text-slate-900 dark:text-white'
                    : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Memory ({customerMemories.length})
              </button>
            </div>

            {!activeCustomer && rightTab === 'info' ? (
              <div className="space-y-4 text-xs">
                <div className="space-y-2.5 rounded-xl bg-slate-50/90 p-4 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                  <div className="flex items-center gap-2 font-display text-sm font-bold text-slate-900 dark:text-white">
                    <Sparkles className="h-4 w-4 text-cyan-600" />
                    <span>Direct Support Chat</span>
                  </div>
                  <p>
                    Say your name or ask if anyone shares your name (for example, &quot;I am Pranay&quot; or &quot;Is there any Pranay?&quot;) to match existing history or keep a fresh new chat.
                  </p>
                </div>

                {recentChats.length > 0 && (
                  <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-slate-800 dark:text-slate-100">
                        Recent Chats
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate('chat-history')}
                        className="font-semibold text-cyan-700 hover:underline dark:text-cyan-400"
                      >
                        View All →
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {recentChats.slice(0, 4).map((rc) => (
                        <button
                          key={rc.id}
                          type="button"
                          onClick={() => {
                            justCreatedConvIdRef.current = null;
                            onConversationChange(rc.id);
                          }}
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 text-left hover:border-cyan-300 hover:bg-cyan-50/50 dark:border-slate-800 dark:bg-slate-800/50"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                              {rc.title}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {rc.customer_name || 'Customer'} • {rc.status}
                            </div>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : activeCustomer && rightTab === 'info' ? (
              <div className="space-y-4 text-xs">
                {/* Profile Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
                      style={{ backgroundColor: activeCustomer.avatar_color || '#6366f1' }}
                    >
                      {activeCustomer.name.charAt(0)}
                    </div>
                    <div>
                      <div className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {activeCustomer.name}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Customer {activeCustomer.customer_code}
                      </div>
                    </div>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    {activeCustomer.status}
                  </span>
                </div>

                <div className="space-y-1.5 text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    <span>{activeCustomer.email}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Monitor className="h-3.5 w-3.5 text-slate-400" />
                    <span>{activeCustomer.device_info}</span>
                  </div>
                </div>

                {/* Previous Issues */}
                <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-display font-bold text-slate-800 dark:text-slate-100">
                      Previous Issues
                    </span>
                    <span className="text-slate-400 tabular-nums">{customerMemories.length} items</span>
                  </div>
                  <ul className="space-y-1.5">
                    {customerMemories.slice(0, 3).map((mem, idx) => (
                      <li key={mem.id} className="flex items-start gap-2 text-slate-600 dark:text-slate-300">
                        <span
                          className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${
                            idx === 0 ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                        />
                        <span className="line-clamp-2">{mem.content}</span>
                      </li>
                    ))}
                    {customerMemories.length === 0 && (
                      <li className="text-slate-400">No recorded issues yet.</li>
                    )}
                  </ul>
                </div>

                {/* Memory Timeline */}
                <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-display font-bold text-slate-800 dark:text-slate-100">
                      Memory Timeline
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('ai-memory')}
                      className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                    >
                      View All →
                    </button>
                  </div>
                  <div className="space-y-2 border-l border-slate-200 pl-3 dark:border-slate-700">
                    {customerMemories.slice(0, 2).map((mem) => (
                      <div key={mem.id}>
                        <div className="text-[11px] font-semibold text-slate-400">
                          {new Date(mem.created_at).toLocaleDateString()} • {mem.category}
                        </div>
                        <div className="line-clamp-1 text-slate-700 dark:text-slate-200">
                          {mem.content}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Ticket Status */}
                <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="font-display font-bold text-slate-800 dark:text-slate-100">
                    Ticket Status
                  </span>
                  <select
                    aria-label="Update ticket status"
                    value={ticketStatus}
                    onChange={(e) => void handleTicketStatusUpdate(e.target.value)}
                    className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 focus:outline-none dark:bg-emerald-900/40 dark:text-emerald-300"
                  >
                    <option value="Open">Open</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>

                {/* Quick Actions */}
                <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                  <div className="mb-2 font-display font-bold text-slate-800 dark:text-slate-100">
                    Quick Actions
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('chat-history')}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>View History</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateTicketFromChat()}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 py-2 font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Create Ticket</span>
                    </button>
                  </div>
                  {ticketToast && (
                    <div className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-center font-semibold text-emerald-700">
                      {ticketToast}
                    </div>
                  )}
                </div>

                {/* AI Insight Box */}
                <div className="rounded-xl bg-blue-50/90 p-3 dark:bg-blue-950/50">
                  <div className="flex items-center gap-1.5 font-display font-bold text-slate-900 dark:text-white">
                    <Lightbulb className="h-4 w-4 text-amber-500" />
                    <span>AI Insight</span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    {customerMemories.length > 0
                      ? `Hindsight matched ${customerMemories.length} historical context item(s) for ${activeCustomer.name} on ${activeCustomer.device_info}.`
                      : `New customer session for ${activeCustomer.name}. Key details shared here will be saved to Hindsight memory.`}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {activeCustomer ? `Stored Bank: customer-${activeCustomer.slug}` : 'Hindsight Memory Bank'}
                  </span>
                  <button
                    type="button"
                    onClick={() => activeCustomer && void fetchCustomerContext(activeCustomer.id)}
                    className="text-cyan-600 hover:text-cyan-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
                {customerMemories.length === 0 ? (
                  <div className="rounded-xl bg-slate-50 p-4 text-center text-slate-500 dark:bg-slate-800">
                    No Hindsight memories stored for this customer yet.
                  </div>
                ) : (
                  customerMemories.map((mem) => (
                    <div
                      key={mem.id}
                      className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-800/60"
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold text-cyan-700 dark:text-cyan-400">
                        <span>{mem.category}</span>
                        <span className="text-slate-400">
                          {new Date(mem.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700 dark:text-slate-200">{mem.content}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </aside>
        </div>
      )}

      {/* View Memory Modal */}
      {memoryModalItems && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Brain className="h-5 w-5 text-cyan-600" />
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Retrieved Hindsight Memories
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMemoryModalItems(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 space-y-2.5 overflow-y-auto">
              {memoryModalItems.map((m, idx) => (
                <div
                  key={m.id || idx}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800"
                >
                  <div className="flex items-center justify-between font-semibold text-cyan-700 dark:text-cyan-400">
                    <span>
                      [{idx + 1}] {m.category}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {m.origin === 'hindsight' ? 'Hindsight Cloud' : 'Persistent Store'}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">{m.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Camera Capture Modal */}
      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-4 shadow-2xl dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Capture Photo</h3>
              <button type="button" onClick={closeCameraModal} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl bg-black" />
            <div className="mt-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeCameraModal}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={captureCameraPhoto}
                className="rounded-xl accent-gradient px-4 py-2 text-xs font-semibold text-white"
              >
                Capture & Attach
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
