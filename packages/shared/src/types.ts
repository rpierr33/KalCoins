import { Decimal } from 'decimal.js';

// API Response envelope
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  details?: unknown[];
  meta?: {
    total?: number;
    page?: number;
    limit?: number;
  };
}

// User types
export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  username: string;
  countryCode: string;
  preferredCurrency: string;
  role: 'USER' | 'AGENT' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'FROZEN' | 'SUSPENDED' | 'CLOSED';
  avatarUrl?: string | null;
  createdAt: string;
  lastActiveAt?: string | null;
}

// Wallet types
export interface WalletBalance {
  id: string;
  cachedBalance: string; // serialized Decimal
  currency: string;
  updatedAt: string;
}

export interface WalletOverview {
  balance: WalletBalance;
  recentActivity: LedgerEntryView[];
}

// Ledger types
export interface LedgerEntryView {
  id: string;
  entryType: 'DEBIT' | 'CREDIT';
  amount: string;
  balanceAfter: string;
  description?: string | null;
  createdAt: string;
  transactionDescription?: string;
}

// Token operations
export interface TokenPurchaseView {
  id: string;
  status: string;
  localCurrencyAmount: string;
  localCurrency: string;
  fxRateToUsd: string;
  grossTokenAmount: string;
  feeAmountTokens: string;
  netTokensReceived: string;
  createdAt: string;
}

export interface TokenTradeView {
  id: string;
  senderId: string;
  recipientId: string;
  senderName: string;
  recipientName: string;
  status: string;
  grossAmount: string;
  feeAmountTokens: string;
  netAmountReceived: string;
  message?: string | null;
  initiatedFromChat: boolean;
  beneficiaryId?: string | null;
  beneficiaryName?: string | null;
  createdAt: string;
}

export interface CashoutRequestView {
  id: string;
  status: string;
  grossTokenAmount: string;
  feeAmountTokens: string;
  netTokensRedeemed: string;
  usdEquivalent: string;
  localCurrency: string;
  localCurrencyEstimate: string;
  createdAt: string;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
}

// Fee types
export interface FeeCalculation {
  gross: string;
  fee: string;
  net: string;
  rate: string;
}

export interface FeeConfigView {
  id: string;
  purchaseFeeRate: string;
  tradeFeeRate: string;
  cashoutFeeRate: string;
  effectiveFrom: string;
  isActive: boolean;
}

// FX types
export interface FxRateView {
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
  source: string;
  fetchedAt: string;
}

// Beneficiary types
export interface BeneficiaryView {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email?: string | null;
  phone?: string | null;
  countryCode: string;
  currencyCode: string;
  notes?: string | null;
  isActive: boolean;
  createdAt: string;
}

// Agent types
export interface AgentProfileView {
  id: string;
  businessName: string;
  businessAddress?: string | null;
  businessPhone?: string | null;
  licenseNumber?: string | null;
  commissionRate: string;
  dailyTransactionLimit: string;
  monthlyTransactionLimit: string;
  isVerified: boolean;
  verifiedAt?: string | null;
  totalTransactions: number;
  totalVolume: string;
}

export interface AgentDashboardView {
  profile: AgentProfileView;
  balance: WalletBalance;
  todayVolume: string;
  monthVolume: string;
  beneficiaryCount: number;
  pendingTransactions: number;
  recentTransactions: TokenTradeView[];
}

// Chat types
export interface ChatConversationView {
  id: string;
  participants: ChatParticipantView[];
  lastMessage?: ChatMessageView | null;
  unreadCount: number;
  updatedAt: string;
}

export interface ChatParticipantView {
  userId: string;
  displayName: string;
  username: string;
  avatarUrl?: string | null;
  isOnline: boolean;
}

export interface ChatMessageView {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  body: string;
  tradeId?: string | null;
  isTradePrompt: boolean;
  createdAt: string;
}

// Compliance types
export interface ComplianceCheckResult {
  allowed: boolean;
  reason?: string;
  flagId?: string;
}

export interface ComplianceFlagView {
  id: string;
  userId: string;
  userName: string;
  reason: string;
  status: string;
  description: string;
  createdAt: string;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
}

// Admin types
export interface AdminAuditLogView {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  before?: unknown;
  after?: unknown;
  createdAt: string;
}

export interface CountrySupportView {
  id: string;
  countryCode: string;
  countryName: string;
  purchaseEnabled: boolean;
  cashoutEnabled: boolean;
  tradingEnabled: boolean;
  kycRequired: boolean;
  riskLevel: string;
  notes?: string | null;
}

export interface MintRequestPayload {
  amount: string;
  reason: string;
}

// Notification types
export interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string;
  metadata?: unknown;
  readAt?: string | null;
  createdAt: string;
}

// Presence types
export interface PresenceUpdate {
  userId: string;
  isOnline: boolean;
}

// Socket event payloads
export interface SocketEvents {
  'presence:ping': void;
  'presence:update': PresenceUpdate;
  'chat:send': { conversationId: string; body: string; isTradePrompt?: boolean; tradeId?: string };
  'chat:join': { conversationId: string };
  'chat:leave': { conversationId: string };
  'chat:message': { message: ChatMessageView };
  'chat:typing': { conversationId: string; userId: string };
  'trade:initiate': { recipientId: string; amount: string; message?: string };
  'trade:received': { trade: TokenTradeView };
  'trade:completed': { tradeId: string; newBalance: string };
  'wallet:updated': { newBalance: string };
  'cashout:updated': { cashoutId: string; status: string };
  'notification:new': { notification: NotificationView };
}

// Pagination
export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}
