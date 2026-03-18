import { PrismaClient, SystemAccountType, FeeType, TransactionType, TransactionStatus, LedgerEntryType, TradeStatus, CashoutStatus, ChatMessageStatus, UserRole, UserStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import Decimal from "decimal.js";

const prisma = new PrismaClient();

// ─── Helpers ─────────────────────────────────────────────────────────

function d(val: string | number): Decimal {
  return new Decimal(val);
}

function dec(val: Decimal): string {
  return val.toFixed(8);
}

// ─── Countries ───────────────────────────────────────────────────────

const COUNTRIES = [
  { code: "US", name: "United States", currencyCode: "USD", currencySymbol: "$", cashoutEnabled: true },
  { code: "GB", name: "United Kingdom", currencyCode: "GBP", currencySymbol: "£", cashoutEnabled: true },
  { code: "NG", name: "Nigeria", currencyCode: "NGN", currencySymbol: "₦", cashoutEnabled: true },
  { code: "CA", name: "Canada", currencyCode: "CAD", currencySymbol: "CA$", cashoutEnabled: true },
  { code: "AU", name: "Australia", currencyCode: "AUD", currencySymbol: "A$", cashoutEnabled: true },
  { code: "DE", name: "Germany", currencyCode: "EUR", currencySymbol: "€", cashoutEnabled: true },
  { code: "FR", name: "France", currencyCode: "EUR", currencySymbol: "€", cashoutEnabled: true },
  { code: "JP", name: "Japan", currencyCode: "JPY", currencySymbol: "¥", cashoutEnabled: true },
  { code: "KR", name: "South Korea", currencyCode: "KRW", currencySymbol: "₩", cashoutEnabled: false },
  { code: "BR", name: "Brazil", currencyCode: "BRL", currencySymbol: "R$", cashoutEnabled: true },
  { code: "IN", name: "India", currencyCode: "INR", currencySymbol: "₹", cashoutEnabled: true },
  { code: "ZA", name: "South Africa", currencyCode: "ZAR", currencySymbol: "R", cashoutEnabled: true },
  { code: "MX", name: "Mexico", currencyCode: "MXN", currencySymbol: "MX$", cashoutEnabled: true },
  { code: "KE", name: "Kenya", currencyCode: "KES", currencySymbol: "KSh", cashoutEnabled: true },
  { code: "GH", name: "Ghana", currencyCode: "GHS", currencySymbol: "GH₵", cashoutEnabled: true },
  { code: "EG", name: "Egypt", currencyCode: "EGP", currencySymbol: "E£", cashoutEnabled: false },
  { code: "PH", name: "Philippines", currencyCode: "PHP", currencySymbol: "₱", cashoutEnabled: true },
  { code: "SG", name: "Singapore", currencyCode: "SGD", currencySymbol: "S$", cashoutEnabled: true },
  { code: "AE", name: "United Arab Emirates", currencyCode: "AED", currencySymbol: "د.إ", cashoutEnabled: true },
  { code: "SE", name: "Sweden", currencyCode: "SEK", currencySymbol: "kr", cashoutEnabled: true },
  { code: "NO", name: "Norway", currencyCode: "NOK", currencySymbol: "kr", cashoutEnabled: true },
  { code: "DK", name: "Denmark", currencyCode: "DKK", currencySymbol: "kr", cashoutEnabled: true },
  { code: "CH", name: "Switzerland", currencyCode: "CHF", currencySymbol: "CHF", cashoutEnabled: true },
  { code: "NZ", name: "New Zealand", currencyCode: "NZD", currencySymbol: "NZ$", cashoutEnabled: true },
  { code: "IE", name: "Ireland", currencyCode: "EUR", currencySymbol: "€", cashoutEnabled: true },
  { code: "NL", name: "Netherlands", currencyCode: "EUR", currencySymbol: "€", cashoutEnabled: true },
  { code: "IT", name: "Italy", currencyCode: "EUR", currencySymbol: "€", cashoutEnabled: true },
  { code: "ES", name: "Spain", currencyCode: "EUR", currencySymbol: "€", cashoutEnabled: true },
  { code: "PT", name: "Portugal", currencyCode: "EUR", currencySymbol: "€", cashoutEnabled: true },
  { code: "PL", name: "Poland", currencyCode: "PLN", currencySymbol: "zł", cashoutEnabled: true },
  { code: "CZ", name: "Czech Republic", currencyCode: "CZK", currencySymbol: "Kč", cashoutEnabled: false },
  { code: "HU", name: "Hungary", currencyCode: "HUF", currencySymbol: "Ft", cashoutEnabled: false },
  { code: "RO", name: "Romania", currencyCode: "RON", currencySymbol: "lei", cashoutEnabled: false },
  { code: "TH", name: "Thailand", currencyCode: "THB", currencySymbol: "฿", cashoutEnabled: true },
  { code: "MY", name: "Malaysia", currencyCode: "MYR", currencySymbol: "RM", cashoutEnabled: true },
  { code: "ID", name: "Indonesia", currencyCode: "IDR", currencySymbol: "Rp", cashoutEnabled: false },
  { code: "VN", name: "Vietnam", currencyCode: "VND", currencySymbol: "₫", cashoutEnabled: false },
  { code: "TW", name: "Taiwan", currencyCode: "TWD", currencySymbol: "NT$", cashoutEnabled: false },
  { code: "HK", name: "Hong Kong", currencyCode: "HKD", currencySymbol: "HK$", cashoutEnabled: true },
  { code: "CO", name: "Colombia", currencyCode: "COP", currencySymbol: "COL$", cashoutEnabled: false },
  { code: "AR", name: "Argentina", currencyCode: "ARS", currencySymbol: "AR$", cashoutEnabled: false },
  { code: "CL", name: "Chile", currencyCode: "CLP", currencySymbol: "CL$", cashoutEnabled: true },
  { code: "PE", name: "Peru", currencyCode: "PEN", currencySymbol: "S/.", cashoutEnabled: false },
  { code: "TZ", name: "Tanzania", currencyCode: "TZS", currencySymbol: "TSh", cashoutEnabled: false },
  { code: "UG", name: "Uganda", currencyCode: "UGX", currencySymbol: "USh", cashoutEnabled: false },
  { code: "RW", name: "Rwanda", currencyCode: "RWF", currencySymbol: "RF", cashoutEnabled: false },
  { code: "ET", name: "Ethiopia", currencyCode: "ETB", currencySymbol: "Br", cashoutEnabled: false },
  { code: "MA", name: "Morocco", currencyCode: "MAD", currencySymbol: "MAD", cashoutEnabled: false },
  { code: "TN", name: "Tunisia", currencyCode: "TND", currencySymbol: "DT", cashoutEnabled: false },
  { code: "SA", name: "Saudi Arabia", currencyCode: "SAR", currencySymbol: "﷼", cashoutEnabled: true },
];

// ─── Main Seed ───────────────────────────────────────────────────────

async function main() {
  console.log("🌱 Starting seed...\n");

  // ── 1. System Accounts ──────────────────────────────────────────────

  console.log("Creating system accounts...");
  const systemAccountTypes: SystemAccountType[] = [
    "PLATFORM_RESERVE",
    "PLATFORM_FEE",
    "PLATFORM_CASHOUT_LIABILITY",
    "PLATFORM_ESCROW",
  ];

  const systemAccounts: Record<string, string> = {};

  for (const type of systemAccountTypes) {
    const account = await prisma.systemAccount.upsert({
      where: { type },
      update: {},
      create: { type, balance: 0 },
    });
    systemAccounts[type] = account.id;
    console.log(`  ✓ ${type} (${account.id})`);
  }

  // ── 2. Fee Configs ──────────────────────────────────────────────────

  console.log("\nCreating fee configs...");
  const feeConfigs = [
    { feeType: FeeType.PURCHASE, percentage: "0.0200", minFee: "0" },
    { feeType: FeeType.TRADE, percentage: "0.0300", minFee: "0" },
    { feeType: FeeType.CASHOUT, percentage: "0.0400", minFee: "0" },
  ];

  for (const fc of feeConfigs) {
    await prisma.feeConfig.upsert({
      where: { feeType: fc.feeType },
      update: { percentage: fc.percentage, minFee: fc.minFee },
      create: {
        feeType: fc.feeType,
        percentage: fc.percentage,
        minFee: fc.minFee,
        isActive: true,
      },
    });
    console.log(`  ✓ ${fc.feeType}: ${d(fc.percentage).mul(100).toFixed(2)}%`);
  }

  // ── 3. Agent Default Fee Config ─────────────────────────────────────

  console.log("\nCreating agent default fee config...");
  await prisma.agentFeeConfig.upsert({
    where: { id: "agent-fee-default" },
    update: {},
    create: {
      id: "agent-fee-default",
      agentId: null,
      purchaseRate: "0.0100",  // 1%
      tradeRate: "0.0150",     // 1.5%
      cashoutRate: "0.0200",   // 2%
      isDefault: true,
      isActive: true,
    },
  });
  console.log("  ✓ Agent default fees: purchase 1%, trade 1.5%, cashout 2%");

  // ── 4. Countries ────────────────────────────────────────────────────

  console.log("\nSeeding countries...");
  for (const country of COUNTRIES) {
    await prisma.country.upsert({
      where: { code: country.code },
      update: {},
      create: {
        code: country.code,
        name: country.name,
        currencyCode: country.currencyCode,
        currencySymbol: country.currencySymbol,
        cashoutEnabled: country.cashoutEnabled,
        purchaseEnabled: true,
        tradeEnabled: true,
        minPurchaseTokens: 1,
        maxPurchaseTokens: 10000,
        minCashoutTokens: 10,
        maxCashoutTokens: 5000,
      },
    });
  }
  console.log(`  ✓ ${COUNTRIES.length} countries seeded`);

  // ── 5. Admin User ───────────────────────────────────────────────────

  console.log("\nCreating admin user...");
  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@platform.local";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "AdminSeed123!";
  const adminHash = await bcrypt.hash(adminPassword, 12);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      username: "admin",
      passwordHash: adminHash,
      displayName: "Platform Admin",
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
      countryCode: "US",
      currencyCode: "USD",
      preferredCurrency: "USD",
      emailVerified: new Date(),
    },
  });

  await prisma.wallet.upsert({
    where: { userId: admin.id },
    update: {},
    create: { userId: admin.id, balance: 0, frozen: 0 },
  });
  console.log(`  ✓ Admin: ${adminEmail}`);

  // ── 6. Demo Users ──────────────────────────────────────────────────

  console.log("\nCreating demo users...");
  const demoPassword = await bcrypt.hash("DemoUser123!", 12);

  // Alice — regular user (US)
  const alice = await prisma.user.upsert({
    where: { email: "alice@demo.local" },
    update: {},
    create: {
      email: "alice@demo.local",
      username: "alice",
      passwordHash: demoPassword,
      displayName: "Alice Johnson",
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      countryCode: "US",
      currencyCode: "USD",
      preferredCurrency: "USD",
      emailVerified: new Date(),
    },
  });

  // Bob — agent user (UK)
  const bob = await prisma.user.upsert({
    where: { email: "bob@demo.local" },
    update: {},
    create: {
      email: "bob@demo.local",
      username: "bob_agent",
      passwordHash: demoPassword,
      displayName: "Bob Smith",
      role: UserRole.AGENT,
      status: UserStatus.ACTIVE,
      countryCode: "GB",
      currencyCode: "GBP",
      preferredCurrency: "GBP",
      emailVerified: new Date(),
    },
  });

  // Chloe — regular user (NG)
  const chloe = await prisma.user.upsert({
    where: { email: "chloe@demo.local" },
    update: {},
    create: {
      email: "chloe@demo.local",
      username: "chloe",
      passwordHash: demoPassword,
      displayName: "Chloe Adeyemi",
      role: UserRole.USER,
      status: UserStatus.ACTIVE,
      countryCode: "NG",
      currencyCode: "NGN",
      preferredCurrency: "NGN",
      emailVerified: new Date(),
    },
  });

  console.log(`  ✓ Alice (US/USD), Bob agent (UK/GBP), Chloe (NG/NGN)`);

  // ── 7. Agent Profile for Bob ──────────────────────────────────────

  console.log("\nCreating agent profile for Bob...");
  await prisma.agentProfile.upsert({
    where: { userId: bob.id },
    update: {},
    create: {
      userId: bob.id,
      businessName: "Bob's Exchange Services",
      businessAddress: "123 High Street, London, UK",
      businessPhone: "+44-20-7946-0958",
      licenseNumber: "FCA-2024-00123",
      commissionRate: "0.0050",  // 0.5%
      dailyTransactionLimit: "50000",
      monthlyTransactionLimit: "500000",
      isVerified: true,
      verifiedAt: new Date(),
      verifiedBy: admin.id,
    },
  });
  console.log("  ✓ Agent profile created for Bob");

  // ── 8. Beneficiaries for Bob ──────────────────────────────────────

  console.log("\nCreating beneficiaries for Bob...");
  const beneficiary1 = await prisma.beneficiary.create({
    data: {
      agentId: bob.id,
      firstName: "David",
      lastName: "Okonkwo",
      email: "david.o@example.com",
      phone: "+234-801-234-5678",
      countryCode: "NG",
      currencyCode: "NGN",
      notes: "Regular remittance recipient",
    },
  });

  const beneficiary2 = await prisma.beneficiary.create({
    data: {
      agentId: bob.id,
      firstName: "Fatima",
      lastName: "Hassan",
      email: "fatima.h@example.com",
      phone: "+254-700-123-456",
      countryCode: "KE",
      currencyCode: "KES",
      notes: "Monthly transfer recipient",
    },
  });
  console.log(`  ✓ Beneficiary: ${beneficiary1.firstName} ${beneficiary1.lastName} (NG)`);
  console.log(`  ✓ Beneficiary: ${beneficiary2.firstName} ${beneficiary2.lastName} (KE)`);

  // ── 9. Wallets ────────────────────────────────────────────────────

  console.log("\nCreating wallets...");
  const aliceWallet = await prisma.wallet.upsert({
    where: { userId: alice.id },
    update: {},
    create: { userId: alice.id, balance: 0, frozen: 0 },
  });

  const bobWallet = await prisma.wallet.upsert({
    where: { userId: bob.id },
    update: {},
    create: { userId: bob.id, balance: 0, frozen: 0 },
  });

  const chloeWallet = await prisma.wallet.upsert({
    where: { userId: chloe.id },
    update: {},
    create: { userId: chloe.id, balance: 0, frozen: 0 },
  });
  console.log("  ✓ Wallets created for all users");

  // ── 10. Initial Mint: 1,000,000 tokens to PLATFORM_RESERVE ────────

  console.log("\nMinting initial tokens...");
  const mintAmount = d("1000000");

  const mintTx = await prisma.ledgerTransaction.create({
    data: {
      type: TransactionType.MINT,
      status: TransactionStatus.COMPLETED,
      referenceType: "INITIAL_MINT",
      description: "Initial platform token mint",
      entries: {
        create: [
          {
            type: LedgerEntryType.CREDIT,
            amount: dec(mintAmount),
            balanceBefore: dec(d("0")),
            balanceAfter: dec(mintAmount),
            systemAccountId: systemAccounts["PLATFORM_RESERVE"],
            description: "Initial mint to platform reserve",
          },
        ],
      },
    },
  });

  await prisma.systemAccount.update({
    where: { type: "PLATFORM_RESERVE" },
    data: {
      balance: dec(mintAmount),
      version: { increment: 1 },
    },
  });
  console.log(`  ✓ Minted ${mintAmount.toFixed(0)} tokens (tx: ${mintTx.id})`);

  // ── 11. Token Purchases ───────────────────────────────────────────

  console.log("\nProcessing demo token purchases...");

  const purchaseFeeRate = d("0.02"); // 2%
  let reserveBalance = mintAmount;

  async function processPurchase(
    user: { id: string; email: string },
    wallet: { id: string },
    tokenAmount: Decimal,
    walletCurrentBalance: Decimal
  ): Promise<Decimal> {
    const feeAmount = tokenAmount.mul(purchaseFeeRate);
    const netTokens = tokenAmount.sub(feeAmount);

    const reserveBefore = reserveBalance;
    reserveBalance = reserveBalance.sub(tokenAmount);

    const feeAccountBalance = await prisma.systemAccount.findUnique({
      where: { type: "PLATFORM_FEE" },
    });
    const feeAccountBefore = d(feeAccountBalance?.balance?.toString() || "0");

    const tx = await prisma.ledgerTransaction.create({
      data: {
        type: TransactionType.PURCHASE,
        status: TransactionStatus.COMPLETED,
        referenceType: "TOKEN_PURCHASE",
        description: `Token purchase for ${user.email}`,
        metadata: {
          userId: user.id,
          grossTokens: tokenAmount.toFixed(8),
          feeTokens: feeAmount.toFixed(8),
          netTokens: netTokens.toFixed(8),
          feeRate: purchaseFeeRate.toFixed(4),
        },
        entries: {
          create: [
            {
              type: LedgerEntryType.DEBIT,
              amount: dec(tokenAmount),
              balanceBefore: dec(reserveBefore),
              balanceAfter: dec(reserveBalance),
              systemAccountId: systemAccounts["PLATFORM_RESERVE"],
              description: `Debit reserve for purchase by ${user.email}`,
            },
            {
              type: LedgerEntryType.CREDIT,
              amount: dec(netTokens),
              balanceBefore: dec(walletCurrentBalance),
              balanceAfter: dec(walletCurrentBalance.add(netTokens)),
              walletId: wallet.id,
              userId: user.id,
              description: `Purchase credit (net of ${purchaseFeeRate.mul(100)}% fee)`,
            },
            {
              type: LedgerEntryType.CREDIT,
              amount: dec(feeAmount),
              balanceBefore: dec(feeAccountBefore),
              balanceAfter: dec(feeAccountBefore.add(feeAmount)),
              systemAccountId: systemAccounts["PLATFORM_FEE"],
              description: `Purchase fee from ${user.email}`,
            },
          ],
        },
      },
    });

    // Update wallet balance
    const newBalance = walletCurrentBalance.add(netTokens);
    await prisma.wallet.update({
      where: { id: wallet.id },
      data: { balance: dec(newBalance), version: { increment: 1 } },
    });

    // Update system accounts
    await prisma.systemAccount.update({
      where: { type: "PLATFORM_RESERVE" },
      data: { balance: dec(reserveBalance), version: { increment: 1 } },
    });

    await prisma.systemAccount.update({
      where: { type: "PLATFORM_FEE" },
      data: {
        balance: { increment: parseFloat(dec(feeAmount)) },
        version: { increment: 1 },
      },
    });

    console.log(
      `  ✓ ${user.email}: purchased ${tokenAmount.toFixed(0)} tokens, received ${netTokens.toFixed(8)} (fee: ${feeAmount.toFixed(8)}) [tx: ${tx.id}]`
    );

    return newBalance;
  }

  let aliceBalance = await processPurchase(alice, aliceWallet, d("500"), d("0"));
  let bobBalance = await processPurchase(bob, bobWallet, d("250"), d("0"));
  let chloeBalance = await processPurchase(chloe, chloeWallet, d("100"), d("0"));

  // ── 12. Demo Trades ───────────────────────────────────────────────

  console.log("\nProcessing demo trades...");

  const tradeFeeRate = d("0.03"); // 3%

  async function processTrade(
    sender: { id: string; email: string },
    senderWallet: { id: string },
    senderBalance: Decimal,
    receiver: { id: string; email: string },
    receiverWallet: { id: string },
    receiverBalance: Decimal,
    tokenAmount: Decimal,
    beneficiaryId?: string
  ): Promise<{ newSenderBalance: Decimal; newReceiverBalance: Decimal }> {
    const feeAmount = tokenAmount.mul(tradeFeeRate);
    const netAmount = tokenAmount.sub(feeAmount);

    const newSenderBalance = senderBalance.sub(tokenAmount);
    const newReceiverBalance = receiverBalance.add(netAmount);

    const feeAccountBalance = await prisma.systemAccount.findUnique({
      where: { type: "PLATFORM_FEE" },
    });
    const feeAccountBefore = d(feeAccountBalance?.balance?.toString() || "0");

    const trade = await prisma.trade.create({
      data: {
        senderId: sender.id,
        receiverId: receiver.id,
        beneficiaryId: beneficiaryId || null,
        tokenAmount: dec(tokenAmount),
        feeAmount: dec(feeAmount),
        netAmount: dec(netAmount),
        status: TradeStatus.COMPLETED,
        completedAt: new Date(),
        note: `Demo trade from ${sender.email} to ${receiver.email}`,
      },
    });

    const tx = await prisma.ledgerTransaction.create({
      data: {
        type: TransactionType.TRADE,
        status: TransactionStatus.COMPLETED,
        referenceId: trade.id,
        referenceType: "TRADE",
        description: `Trade: ${sender.email} → ${receiver.email}`,
        metadata: {
          tradeId: trade.id,
          grossTokens: tokenAmount.toFixed(8),
          feeTokens: feeAmount.toFixed(8),
          netTokens: netAmount.toFixed(8),
          feeRate: tradeFeeRate.toFixed(4),
          beneficiaryId: beneficiaryId || null,
        },
        entries: {
          create: [
            {
              type: LedgerEntryType.DEBIT,
              amount: dec(tokenAmount),
              balanceBefore: dec(senderBalance),
              balanceAfter: dec(newSenderBalance),
              walletId: senderWallet.id,
              userId: sender.id,
              description: `Trade send to ${receiver.email}`,
            },
            {
              type: LedgerEntryType.CREDIT,
              amount: dec(netAmount),
              balanceBefore: dec(receiverBalance),
              balanceAfter: dec(newReceiverBalance),
              walletId: receiverWallet.id,
              userId: receiver.id,
              description: `Trade receive from ${sender.email} (net of fee)`,
            },
            {
              type: LedgerEntryType.CREDIT,
              amount: dec(feeAmount),
              balanceBefore: dec(feeAccountBefore),
              balanceAfter: dec(feeAccountBefore.add(feeAmount)),
              systemAccountId: systemAccounts["PLATFORM_FEE"],
              description: `Trade fee: ${sender.email} → ${receiver.email}`,
            },
          ],
        },
      },
    });

    // Update wallets
    await prisma.wallet.update({
      where: { id: senderWallet.id },
      data: { balance: dec(newSenderBalance), version: { increment: 1 } },
    });
    await prisma.wallet.update({
      where: { id: receiverWallet.id },
      data: { balance: dec(newReceiverBalance), version: { increment: 1 } },
    });

    // Update fee account
    await prisma.systemAccount.update({
      where: { type: "PLATFORM_FEE" },
      data: {
        balance: { increment: parseFloat(dec(feeAmount)) },
        version: { increment: 1 },
      },
    });

    console.log(
      `  ✓ ${sender.email} → ${receiver.email}: ${tokenAmount.toFixed(0)} tokens (net: ${netAmount.toFixed(8)}, fee: ${feeAmount.toFixed(8)}) [trade: ${trade.id}, tx: ${tx.id}]`
    );

    return { newSenderBalance, newReceiverBalance };
  }

  // Trade 1: Alice → Bob (50 tokens)
  const trade1Result = await processTrade(
    alice, aliceWallet, aliceBalance,
    bob, bobWallet, bobBalance,
    d("50")
  );
  aliceBalance = trade1Result.newSenderBalance;
  bobBalance = trade1Result.newReceiverBalance;

  // Trade 2: Bob → Chloe (30 tokens)
  const trade2Result = await processTrade(
    bob, bobWallet, bobBalance,
    chloe, chloeWallet, chloeBalance,
    d("30")
  );
  bobBalance = trade2Result.newSenderBalance;
  chloeBalance = trade2Result.newReceiverBalance;

  // ── 13. Cashout Request ──────────────────────────────────────────

  console.log("\nCreating cashout request...");

  const cashoutAmount = d("100");
  const cashoutFeeRate = d("0.04"); // 4%
  const cashoutFee = cashoutAmount.mul(cashoutFeeRate);
  const cashoutNetTokens = cashoutAmount.sub(cashoutFee);
  const fxRate = d("1.00"); // USD peg

  const localAmount = cashoutNetTokens.mul(fxRate);

  const cashout = await prisma.cashoutRequest.create({
    data: {
      userId: alice.id,
      tokenAmount: dec(cashoutAmount),
      feeAmount: dec(cashoutFee),
      netTokens: dec(cashoutNetTokens),
      fxRateAtRequest: dec(fxRate),
      localAmount: cashoutNetTokens.toFixed(2), // 2 decimal places for local currency
      currencyCode: "USD",
      status: CashoutStatus.PENDING,
    },
  });

  // Freeze the cashout amount in Alice's wallet
  const aliceFrozen = cashoutAmount;
  aliceBalance = aliceBalance.sub(cashoutAmount);

  await prisma.wallet.update({
    where: { id: aliceWallet.id },
    data: {
      balance: dec(aliceBalance),
      frozen: dec(aliceFrozen),
      version: { increment: 1 },
    },
  });

  // Ledger entry for the cashout freeze
  await prisma.ledgerTransaction.create({
    data: {
      type: TransactionType.CASHOUT,
      status: TransactionStatus.PENDING,
      referenceId: cashout.id,
      referenceType: "CASHOUT_REQUEST",
      description: `Cashout request by ${alice.email}: ${cashoutAmount.toFixed(0)} tokens`,
      metadata: {
        cashoutId: cashout.id,
        grossTokens: cashoutAmount.toFixed(8),
        feeTokens: cashoutFee.toFixed(8),
        netTokens: cashoutNetTokens.toFixed(8),
        fxRate: fxRate.toFixed(8),
        localAmount: localAmount.toFixed(2),
        currencyCode: "USD",
      },
      entries: {
        create: [
          {
            type: LedgerEntryType.DEBIT,
            amount: dec(cashoutAmount),
            balanceBefore: dec(aliceBalance.add(cashoutAmount)),
            balanceAfter: dec(aliceBalance),
            walletId: aliceWallet.id,
            userId: alice.id,
            description: `Cashout freeze: ${cashoutAmount.toFixed(0)} tokens`,
          },
        ],
      },
    },
  });

  console.log(
    `  ✓ Alice cashout: ${cashoutAmount.toFixed(0)} tokens → $${localAmount.toFixed(2)} (status: PENDING, fee: ${cashoutFee.toFixed(8)}) [id: ${cashout.id}]`
  );

  // ── 14. Chat Conversation ────────────────────────────────────────

  console.log("\nCreating chat conversation...");

  const chatRoom = await prisma.chatRoom.create({
    data: {
      isDirect: true,
      participants: {
        create: [
          { userId: alice.id },
          { userId: bob.id },
        ],
      },
    },
  });

  const chatMessages = [
    { senderId: alice.id, content: "Hey Bob! I just sent you 50 tokens. Did you get them?", delayMs: 0 },
    { senderId: bob.id, content: "Hi Alice! Yes, I received them. Thanks so much!", delayMs: 60000 },
    { senderId: alice.id, content: "Great! I'm loving this platform. The transfers are instant.", delayMs: 120000 },
    { senderId: bob.id, content: "Same here. I just forwarded 30 tokens to Chloe for the project.", delayMs: 180000 },
    { senderId: alice.id, content: "Perfect. Let me know if you need more tokens later.", delayMs: 240000 },
  ];

  const baseTime = new Date(Date.now() - 3600000); // 1 hour ago

  for (const msg of chatMessages) {
    const createdAt = new Date(baseTime.getTime() + msg.delayMs);
    await prisma.chatMessage.create({
      data: {
        roomId: chatRoom.id,
        senderId: msg.senderId,
        content: msg.content,
        status: ChatMessageStatus.READ,
        createdAt,
      },
    });
  }

  console.log(`  ✓ Chat room created with 5 messages (Alice ↔ Bob) [room: ${chatRoom.id}]`);

  // ── Summary ─────────────────────────────────────────────────────────

  console.log("\n" + "═".repeat(60));
  console.log("Seed completed successfully!");
  console.log("═".repeat(60));

  const finalReserve = await prisma.systemAccount.findUnique({ where: { type: "PLATFORM_RESERVE" } });
  const finalFee = await prisma.systemAccount.findUnique({ where: { type: "PLATFORM_FEE" } });
  const finalAlice = await prisma.wallet.findUnique({ where: { userId: alice.id } });
  const finalBob = await prisma.wallet.findUnique({ where: { userId: bob.id } });
  const finalChloe = await prisma.wallet.findUnique({ where: { userId: chloe.id } });

  console.log("\nFinal Balances:");
  console.log(`  Platform Reserve: ${finalReserve?.balance}`);
  console.log(`  Platform Fees:    ${finalFee?.balance}`);
  console.log(`  Alice:            ${finalAlice?.balance} (frozen: ${finalAlice?.frozen})`);
  console.log(`  Bob:              ${finalBob?.balance}`);
  console.log(`  Chloe:            ${finalChloe?.balance}`);

  console.log("\nDemo Credentials:");
  console.log(`  Admin:     ${adminEmail} / ${adminPassword} (username: admin)`);
  console.log("  Users:     alice@demo.local / DemoUser123! (username: alice)");
  console.log("  Agent:     bob@demo.local   / DemoUser123! (username: bob_agent)");
  console.log("  Users:     chloe@demo.local / DemoUser123! (username: chloe)");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("Seed failed:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
