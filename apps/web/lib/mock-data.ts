// Mock data for development without a database
// Activated when MOCK_MODE=true in .env.local

export const MOCK_MODE = process.env.MOCK_MODE === 'true';

export const MOCK_USERS = [
  {
    id: 'admin-001',
    email: 'admin@platform.local',
    passwordHash: '$2a$12$mock', // actual check bypassed in mock mode
    displayName: 'Platform Admin',
    username: 'admin',
    countryCode: 'US',
    currencyCode: 'USD',
    preferredCurrency: 'USD',
    role: 'SUPER_ADMIN' as const,
    status: 'ACTIVE' as const,
    avatarUrl: null,
    emailVerified: new Date(),
    lastActiveAt: new Date(),
    createdAt: new Date('2025-01-01'),
    updatedAt: new Date(),
  },
  {
    id: 'user-alice',
    email: 'alice@demo.local',
    passwordHash: '$2a$12$mock',
    displayName: 'Alice Johnson',
    username: 'alice',
    countryCode: 'US',
    currencyCode: 'USD',
    preferredCurrency: 'USD',
    role: 'USER' as const,
    status: 'ACTIVE' as const,
    avatarUrl: null,
    emailVerified: new Date(),
    lastActiveAt: new Date(),
    createdAt: new Date('2025-06-15'),
    updatedAt: new Date(),
  },
  {
    id: 'agent-bob',
    email: 'bob_agent@demo.local',
    passwordHash: '$2a$12$mock',
    displayName: 'Bob Williams',
    username: 'bob_agent',
    countryCode: 'GB',
    currencyCode: 'GBP',
    preferredCurrency: 'GBP',
    role: 'AGENT' as const,
    status: 'ACTIVE' as const,
    avatarUrl: null,
    emailVerified: new Date(),
    lastActiveAt: new Date(),
    createdAt: new Date('2025-03-20'),
    updatedAt: new Date(),
  },
  {
    id: 'user-chloe',
    email: 'chloe@demo.local',
    passwordHash: '$2a$12$mock',
    displayName: 'Chloe Adeyemi',
    username: 'chloe',
    countryCode: 'NG',
    currencyCode: 'NGN',
    preferredCurrency: 'NGN',
    role: 'USER' as const,
    status: 'ACTIVE' as const,
    avatarUrl: null,
    emailVerified: new Date(),
    lastActiveAt: new Date(),
    createdAt: new Date('2025-08-10'),
    updatedAt: new Date(),
  },
];

// Any password works in mock mode
export const MOCK_PASSWORD = 'DemoPass123!';

export function getMockUser(email: string) {
  return MOCK_USERS.find(u => u.email === email.toLowerCase().trim()) || null;
}

export const MOCK_WALLETS: Record<string, { balance: string; frozen: string }> = {
  'admin-001': { balance: '0.00000000', frozen: '0.00000000' },
  'user-alice': { balance: '398.50000000', frozen: '100.00000000' },
  'agent-bob': { balance: '1220.00000000', frozen: '0.00000000' },
  'user-chloe': { balance: '70.50000000', frozen: '0.00000000' },
};

