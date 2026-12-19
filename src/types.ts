export type NavPage =
  | 'dashboard'
  | 'new-chat'
  | 'chat-history'
  | 'customers'
  | 'customer-detail'
  | 'ai-memory'
  | 'analytics'
  | 'settings';

export interface Customer {
  id: string;
  customer_code: string;
  slug: string;
  name: string;
  email: string;
  phone: string;
  status: 'Active' | 'Pending' | 'Inactive' | string;
  location: string;
  plan: string;
  device_info: string;
  joined_at: string;
  last_activity_at: string;
  satisfaction_rating: number;
  avatar_color: string;
  total_tickets?: number;
  resolved_tickets?: number;
  total_chats?: number;
  ticket_count?: number;
  chat_count?: number;
}

export interface MemoryItem {
  id: string;
  customer_id?: string | null;
  customer_name?: string | null;
  customer_code?: string | null;
  bank_id?: string;
  category: string;
  content: string;
  source?: string;
  hindsight_synced?: number;
  origin?: 'hindsight' | 'local';
  created_at: string;
}

export interface AttachmentMeta {
  name: string;
  mimeType: string;
  size: number;
  kind: string;
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  memories: MemoryItem[];
  attachments: AttachmentMeta[];
  response_time_ms?: number;
  created_at: string;
}

export interface RecentConversationPreview {
  id: string;
  title: string;
  topic: string;
  status: string;
  updated_at: string;
  last_message?: string | null;
}

export interface SameNameCandidate {
  id: string;
  name: string;
  customer_code: string;
  email: string;
  device_info: string;
  last_activity_at: string;
  recentConversations: RecentConversationPreview[];
}

export interface ReturningOffer {
  customerId: string;
  customerName: string;
  identifiedFromMessage: boolean;
  isLookupQuery?: boolean;
  hasSameNameMatches?: boolean;
  memoryCount: number;
  lastConversation: RecentConversationPreview | null;
  recentConversations?: RecentConversationPreview[];
  sameNameMatches?: SameNameCandidate[];
}

export interface Conversation {
  id: string;
  customer_id: string;
  customer_name?: string;
  customer_code?: string;
  customer_email?: string;
  customer_phone?: string;
  customer_status?: string;
  device_info?: string;
  plan?: string;
  avatar_color?: string;
  title: string;
  topic: string;
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed' | string;
  memory_used: number;
  avg_response_ms?: number;
  total_messages?: number;
  first_user_message?: string | null;
  last_assistant_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SupportTicket {
  id: string;
  ticket_number: string;
  customer_id: string;
  conversation_id?: string | null;
  title: string;
  description: string;
  topic: string;
  priority: 'Low' | 'Medium' | 'High' | string;
  status: 'Open' | 'In Progress' | 'Resolved' | 'Closed' | string;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
}

export interface CustomerActivity {
  id: string;
  customer_id: string;
  customer_name?: string;
  customer_code?: string;
  avatar_color?: string;
  type: string;
  title: string;
  detail: string;
  created_at: string;
}

export interface MemoryCategory {
  id: string;
  name: string;
  description: string;
  enabled: number;
  count: number;
  updated_at: string;
}

export interface WorkspaceSettings {
  language: string;
  timezone: string;
  autoSaveChatHistory: boolean;
  showAiSuggestions: boolean;
  enableVoiceMode: boolean;
  enableVoiceOverReplies: boolean;
  notifyNewFeatures: boolean;
  theme: 'light' | 'dark' | 'gradient';
  accentColor: 'cyan' | 'blue' | 'violet' | 'emerald';
  chatAlerts: boolean;
  ticketAlerts: boolean;
  escalationAlerts: boolean;
  soundEffects: boolean;
}

export interface HealthStatus {
  ok: boolean;
  aiOnline: boolean;
  llm: {
    configured: boolean;
    provider: string;
    model: string;
  };
  hindsight: {
    configured: boolean;
    url: string;
  };
  database: {
    connected: boolean;
    customers: number;
    memories: number;
  };
}
