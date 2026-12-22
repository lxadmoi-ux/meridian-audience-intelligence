import crypto from 'node:crypto';
import {
  OpenPayApi,
  OpenPayError,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_SIGNATURE_V1_HEADER,
  WEBHOOK_TIMESTAMP_HEADER,
  verifyWebhookSignature,
  constructWebhookEvent,
} from '@fiatden/openpay';
import type { Payout } from '@fiatden/openpay';
import type { MemberPayoutAccount, OpenPaySettings } from './types.ts';

type BulkPayoutRow = Parameters<OpenPayApi['payouts']['createBulk']>[0][number];

export {
  OpenPayError,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_SIGNATURE_V1_HEADER,
  WEBHOOK_TIMESTAMP_HEADER,
  verifyWebhookSignature,
  constructWebhookEvent,
};

export interface SupportedCurrency {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  isFiat: boolean;
  usdRateApprox: number;
  source: 'openpay_live' | 'registry_default';
}

export const DEFAULT_CURRENCIES: SupportedCurrency[] = [
  // Fiat rails
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2, isFiat: true, usdRateApprox: 1, source: 'registry_default' },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', decimals: 2, isFiat: true, usdRateApprox: 1550, source: 'registry_default' },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2, isFiat: true, usdRateApprox: 0.79, source: 'registry_default' },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2, isFiat: true, usdRateApprox: 0.92, source: 'registry_default' },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: '₵', decimals: 2, isFiat: true, usdRateApprox: 15.2, source: 'registry_default' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', decimals: 2, isFiat: true, usdRateApprox: 129, source: 'registry_default' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', decimals: 2, isFiat: true, usdRateApprox: 18.2, source: 'registry_default' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', decimals: 2, isFiat: true, usdRateApprox: 1.38, source: 'registry_default' },
  // Crypto rails
  { code: 'USDT', name: 'Tether USD', symbol: 'USDT', decimals: 6, isFiat: false, usdRateApprox: 1, source: 'registry_default' },
  { code: 'USDC', name: 'USD Coin', symbol: 'USDC', decimals: 6, isFiat: false, usdRateApprox: 1, source: 'registry_default' },
  { code: 'BTC', name: 'Bitcoin', symbol: '₿', decimals: 8, isFiat: false, usdRateApprox: 0.0000105, source: 'registry_default' },
  { code: 'ETH', name: 'Ethereum', symbol: 'Ξ', decimals: 6, isFiat: false, usdRateApprox: 0.0003, source: 'registry_default' },
  { code: 'SOL', name: 'Solana', symbol: 'SOL', decimals: 6, isFiat: false, usdRateApprox: 0.0055, source: 'registry_default' },
];

export const DEFAULT_CRYPTO_NETWORKS = ['TRC20', 'ERC20', 'BEP20', 'SOL', 'BASE', 'POLYGON', 'BTC'];