export const MOCK_LEDGER_ENTRIES = [
  {
    id: 'le-001',
    type: 'CREDIT',
    amount: '500.00000000',
    balanceAfter: '500.00000000',
    description: 'Token purchase — 500 tokens',
    createdAt: new Date('2026-02-15T10:30:00Z').toISOString(),
    transactionDescription: 'Purchase',
  },
  {
    id: 'le-002',
    type: 'DEBIT',
    amount: '50.00000000',
    balanceAfter: '450.00000000',
    description: 'Trade to bob_agent — 50 tokens',
    createdAt: new Date('2026-02-20T14:15:00Z').toISOString(),
    transactionDescription: 'Trade',
  },
  {
    id: 'le-003',
    type: 'CREDIT',
    amount: '48.50000000',
    balanceAfter: '498.50000000',
    description: 'Trade from alice — 48.5 tokens (net)',
    createdAt: new Date('2026-02-20T14:15:00Z').toISOString(),
    transactionDescription: 'Trade Received',
  },
  {
    id: 'le-004',
    type: 'DEBIT',
    amount: '100.00000000',
    balanceAfter: '398.50000000',
    description: 'Cashout request — 100 tokens',
    createdAt: new Date('2026-03-01T09:00:00Z').toISOString(),
    transactionDescription: 'Cashout',
  },
  {
    id: 'le-005',
    type: 'CREDIT',
    amount: '250.00000000',
    balanceAfter: '250.00000000',
    description: 'Token purchase — 250 tokens',
    createdAt: new Date('2026-01-10T08:00:00Z').toISOString(),
    transactionDescription: 'Purchase',
  },
  {
    id: 'le-006',
    type: 'DEBIT',
    amount: '30.00000000',
    balanceAfter: '220.00000000',
    description: 'Trade to chloe — 30 tokens',
    createdAt: new Date('2026-02-25T16:45:00Z').toISOString(),
    transactionDescription: 'Trade',
  },
  {
    id: 'le-007',
    type: 'CREDIT',
    amount: '1000.00000000',
    balanceAfter: '1220.00000000',
    description: 'Bulk token purchase — 1000 tokens',
    createdAt: new Date('2026-03-05T11:00:00Z').toISOString(),
    transactionDescription: 'Purchase',
  },
];

export const MOCK_TRADES = [
  {
    id: 'trade-001',
    senderId: 'user-alice',
    recipientId: 'agent-bob',
    senderName: 'Alice Johnson',
    recipientName: 'Bob Williams',
    status: 'COMPLETED',
    grossAmount: '50.00000000',
    feeAmountTokens: '1.50000000',
    netAmountReceived: '48.50000000',
    message: 'For the kids in London',
    initiatedFromChat: false,
    createdAt: new Date('2026-02-20T14:15:00Z').toISOString(),
  },
  {
    id: 'trade-002',
    senderId: 'agent-bob',
    recipientId: 'user-chloe',
    senderName: 'Bob Williams',
    recipientName: 'Chloe Adeyemi',
    status: 'COMPLETED',
    grossAmount: '30.00000000',
    feeAmountTokens: '0.45000000',
    netAmountReceived: '29.55000000',
    message: 'On behalf of David O.',
    initiatedFromChat: true,
    beneficiaryId: 'ben-001',
    beneficiaryName: 'David Okonkwo',
    createdAt: new Date('2026-02-25T16:45:00Z').toISOString(),
  },
];

export const MOCK_CASHOUTS = [
  {
    id: 'cashout-001',
    userId: 'user-alice',
    status: 'PENDING',
    grossTokenAmount: '100.00000000',
    feeAmountTokens: '4.00000000',
    netTokensRedeemed: '96.00000000',
    usdEquivalent: '96.00',
    localCurrency: 'USD',
    localCurrencyEstimate: '96.00',
    createdAt: new Date('2026-03-01T09:00:00Z').toISOString(),
    reviewedAt: null,
    reviewNotes: null,
  },
];

export const MOCK_CONVERSATIONS = [
  {
    id: 'conv-001',
    participants: [
      { userId: 'user-alice', displayName: 'Alice Johnson', username: 'alice', avatarUrl: null, isOnline: true },
      { userId: 'agent-bob', displayName: 'Bob Williams', username: 'bob_agent', avatarUrl: null, isOnline: true },
    ],
    lastMessage: { id: 'msg-005', conversationId: 'conv-001', senderId: 'agent-bob', senderName: 'Bob Williams', body: 'Trade confirmed! Check your wallet.', isTradePrompt: false, createdAt: new Date('2026-03-15T11:30:00Z').toISOString() },
    unreadCount: 1,
    updatedAt: new Date('2026-03-15T11:30:00Z').toISOString(),
  },
  {
    id: 'conv-002',
    participants: [
      { userId: 'user-alice', displayName: 'Alice Johnson', username: 'alice', avatarUrl: null, isOnline: true },
      { userId: 'user-chloe', displayName: 'Chloe Adeyemi', username: 'chloe', avatarUrl: null, isOnline: false },
    ],
    lastMessage: { id: 'msg-010', conversationId: 'conv-002', senderId: 'user-chloe', senderName: 'Chloe Adeyemi', body: 'Thank you so much! Mama received it.', isTradePrompt: false, createdAt: new Date('2026-03-14T09:00:00Z').toISOString() },
    unreadCount: 0,
    updatedAt: new Date('2026-03-14T09:00:00Z').toISOString(),
  },
];

