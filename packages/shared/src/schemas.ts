import { z } from 'zod';

// Auth schemas
export const registerSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128)
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  displayName: z.string().min(2).max(100),
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  countryCode: z.string().length(2, 'Country code must be ISO 3166-1 alpha-2'),
  preferredCurrency: z.string().length(3).default('USD'),
});

export const registerAgentSchema = registerSchema.extend({
  businessName: z.string().min(2).max(200),
  businessAddress: z.string().max(500).optional(),
  businessPhone: z.string().max(20).optional(),
  licenseNumber: z.string().max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8).max(128)
    .regex(/[A-Z]/, 'Must contain uppercase')
    .regex(/[a-z]/, 'Must contain lowercase')
    .regex(/[0-9]/, 'Must contain number'),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(1),
});

// Token operation schemas
export const buyTokensSchema = z.object({
  tokenAmount: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0 && num <= 1000000;
  }, 'Token amount must be between 0 and 1,000,000'),
  currency: z.string().length(3),
});

export const tradeTokensSchema = z.object({
  recipientUsername: z.string().min(1, 'Recipient is required'),
  amount: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0;
  }, 'Amount must be greater than 0'),
  message: z.string().max(500).optional(),
  conversationId: z.string().optional(),
});

export const cashoutSchema = z.object({
  tokenAmount: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0;
  }, 'Amount must be greater than 0'),
  localCurrency: z.string().length(3),
});

// Payment schemas
export const createPaymentSessionSchema = z.object({
  tokenAmount: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0;
  }, 'Invalid token amount'),
  currency: z.string().length(3),
});

// Beneficiary schemas
export const createBeneficiarySchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(20).optional().or(z.literal('')),
  countryCode: z.string().length(2),
  currencyCode: z.string().length(3),
  notes: z.string().max(500).optional(),
});

export const updateBeneficiarySchema = createBeneficiarySchema.partial();

// Agent trade schema
export const agentTradeSchema = z.object({
  beneficiaryId: z.string().min(1, 'Beneficiary is required'),
  recipientUsername: z.string().min(1, 'Recipient is required'),
  amount: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0;
  }, 'Amount must be greater than 0'),
  message: z.string().max(500).optional(),
});

// Admin schemas
export const mintTokensSchema = z.object({
  amount: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num > 0;
  }, 'Amount must be greater than 0'),
  reason: z.string().min(5, 'Reason must be at least 5 characters').max(500),
});

export const updateFeeConfigSchema = z.object({
  purchaseFeeRate: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num >= 0 && num < 1;
  }, 'Rate must be between 0 and 1'),
  tradeFeeRate: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num >= 0 && num < 1;
  }, 'Rate must be between 0 and 1'),
  cashoutFeeRate: z.string().refine(val => {
    const num = parseFloat(val);
    return !isNaN(num) && num >= 0 && num < 1;
  }, 'Rate must be between 0 and 1'),
  notes: z.string().max(500).optional(),
});

export const freezeUserSchema = z.object({
  freeze: z.boolean(),
  reason: z.string().min(5).max(500),
});

export const reviewCashoutSchema = z.object({
  action: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().max(500).optional(),
});

export const reviewComplianceFlagSchema = z.object({
  status: z.enum(['CLEARED', 'ESCALATED']),
  reviewNotes: z.string().max(500).optional(),
});

export const updateCountrySchema = z.object({
  purchaseEnabled: z.boolean().optional(),
  cashoutEnabled: z.boolean().optional(),
  tradingEnabled: z.boolean().optional(),
  kycRequired: z.boolean().optional(),
  riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH', 'BLOCKED']).optional(),
  notes: z.string().max(500).optional(),
});

// Admin agent management schemas
export const verifyAgentSchema = z.object({
  verified: z.boolean(),
  notes: z.string().max(500).optional(),
});

export const updateAgentLimitsSchema = z.object({
  dailyTransactionLimit: z.string().refine(val => parseFloat(val) > 0, 'Must be positive'),
  monthlyTransactionLimit: z.string().refine(val => parseFloat(val) > 0, 'Must be positive'),
  commissionRate: z.string().refine(val => {
    const n = parseFloat(val);
    return n >= 0 && n < 1;
  }, 'Must be between 0 and 1'),
});

export const updateAgentFeeSchema = z.object({
  purchaseRate: z.string().refine(val => { const n = parseFloat(val); return n >= 0 && n < 1; }),
  tradeRate: z.string().refine(val => { const n = parseFloat(val); return n >= 0 && n < 1; }),
  cashoutRate: z.string().refine(val => { const n = parseFloat(val); return n >= 0 && n < 1; }),
});

// Chat schemas
export const sendMessageSchema = z.object({
  body: z.string().min(1).max(2000),
  isTradePrompt: z.boolean().optional(),
  tradeId: z.string().optional(),
});

export const startConversationSchema = z.object({
  participantId: z.string().min(1),
});

// FX schemas
export const fxRateQuerySchema = z.object({
  currency: z.string().length(3),
});

// Pagination schema
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

// Settings schema
export const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(100).optional(),
  preferredCurrency: z.string().length(3).optional(),
  avatarUrl: z.string().url().optional().nullable(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128)
    .regex(/[A-Z]/, 'Must contain uppercase')
    .regex(/[a-z]/, 'Must contain lowercase')
    .regex(/[0-9]/, 'Must contain number'),
});