export function buildDefaultOpenPaySettings(): OpenPaySettings {
  return {
    enabledRails: ['fiat', 'crypto'],
    defaultRail: 'fiat',
    defaultFiatCurrency: 'USD',
    defaultCryptoAsset: 'USDT',
    defaultCryptoNetwork: 'TRC20',
    allowedFiatCurrencies: ['USD', 'NGN', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD'],
    allowedCryptoAssets: ['USDT', 'USDC', 'BTC', 'ETH', 'SOL'],
    allowedCryptoNetworks: ['TRC20', 'ERC20', 'BEP20', 'SOL', 'BASE', 'POLYGON', 'BTC'],
    approvalThresholdUsd: 500,
    requireTruemoiForPayout: true,
    autoScheduleHours: 0,
    merchantId: (process.env['OPENPAY_MERCHANT_ID'] || '').trim(),
    appId: (process.env['OPENPAY_APP_ID'] || '').trim(),
    updatedAt: new Date().toISOString(),
  };
}

export function getOpenPayRuntimeConfig(settings?: OpenPaySettings) {
  const apiKey = (process.env['OPENPAY_API_KEY'] || '').trim();
  const baseUrl = (process.env['OPENPAY_BASE_URL'] || '').trim();
  const webhookSecret = (process.env['OPENPAY_WEBHOOK_SECRET'] || '').trim();
  const merchantId = (settings?.merchantId || process.env['OPENPAY_MERCHANT_ID'] || '').trim();
  const appId = (settings?.appId || process.env['OPENPAY_APP_ID'] || '').trim();

  let baseUrlHost = '';
  if (baseUrl) {
    try {
      baseUrlHost = new URL(baseUrl).host;
    } catch {
      baseUrlHost = '';
    }
  }

  return {
    configured: Boolean(apiKey),
    hasApiKey: Boolean(apiKey),
    hasWebhookSecret: Boolean(webhookSecret),
    hasMerchantId: Boolean(merchantId),
    apiKey,
    baseUrl,
    baseUrlHost,
    webhookSecret,
    merchantId,
    appId,
  };
}

export function createOpenPayClient(settings?: OpenPaySettings): OpenPayApi | null {
  const cfg = getOpenPayRuntimeConfig(settings);
  if (!cfg.apiKey) return null;
  return new OpenPayApi(cfg.apiKey, {
    baseUrl: cfg.baseUrl || undefined,
    platformName: process.env['PLATFORM_BRAND_NAME'] || 'Argxi Reserve',
  });
}

export function getCurrencyMeta(code?: string): SupportedCurrency {
  const upper = (code || 'USD').trim().toUpperCase();
  return DEFAULT_CURRENCIES.find((c) => c.code === upper) || {
    code: upper,
    name: upper,
    symbol: upper,
    decimals: 2,
    isFiat: true,
    usdRateApprox: 1,
    source: 'registry_default',
  };
}

export function toMinorUnits(amountMajor: number, currencyCode: string): number {
  const meta = getCurrencyMeta(currencyCode);
  // Clamp crypto decimals for safe JS integer math
  const dec = Math.min(6, Math.max(0, meta.decimals));
  return Math.max(1, Math.round(Number(amountMajor || 0) * Math.pow(10, dec)));
}

export function approxUsdValue(amountMajor: number, currencyCode: string): number {
  const meta = getCurrencyMeta(currencyCode);
  if (!Number.isFinite(amountMajor) || amountMajor <= 0) return 0;
  if (meta.code === 'USD' || meta.code === 'USDT' || meta.code === 'USDC') return Number(amountMajor.toFixed(2));
  return Number((amountMajor / (meta.usdRateApprox || 1)).toFixed(2));
}

export function validateCryptoAddress(address: string, network: string): boolean {
  const clean = address.trim();
  const net = network.trim().toUpperCase();
  if (clean.length < 20 || clean.length > 120) return false;
  if (['ERC20', 'BEP20', 'BASE', 'POLYGON', 'ARBITRUM', 'OPTIMISM'].includes(net)) {
    return /^0x[a-fA-F0-9]{40}$/.test(clean);
  }
  if (net === 'TRC20') {
    return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(clean);
  }
  if (net === 'SOL') {
    return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean);
  }
  if (net === 'BTC') {
    return /^(bc1|[13])[a-zA-HJ-NP-Z0-9]{25,62}$/.test(clean);
  }
  return /^[a-zA-Z0-9:_-]{20,120}$/.test(clean);
}

export function maskAccountNumber(accountNumber?: string): string {
  const clean = (accountNumber || '').trim();
  if (clean.length <= 4) return clean ? '••••' : '';
  return `${'•'.repeat(Math.min(6, clean.length - 4))}${clean.slice(-4)}`;
}

export function maskWalletAddress(addr?: string): string {
  const clean = (addr || '').trim();
  if (clean.length <= 10) return clean ? '••••••' : '';
  return `${clean.slice(0, 6)}…${clean.slice(-4)}`;
}