export const MOCK_MESSAGES: Record<string, Array<{ id: string; conversationId: string; senderId: string; senderName: string; body: string; isTradePrompt: boolean; tradeId?: string; createdAt: string }>> = {
  'conv-001': [
    { id: 'msg-001', conversationId: 'conv-001', senderId: 'user-alice', senderName: 'Alice Johnson', body: 'Hey Bob, can you help me send some tokens to Nigeria?', isTradePrompt: false, createdAt: new Date('2026-03-15T10:00:00Z').toISOString() },
    { id: 'msg-002', conversationId: 'conv-001', senderId: 'agent-bob', senderName: 'Bob Williams', body: 'Of course! How much are you looking to send?', isTradePrompt: false, createdAt: new Date('2026-03-15T10:05:00Z').toISOString() },
    { id: 'msg-003', conversationId: 'conv-001', senderId: 'user-alice', senderName: 'Alice Johnson', body: 'About 50 tokens to my friend Chloe', isTradePrompt: false, createdAt: new Date('2026-03-15T10:10:00Z').toISOString() },
    { id: 'msg-004', conversationId: 'conv-001', senderId: 'agent-bob', senderName: 'Bob Williams', body: 'Sending 50 tokens to chloe', isTradePrompt: true, tradeId: 'trade-001', createdAt: new Date('2026-03-15T11:25:00Z').toISOString() },
    { id: 'msg-005', conversationId: 'conv-001', senderId: 'agent-bob', senderName: 'Bob Williams', body: 'Trade confirmed! Check your wallet.', isTradePrompt: false, createdAt: new Date('2026-03-15T11:30:00Z').toISOString() },
  ],
  'conv-002': [
    { id: 'msg-006', conversationId: 'conv-002', senderId: 'user-alice', senderName: 'Alice Johnson', body: 'Hi Chloe! Sending some tokens for Mama.', isTradePrompt: false, createdAt: new Date('2026-03-14T08:00:00Z').toISOString() },
    { id: 'msg-007', conversationId: 'conv-002', senderId: 'user-alice', senderName: 'Alice Johnson', body: 'Sending 30 tokens', isTradePrompt: true, tradeId: 'trade-002', createdAt: new Date('2026-03-14T08:05:00Z').toISOString() },
    { id: 'msg-008', conversationId: 'conv-002', senderId: 'user-chloe', senderName: 'Chloe Adeyemi', body: 'Received! Thank you Alice!', isTradePrompt: false, createdAt: new Date('2026-03-14T08:30:00Z').toISOString() },
    { id: 'msg-009', conversationId: 'conv-002', senderId: 'user-alice', senderName: 'Alice Johnson', body: 'Please let me know when she gets the cash', isTradePrompt: false, createdAt: new Date('2026-03-14T08:35:00Z').toISOString() },
    { id: 'msg-010', conversationId: 'conv-002', senderId: 'user-chloe', senderName: 'Chloe Adeyemi', body: 'Thank you so much! Mama received it.', isTradePrompt: false, createdAt: new Date('2026-03-14T09:00:00Z').toISOString() },
  ],
};

export const MOCK_NOTIFICATIONS = [
  { id: 'notif-001', type: 'TRADE_RECEIVED', title: 'Tokens Received', body: 'You received 48.50 tokens from Alice Johnson', metadata: null, readAt: null, createdAt: new Date('2026-03-15T11:25:00Z').toISOString() },
  { id: 'notif-002', type: 'PURCHASE_COMPLETED', title: 'Purchase Complete', body: 'Your purchase of 500 tokens has been completed', metadata: null, readAt: new Date('2026-03-15T12:00:00Z').toISOString(), createdAt: new Date('2026-02-15T10:30:00Z').toISOString() },
];

export const MOCK_ONLINE_USERS = ['user-alice', 'agent-bob'];

export const MOCK_BENEFICIARIES = [
  { id: 'ben-001', agentId: 'agent-bob', firstName: 'David', lastName: 'Okonkwo', email: 'david@example.com', phone: '+234801234567', countryCode: 'NG', currencyCode: 'NGN', notes: 'Regular recipient in Lagos', isActive: true, createdAt: new Date('2025-06-01').toISOString(), updatedAt: new Date().toISOString() },
  { id: 'ben-002', agentId: 'agent-bob', firstName: 'Fatima', lastName: 'Hassan', email: 'fatima@example.com', phone: '+254712345678', countryCode: 'KE', currencyCode: 'KES', notes: 'Weekly transfers to Nairobi', isActive: true, createdAt: new Date('2025-07-15').toISOString(), updatedAt: new Date().toISOString() },
];

export const MOCK_AGENT_PROFILE = {
  id: 'ap-001',
  businessName: 'Bob\'s Token Exchange',
  businessAddress: '123 Oxford Street, London',
  businessPhone: '+44207123456',
  licenseNumber: 'MSB-UK-2025-0042',
  commissionRate: '0.0150',
  dailyTransactionLimit: '50000.00000000',
  monthlyTransactionLimit: '500000.00000000',
  isVerified: true,
  verifiedAt: new Date('2025-04-01').toISOString(),
  totalTransactions: 147,
  totalVolume: '73500.00000000',
};

export const MOCK_FEE_CONFIG = {
  purchase: { id: 'fee-001', feeType: 'PURCHASE', percentage: '0.0200', isActive: true },
  trade: { id: 'fee-002', feeType: 'TRADE', percentage: '0.0300', isActive: true },
  cashout: { id: 'fee-003', feeType: 'CASHOUT', percentage: '0.0400', isActive: true },
};

export const MOCK_ADMIN_STATS = {
  totalUsers: 4,
  totalAgents: 1,
  pendingVerification: 0,
  totalTokensInCirculation: '1689.00000000',
  platformReserve: '998311.00000000',
  platformFeeBalance: '9.45000000',
  pendingCashouts: 1,
  totalAgentVolume: '73500.00000000',
};

export const MOCK_COUNTRIES = [
  { code: 'US', name: 'United States', currencyCode: 'USD', currencySymbol: '$', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
  { code: 'GB', name: 'United Kingdom', currencyCode: 'GBP', currencySymbol: '£', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
  { code: 'NG', name: 'Nigeria', currencyCode: 'NGN', currencySymbol: '₦', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
  { code: 'KE', name: 'Kenya', currencyCode: 'KES', currencySymbol: 'KSh', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
  { code: 'GH', name: 'Ghana', currencyCode: 'GHS', currencySymbol: 'GH₵', purchaseEnabled: true, cashoutEnabled: false, tradeEnabled: true },
  { code: 'CA', name: 'Canada', currencyCode: 'CAD', currencySymbol: 'C$', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
  { code: 'DE', name: 'Germany', currencyCode: 'EUR', currencySymbol: '€', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
  { code: 'JP', name: 'Japan', currencyCode: 'JPY', currencySymbol: '¥', purchaseEnabled: true, cashoutEnabled: false, tradeEnabled: true },
  { code: 'IN', name: 'India', currencyCode: 'INR', currencySymbol: '₹', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
  { code: 'ZA', name: 'South Africa', currencyCode: 'ZAR', currencySymbol: 'R', purchaseEnabled: true, cashoutEnabled: true, tradeEnabled: true },
];

export const MOCK_FX_RATES: Record<string, string> = {
  USD: '1.00000000',
  GBP: '0.79000000',
  EUR: '0.92000000',
  NGN: '1550.00000000',
  KES: '127.61000000',
  GHS: '15.50000000',
  CAD: '1.36000000',
  JPY: '149.50000000',
  INR: '83.12000000',
  ZAR: '18.75000000',
  BRL: '4.97000000',
  MXN: '17.15000000',
};