export function hashPayoutDestination(account: MemberPayoutAccount, rail: 'fiat' | 'crypto'): string {
  const key =
    rail === 'crypto'
      ? `crypto:${(account.cryptoNetwork || '').toUpperCase()}:${(account.walletAddress || '').trim().toLowerCase()}`
      : `fiat:${(account.bankCode || '').trim()}:${(account.accountNumber || '').trim()}`;
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

export function summarizeDestination(account: MemberPayoutAccount, rail: 'fiat' | 'crypto'): string {
  if (rail === 'crypto') {
    return `${account.cryptoAsset || 'USDT'} (${account.cryptoNetwork || 'TRC20'}) · ${maskWalletAddress(account.walletAddress)}`;
  }
  return `${account.bankName || account.bankCode || 'Bank'} · ${maskAccountNumber(account.accountNumber)}`;
}

export function toSafePayoutAccount(account?: MemberPayoutAccount) {
  if (!account) return null;
  return {
    preferredRail: account.preferredRail,
    fiatCurrency: account.fiatCurrency || null,
    bankCode: account.bankCode || null,
    bankName: account.bankName || null,
    accountNumberMasked: maskAccountNumber(account.accountNumber),
    accountName: account.accountName || null,
    hasFiatDestination: Boolean(account.bankCode && account.accountNumber),
    cryptoAsset: account.cryptoAsset || null,
    cryptoNetwork: account.cryptoNetwork || null,
    walletAddressMasked: maskWalletAddress(account.walletAddress),
    hasCryptoDestination: Boolean(account.walletAddress && account.cryptoNetwork),
    updatedAt: account.updatedAt,
  };
}

export async function listAvailableCurrencies(settings?: OpenPaySettings): Promise<{
  currencies: SupportedCurrency[];
  liveSynced: boolean;
}> {
  const client = createOpenPayClient(settings);
  if (!client) return { currencies: DEFAULT_CURRENCIES, liveSynced: false };
  try {
    const res = await client.currencies.list();
    if (!Array.isArray(res?.data) || res.data.length === 0) {
      return { currencies: DEFAULT_CURRENCIES, liveSynced: false };
    }
    const defaultsByCode = new Map(DEFAULT_CURRENCIES.map((c) => [c.code, c]));
    const merged: SupportedCurrency[] = res.data
      .filter((c) => c.is_active)
      .map((c) => {
        const fallback = defaultsByCode.get(c.code.toUpperCase());
        return {
          code: c.code.toUpperCase(),
          name: c.name,
          symbol: c.symbol || c.code.toUpperCase(),
          decimals: c.decimals ?? 2,
          isFiat: Boolean(c.is_fiat),
          usdRateApprox: fallback?.usdRateApprox ?? 1,
          source: 'openpay_live' as const,
        };
      });
    // Ensure crypto assets stay selectable alongside live fiat currencies
    for (const def of DEFAULT_CURRENCIES) {
      if (!merged.some((m) => m.code === def.code)) merged.push(def);
    }
    return { currencies: merged, liveSynced: true };
  } catch {
    return { currencies: DEFAULT_CURRENCIES, liveSynced: false };
  }
}

export async function dispatchOpenPayPayout(params: {
  settings: OpenPaySettings;
  amountMajor: number;
  currency: string;
  rail: 'fiat' | 'crypto';
  network?: string;
  destination: MemberPayoutAccount;
  narration: string;
  idempotencyKey: string;
  scheduledFor?: string;
}): Promise<{ ok: true; payout: Payout } | { ok: false; error: string }> {
  const client = createOpenPayClient(params.settings);
  const cfg = getOpenPayRuntimeConfig(params.settings);
  if (!client || !cfg.merchantId) {
    return { ok: false, error: 'OpenPay API key or Merchant ID is not configured yet.' };
  }
  try {
    const amountMinor = toMinorUnits(params.amountMajor, params.currency);
    const payout = await client.payouts.create({
      merchant_id: cfg.merchantId,
      amount: amountMinor,
      currency: params.currency.toUpperCase(),
      bank_code:
        params.rail === 'fiat'
          ? params.destination.bankCode
          : `CRYPTO_${(params.network || params.destination.cryptoNetwork || 'TRC20').toUpperCase()}`,
      account_number:
        params.rail === 'fiat'
          ? params.destination.accountNumber
          : params.destination.walletAddress,
      narration: params.narration,
      idempotency_key: params.idempotencyKey,
      scheduled_for: params.scheduledFor,
      app_id: cfg.appId || null,
    });
    return { ok: true, payout };
  } catch (err) {
    return { ok: false, error: (err as Error).message || 'OpenPay payout request failed.' };
  }
}

export async function dispatchBulkOpenPayPayouts(
  settings: OpenPaySettings,
  rows: BulkPayoutRow[],
  idempotencyKey: string
) {
  const client = createOpenPayClient(settings);
  if (!client) {
    throw new Error('OpenPay API key is not configured yet.');
  }
  return client.payouts.createBulk(rows, idempotencyKey);
}

export async function approveOpenPayPayoutRemote(settings: OpenPaySettings, payoutId: string) {
  const client = createOpenPayClient(settings);
  if (!client) return null;
  return client.payouts.approve(payoutId);
}

export async function rejectOpenPayPayoutRemote(settings: OpenPaySettings, payoutId: string, reason?: string) {
  const client = createOpenPayClient(settings);
  if (!client) return null;
  return client.payouts.reject(payoutId, reason);
}

export async function cancelOpenPayPayoutRemote(settings: OpenPaySettings, payoutId: string, reason?: string) {
  const client = createOpenPayClient(settings);
  if (!client) return null;
  return client.payouts.cancel(payoutId, reason);
}

export async function quoteOpenPayFx(
  settings: OpenPaySettings,
  amountMajor: number,
  baseCurrency: string,
  targetCurrency: string
) {
  const client = createOpenPayClient(settings);
  const base = baseCurrency.toUpperCase();
  const target = targetCurrency.toUpperCase();
  if (client) {
    try {
      const res = await client.fx.getQuote({
        amount: amountMajor,
        base_currency: base,
        target_currency: target,
        ttl_seconds: 900,
      });
      return { source: 'openpay_live' as const, quote: res.data };
    } catch {
      // fall through to approximate reference quote
    }
  }
  const baseMeta = getCurrencyMeta(base);
  const targetMeta = getCurrencyMeta(target);
  const rate = Number(((targetMeta.usdRateApprox || 1) / (baseMeta.usdRateApprox || 1)).toFixed(6));
  return {
    source: 'reference_estimate' as const,
    quote: {
      from_amount: amountMajor,
      from_currency: base,
      to_currency: target,
      converted_amount: Number((amountMajor * rate).toFixed(Math.min(6, targetMeta.decimals))),
      market_rate: rate,
      applied_rate: rate,
      spread_bps: 0,
      fx_revenue: 0,
      rate_source: 'Reference estimate',
      rate_fetched_at: new Date().toISOString(),
      is_stale: false,
      quote_expires_at: new Date(Date.now() + 900_000).toISOString(),
    },
  };
}

export function hasMatchingPayoutAccount(
  account: MemberPayoutAccount | undefined | null,
  rail: 'fiat' | 'crypto' | 'none' | undefined,
  requiredNetwork?: string
): { ok: true } | { ok: false; reason: string } {
  if (!rail || rail === 'none') return { ok: true };
  if (!account) {
    return {
      ok: false,
      reason:
        rail === 'crypto'
          ? `Add your crypto wallet (${requiredNetwork || 'TRC20'}) before joining this pool.`
          : 'Add your bank account details before joining this pool.',
    };
  }
  if (rail === 'fiat') {
    const acctNum = (account.accountNumber || '').replace(/\s+/g, '');
    if (!account.bankCode?.trim() || acctNum.length < 6) {
      return {
        ok: false,
        reason: 'Provide a valid bank code and account number before joining this fiat pool.',
      };
    }
    return { ok: true };
  }
  const net = (requiredNetwork || account.cryptoNetwork || 'TRC20').toUpperCase();
  const addr = (account.walletAddress || '').trim();
  if (!addr || !validateCryptoAddress(addr, net)) {
    return {
      ok: false,
      reason: `Provide a valid ${net} wallet address before joining this crypto pool.`,
    };
  }
  return { ok: true };
}

export async function createPoolFundingCharge(params: {
  settings: OpenPaySettings;
  amountMajor: number;
  currency: string;
  email: string;
  customerName: string;
  campaignId: string;
  campaignName: string;
  callbackUrl?: string;
  idempotencyKey: string;
}): Promise<
  | { ok: true; reference: string; checkoutUrl: string | null; provider: string; status: string }
  | { ok: false; error: string }
> {
  const client = createOpenPayClient(params.settings);
  const cfg = getOpenPayRuntimeConfig(params.settings);
  if (!client || !cfg.merchantId) {
    return { ok: false, error: 'OpenPay API key and Merchant ID are required to open a live funding checkout.' };
  }
  try {
    const amountMinor = toMinorUnits(params.amountMajor, params.currency);
    const charge = await client.charges.create({
      amount: amountMinor,
      currency: params.currency.toUpperCase() as any,
      email: params.email,
      customer_name: params.customerName,
      merchant_id: cfg.merchantId,
      app_id: cfg.appId || undefined,
      callback_url: params.callbackUrl,
      idempotency_key: params.idempotencyKey,
      metadata: {
        purpose: 'campaign_pool_funding',
        campaign_id: params.campaignId,
        campaign_name: params.campaignName,
      },
    });
    return {
      ok: true,
      reference: charge.reference,
      checkoutUrl: charge.checkout_url || charge.authorization_url || null,
      provider: charge.provider || 'openpay',
      status: charge.status,
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message || 'Unable to create OpenPay funding charge.' };
  }
}

export async function verifyPoolFundingCharge(
  settings: OpenPaySettings,
  reference: string
): Promise<
  | { ok: true; status: string; amount: number; currency: string; provider: string }
  | { ok: false; error: string }
> {
  const client = createOpenPayClient(settings);
  if (!client) {
    return { ok: false, error: 'OpenPay API key is not configured.' };
  }
  try {
    const charge = await client.charges.retrieve(reference);
    return {
      ok: true,
      status: charge.status,
      amount: charge.amount,
      currency: charge.currency,
      provider: charge.provider || 'openpay',
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message || 'Unable to verify funding charge.' };
  }
}
