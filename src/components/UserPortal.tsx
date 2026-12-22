import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  Banknote,
  Bell,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Gift,
  Lock,
  LogOut,
  MapPin,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Share2,
  ShieldCheck,
  Sun,
  Ticket,
  Trash2,
  Trophy,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import {
  UserAuthModal,
  MEMBER_GOAL_OPTIONS,
  type AuthModalMode,
  type OnboardingOptions,
  type TruemoiPublicStatus,
} from './UserAuthModal';
import { PWAInstallButton } from './PWAInstallButton';
import { TruemoiButton, TruemoiIcon } from './TruemoiUi';
import {
  ApiError,
  getMemberToken,
  memberApiRequest,
  setMemberToken,
  setMemberUnauthorizedHandler,
} from '../utils/meridianApi';
import { getCampaignImage } from '../utils/dealImagery';
import { formatDealValue, useWhitelabel } from '../utils/whitelabel';
import { BrandMark } from './BrandMark';
import { fmtNum } from '../types/meridian';

interface PublicCampaign {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  status: string;
  accentColor: string;
  startsAt: string;
  endsAt: string;
  maxEntries: number;
  entryCount: number;
  spotsRemaining?: number;
  fillPct?: number;
  closeOnMaxEntries?: boolean;
  closedReason?: string | null;
  drawPolicySummary?: {
    mode: string;
    modeLabel: string;
    winnerCount: number;
    regionGranularity: string;
    guaranteeZeroWinRegions: boolean;
    winnerCooldownDays: number;
  };
  hasDrawProof?: boolean;
  isEndingSoon?: boolean;
  isNew?: boolean;
  isTrending?: boolean;
  hasCashReward?: boolean;
  hasPhysicalReward?: boolean;
  rewards: { tier: string; rewardType: string; title: string; unitValueUsd: number; quantity: number }[];
  totalPrizeValueUsd: number;
  payoutRail?: 'fiat' | 'crypto' | 'none';
  payoutCurrency?: string | null;
  payoutNetwork?: string | null;
  poolFundingStatus?: 'not_required' | 'unfunded' | 'pending_funding' | 'funded' | 'exhausted';
  poolFundedAmount?: number;
  poolRemainingAmount?: number;
  poolFundingCurrency?: string | null;
  autoSettleOnEnd?: boolean;
  sponsorName?: string | null;
  eligibilitySummary: {
    minAge: number;
    maxAge: number;
    requireVerification: string;
    allowedGeoIds?: string[];
    allowedCountries: string[];
    isGlobal?: boolean;
  };
}

interface PublicWinner {
  id: string;
  displayName: string;
  region: string;
  campaignTitle: string;
  campaignSlug: string;
  campaignCategory?: string;
  rewardTitle: string;
  rewardType?: string;
  rewardValueUsd?: number | null;
  claimStatus: string;
  selectedAt: string;
}

interface MemberReward {
  id: string;
  campaignId: string;
  campaignName: string;
  campaignSlug: string;
  sponsorName: string;
  rewardTitle: string;
  rewardType: string;
  valueUsd: number | null;
  payoutRail?: 'fiat' | 'crypto' | 'none';
  payoutAmount?: number | null;
  payoutCurrency?: string | null;
  payoutNetwork?: string | null;
  payoutStatus?: string;
  selectedAt: string;
  claimStatus: string;
  verificationRequired: boolean;
  claimInstructions: string;
}

interface MemberNotification {
  id: string;
  category: 'entry' | 'deadline' | 'verification' | 'winner' | 'campaign';
  title: string;
  body: string;
  createdAt: string;
  campaignSlug?: string;
}

interface MemberBundle {
  member: any;
  entries: any[];
  rewards: MemberReward[];
  notifications: MemberNotification[];
  referralsMade: number;
  consents: any[];
}

type PortalTab = 'explore' | 'winners' | 'entries' | 'rewards' | 'profile' | 'security' | 'privacy';
type SmartFilter = 'all' | 'saved' | 'trending' | 'new' | 'ending_soon' | 'cash' | 'physical';
type SortMode = 'featured' | 'ending_soon' | 'highest_value' | 'popular' | 'newest';

interface UserPortalProps {
  darkMode: boolean;
  onToggleDark: () => void;
}

const EMPTY_OPTIONS: OnboardingOptions = {
  countries: [],
  admin1: [],
  cities: [],
  interests: [],
};

const BOOKMARKS_KEY = 'argxi_saved_drops_v1';
const READ_NOTIFS_KEY = 'argxi_read_notifs_v1';

function readStoredIds(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStoredIds(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids.slice(0, 100)));
  } catch {
    // ignore storage errors
  }
}

function selectionStatusLabel(status: string): { label: string; className: string } {
  switch (status) {
    case 'reward_delivered':
      return { label: 'Reward delivered', className: 'text-emerald-700 dark:text-emerald-400' };
    case 'reward_processing':
      return { label: 'Reward processing', className: 'text-sky-700 dark:text-sky-400' };
    case 'selected':
      return { label: 'Selected', className: 'text-amber-700 dark:text-amber-400' };
    case 'verification_required':
      return { label: 'Verification required', className: 'text-amber-700 dark:text-amber-400' };
    case 'draw_pending':
      return { label: 'Draw pending', className: 'text-stone-600 dark:text-stone-300' };
    case 'not_selected':
      return { label: 'Not selected', className: 'text-stone-500' };
    case 'campaign_closed':
      return { label: 'Campaign closed', className: 'text-stone-500' };
    default:
      return { label: 'Participating', className: 'text-emerald-700 dark:text-emerald-400' };
  }
}

function formatClosingDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Open';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function safeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:' ? trimmed : null;
  } catch {
    return null;
  }
}

function isPoolAwaitingFunding(c: PublicCampaign): boolean {
  return (c.payoutRail === 'fiat' || c.payoutRail === 'crypto') && c.poolFundingStatus !== 'funded';
}

export const UserPortal: React.FC<UserPortalProps> = ({ darkMode, onToggleDark }) => {
  const { branding } = useWhitelabel();

  const [tab, setTab] = useState<PortalTab>('explore');
  const [campaigns, setCampaigns] = useState<PublicCampaign[]>([]);
  const [winners, setWinners] = useState<PublicWinner[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [options, setOptions] = useState<OnboardingOptions>(EMPTY_OPTIONS);
  const [truemoiStatus, setTruemoiStatus] = useState<TruemoiPublicStatus | null>(null);

  const [bundle, setBundle] = useState<MemberBundle | null>(null);
  const [smartFilter, setSmartFilter] = useState<SmartFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [locationCountryId, setLocationCountryId] = useState<string>('');
  const [sortMode, setSortMode] = useState<SortMode>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedSlugs, setSavedSlugs] = useState<string[]>(() => readStoredIds(BOOKMARKS_KEY));
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() => readStoredIds(READ_NOTIFS_KEY));
  const [notifOpen, setNotifOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [featuredIdx, setFeaturedIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [winnerFilter, setWinnerFilter] = useState<'all' | 'fulfilled' | 'verified'>('all');
  const [winnerSearch, setWinnerSearch] = useState('');
  const hotTrackRef = useRef<HTMLDivElement | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthModalMode>('login');
  const [pendingEnterSlug, setPendingEnterSlug] = useState<string | null>(null);

  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [enteringSlug, setEnteringSlug] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    phone: '',
    occupation: '',
    bio: '',
    countryId: '',
    admin1Id: '',
    cityId: '',
    localityId: '',
    genderVoluntary: 'Prefer not to say',
    preferredChannel: 'email',
    interests: [] as string[],
    goals: [] as string[],
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [truemoiVerif, setTruemoiVerif] = useState<{
    sdkVersion?: string;
    configured: boolean;
    linked: boolean;
    truemoiVerificationStatus: string;
    truemoiVerificationTier: number | null;
    truemoiEffectiveTier?: number | null;
    requiresReverification?: boolean;
    inGracePeriod?: boolean;
    graceUntil?: string | null;
    countryVerified?: boolean;
    verifiedCountry?: string | null;
    verifiedContacts?: { email?: boolean; phone?: boolean } | null;
    lastWebhookEvent?: string | null;
    lastSyncedAt: string | null;
    portalVerificationUrl: string | null;
    verificationWidgetUrl?: string | null;
  } | null>(null);
  const [syncingTruemoi, setSyncingTruemoi] = useState(false);
  const [linkingTruemoi, setLinkingTruemoi] = useState(false);
  const [payoutOptions, setPayoutOptions] = useState<{
    enabledRails: ('fiat' | 'crypto')[];
    defaultRail: 'fiat' | 'crypto';
    fiatCurrencies: string[];
    cryptoAssets: string[];
    cryptoNetworks: string[];
  }>({
    enabledRails: ['fiat', 'crypto'],
    defaultRail: 'fiat',
    fiatCurrencies: ['USD', 'NGN', 'GBP', 'EUR', 'GHS', 'KES'],
    cryptoAssets: ['USDT', 'USDC', 'BTC', 'ETH', 'SOL'],
    cryptoNetworks: ['TRC20', 'ERC20', 'BEP20', 'SOL', 'BASE', 'POLYGON', 'BTC'],
  });
  const [payoutForm, setPayoutForm] = useState<{
    preferredRail: 'fiat' | 'crypto';
    fiatCurrency: string;
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    cryptoAsset: string;
    cryptoNetwork: string;
    walletAddress: string;
  }>({
    preferredRail: 'fiat',
    fiatCurrency: 'USD',
    bankCode: '',
    bankName: '',
    accountNumber: '',
    accountName: '',
    cryptoAsset: 'USDT',
    cryptoNetwork: 'TRC20',
    walletAddress: '',
  });
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutModalCamp, setPayoutModalCamp] = useState<{
    slug: string;
    rail: 'fiat' | 'crypto';
    currency: string;
    network?: string;
  } | null>(null);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const toggleSaveDrop = useCallback(
    (slug: string) => {
      setSavedSlugs((prev) => {
        const exists = prev.includes(slug);
        const next = exists ? prev.filter((s) => s !== slug) : [slug, ...prev];
        writeStoredIds(BOOKMARKS_KEY, next);
        showToast('ok', exists ? 'Removed from saved drops.' : 'Saved to your shortlist.');
        return next;
      });
    },
    [showToast]
  );

  const handleShareCampaign = useCallback(
    async (c: PublicCampaign) => {
      const refCode = bundle?.member?.referralCodeOwned;
      const shareUrl = `${window.location.origin}/c/${encodeURIComponent(c.slug)}${
        refCode ? `?ref=${encodeURIComponent(refCode)}` : ''
      }`;
      try {
        if (navigator.share) {
          await navigator.share({ title: c.name, text: c.description, url: shareUrl });
          return;
        }
      } catch {
        // User canceled share or unavailable — fallback silently to copy
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast('ok', refCode ? 'Personal referral pool link copied.' : 'Pool link copied to clipboard.');
      } catch {
        showToast('err', 'Unable to copy link right now.');
      }
    },
    [showToast, bundle?.member?.referralCodeOwned]
  );

  const hydrateMember = useCallback((nextBundle: MemberBundle & { token?: string }) => {
    if (nextBundle.token) {
      setMemberToken(nextBundle.token);
    }
    setBundle({
      member: nextBundle.member,
      entries: nextBundle.entries || [],
      rewards: nextBundle.rewards || [],
      notifications: nextBundle.notifications || [],
      referralsMade: nextBundle.referralsMade || 0,
      consents: nextBundle.consents || [],
    });
    const m = nextBundle.member;
    setProfileForm({
      displayName: m.displayName || m.firstName || '',
      phone: m.phone || '',
      occupation: m.occupation || '',
      bio: m.bio || '',
      countryId: m.countryId || '',
      admin1Id: m.admin1Id || '',
      cityId: m.cityId || '',
      localityId: m.localityId || '',
      genderVoluntary: m.genderVoluntary || 'Prefer not to say',
      preferredChannel: m.preferredChannel || 'email',
      interests: Array.isArray(m.interests) ? m.interests : [],
      goals: Array.isArray(m.goals) ? m.goals : [],
    });
    if (m.payoutAccount) {
      setPayoutForm((prev) => ({
        ...prev,
        preferredRail: m.payoutAccount.preferredRail === 'crypto' ? 'crypto' : 'fiat',
        fiatCurrency: m.payoutAccount.fiatCurrency || prev.fiatCurrency,
        bankCode: m.payoutAccount.bankCode || prev.bankCode,
        bankName: m.payoutAccount.bankName || prev.bankName,
        accountName: m.payoutAccount.accountName || m.displayName || m.firstName || prev.accountName,
        cryptoAsset: m.payoutAccount.cryptoAsset || prev.cryptoAsset,
        cryptoNetwork: m.payoutAccount.cryptoNetwork || prev.cryptoNetwork,
      }));
    } else {
      setPayoutForm((prev) => ({
        ...prev,
        accountName: prev.accountName || m.displayName || `${m.firstName || ''} ${m.lastName || ''}`.trim(),
      }));
    }
  }, []);

  const loadPublicCatalog = useCallback(async () => {
    setLoadingCampaigns(true);
    try {
      const [cRes, wRes, oRes, tRes, pRes] = await Promise.all([
        fetch('/api/public/campaigns').then((r) => r.json()),
        fetch('/api/public/winners').then((r) => r.json()).catch(() => ({ winners: [] })),
        fetch('/api/public/onboarding-options').then((r) => r.json()),
        fetch('/api/truemoi/status').then((r) => r.json()).catch(() => null),
        fetch('/api/public/payout-options').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ]);
      setCampaigns(cRes.campaigns || []);
      setWinners(wRes.winners || []);
      setOptions(oRes || EMPTY_OPTIONS);
      if (tRes) setTruemoiStatus(tRes);
      if (pRes && Array.isArray(pRes.enabledRails)) {
        setPayoutOptions(pRes);
      }
    } catch {
      showToast('err', 'Unable to load available drops right now.');
    } finally {
      setLoadingCampaigns(false);
    }
  }, [showToast]);

  useEffect(() => {
    setMemberUnauthorizedHandler(() => {
      setMemberToken(null);
      setBundle(null);
      setTab('explore');
    });
    loadPublicCatalog();
    fetch('/api/truemoi/exchange-session', {
      method: 'POST',
      credentials: 'include',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.token && data?.member) {
          hydrateMember(data);
          // Automatically sync Truemoi KYC status when returning from Truemoi portal
          const params = new URLSearchParams(window.location.search);
          const isPortalReturn =
            params.get('verified') === 'truemoi' ||
            params.has('truemoi_status') ||
            params.has('truemoi_outcome') ||
            params.has('verification_status');
          if (isPortalReturn) {
            const returnUrlSnapshot = window.location.href;
            params.delete('verified');
            params.delete('truemoi_status');
            params.delete('truemoi_outcome');
            params.delete('verification_status');
            const nextQs = params.toString();
            window.history.replaceState({}, '', `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`);
            memberApiRequest(`/api/member/truemoi/verification?returnUrl=${encodeURIComponent(returnUrlSnapshot)}`).catch(() => null);
            memberApiRequest('/api/member/truemoi/sync', { method: 'POST' })
              .then((synced) => {
                if (synced?.member) hydrateMember(synced);
                showToast('ok', `Verification status synced: ${synced?.member?.truemoiVerificationStatus || synced?.member?.verificationStatus || 'updated'}.`);
              })
              .catch(() => {
                showToast('err', 'Reconnect Truemoi in Verification to refresh status.');
              });
          }
        }
      })
      .catch(() => {});

    // Live polling every 30s when visible so pools & winners stay fresh
    const poll = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      Promise.all([
        fetch('/api/public/campaigns').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/public/winners').then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([cRes, wRes]) => {
          if (cRes?.campaigns) setCampaigns(cRes.campaigns);
          if (wRes?.winners) setWinners(wRes.winners);
        })
        .catch(() => {});
    }, 30_000);
    return () => window.clearInterval(poll);
  }, [hydrateMember, loadPublicCatalog]);

  const loadTruemoiVerification = useCallback(async () => {
    if (!getMemberToken()) return;
    try {
      const info = await memberApiRequest('/api/member/truemoi/verification');
      setTruemoiVerif(info);
    } catch {
      // ignore if unlinked
    }
  }, []);

  useEffect(() => {
    if (bundle && tab === 'security') {
      loadTruemoiVerification();
    }
  }, [bundle, tab, loadTruemoiVerification]);

  useEffect(() => {
    const onMsg = async (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && linkingTruemoi) {
        setLinkingTruemoi(false);
        try {
          const data = await memberApiRequest('/api/truemoi/exchange-session', {
            method: 'POST',
            credentials: 'include',
          });
          hydrateMember(data);
          await loadTruemoiVerification();
          showToast('ok', 'Truemoi Identity linked and synced.');
        } catch (err) {
          showToast('err', (err as Error).message);
        }
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR' && linkingTruemoi) {
        setLinkingTruemoi(false);
        showToast('err', event.data?.error || 'Could not link Truemoi Identity.');
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [hydrateMember, linkingTruemoi, loadTruemoiVerification, showToast]);

  const enteredCampaignIds = useMemo(
    () => new Set((bundle?.entries || []).map((e) => e.campaignId)),
    [bundle?.entries]
  );

  const categories = useMemo(() => {
    const set = new Set<string>(campaigns.map((c) => c.category));
    return ['all', ...Array.from(set)];
  }, [campaigns]);

  const visibleCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = campaigns.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (smartFilter === 'saved' && !savedSlugs.includes(c.slug)) return false;
      if (smartFilter === 'trending' && !c.isTrending) return false;
      if (smartFilter === 'new' && !c.isNew) return false;
      if (smartFilter === 'ending_soon' && !c.isEndingSoon) return false;
      if (smartFilter === 'cash' && !c.hasCashReward) return false;
      if (smartFilter === 'physical' && !c.hasPhysicalReward) return false;
      if (locationCountryId) {
        const ids = c.eligibilitySummary.allowedGeoIds || [];
        const isGlobal = ids.length === 0;
        const countryMatch = ids.includes(locationCountryId);
        const childMatch = options.admin1.some(
          (a) => a.parentId === locationCountryId && ids.includes(a.id)
        );
        const cityMatch = options.cities.some((ct) => {
          const parent = options.admin1.find((a) => a.id === ct.parentId);
          return parent?.parentId === locationCountryId && ids.includes(ct.id);
        });
        if (!isGlobal && !countryMatch && !childMatch && !cityMatch) return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.rewards.some((r) => r.title.toLowerCase().includes(q))
      );
    });

    const sorted = [...filtered];
    switch (sortMode) {
      case 'ending_soon':
        sorted.sort((a, b) => new Date(a.endsAt).getTime() - new Date(b.endsAt).getTime());
        break;
      case 'highest_value':
        sorted.sort((a, b) => (b.totalPrizeValueUsd || 0) - (a.totalPrizeValueUsd || 0));
        break;
      case 'popular':
        sorted.sort((a, b) => b.entryCount - a.entryCount);
        break;
      case 'newest':
        sorted.sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());
        break;
      default:
        sorted.sort((a, b) => {
          if (a.status === 'active' && b.status !== 'active') return -1;
          if (a.status !== 'active' && b.status === 'active') return 1;
          return (b.totalPrizeValueUsd || 0) - (a.totalPrizeValueUsd || 0);
        });
    }
    return sorted;
  }, [campaigns, categoryFilter, smartFilter, savedSlugs, locationCountryId, options, searchQuery, sortMode]);

  const openPayoutModalForSlug = useCallback(
    (slug: string) => {
      const targetCamp = campaigns.find((c) => c.slug === slug);
      const reqRail: 'fiat' | 'crypto' = targetCamp?.payoutRail === 'crypto' ? 'crypto' : 'fiat';
      const reqCurrency = targetCamp?.payoutCurrency || (reqRail === 'crypto' ? 'USDT' : 'USD');
      const reqNetwork = targetCamp?.payoutNetwork || 'TRC20';
      setPayoutForm((prev) => ({
        ...prev,
        preferredRail: reqRail,
        fiatCurrency: reqRail === 'fiat' ? reqCurrency : prev.fiatCurrency,
        cryptoAsset: reqRail === 'crypto' ? reqCurrency : prev.cryptoAsset,
        cryptoNetwork: reqRail === 'crypto' ? reqNetwork : prev.cryptoNetwork,
      }));
      setPayoutModalCamp({ slug, rail: reqRail, currency: reqCurrency, network: reqNetwork });
    },
    [campaigns]
  );

  const enterCampaign = useCallback(
    async (slug: string) => {
      if (!bundle) {
        setPendingEnterSlug(slug);
        setAuthMode('register');
        setAuthOpen(true);
        return;
      }
      setEnteringSlug(slug);
      try {
        const refCode = new URLSearchParams(window.location.search).get('ref') || undefined;
        const res = await memberApiRequest(`/api/member/campaigns/${encodeURIComponent(slug)}/enter`, {
          method: 'POST',
          body: JSON.stringify({ referralCode: refCode }),
        });
        if (res.bundle) hydrateMember(res.bundle);
        setCampaigns((prev) =>
          prev.map((c) => (c.slug === slug ? { ...c, entryCount: c.entryCount + 1 } : c))
        );
        showToast('ok', 'Entry confirmed.');
      } catch (err) {
        if (err instanceof ApiError && err.code === 'VERIFICATION_REQUIRED') {
          setPendingEnterSlug(slug);
          setAuthMode('verify_prompt');
          setAuthOpen(true);
          showToast('err', err.message);
        } else if (err instanceof ApiError && err.code === 'PAYOUT_DESTINATION_REQUIRED') {
          openPayoutModalForSlug(slug);
          showToast('err', err.message);
        } else {
          showToast('err', (err as Error).message);
        }
      } finally {
        setEnteringSlug(null);
      }
    },
    [bundle, hydrateMember, openPayoutModalForSlug, showToast]
  );

  const handleSavePayoutAndEnter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutModalCamp) return;
    setSavingPayout(true);
    try {
      const payload =
        payoutModalCamp.rail === 'fiat'
          ? {
              preferredRail: 'fiat' as const,
              fiatCurrency: payoutForm.fiatCurrency || payoutModalCamp.currency,
              bankCode: payoutForm.bankCode.trim(),
              bankName: payoutForm.bankName.trim(),
              accountNumber: payoutForm.accountNumber.replace(/\s+/g, ''),
              accountName: payoutForm.accountName.trim(),
            }
          : {
              preferredRail: 'crypto' as const,
              cryptoAsset: payoutForm.cryptoAsset || payoutModalCamp.currency,
              cryptoNetwork: payoutForm.cryptoNetwork || payoutModalCamp.network || 'TRC20',
              walletAddress: payoutForm.walletAddress.trim(),
            };
      const saved = await memberApiRequest('/api/member/payout-account', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setBundle((prev) =>
        prev ? { ...prev, member: { ...prev.member, payoutAccount: saved.payoutAccount } } : prev
      );
      const slug = payoutModalCamp.slug;
      setPayoutModalCamp(null);
      setPayoutForm((prev) => ({ ...prev, accountNumber: '', walletAddress: '' }));
      const refCode = new URLSearchParams(window.location.search).get('ref') || undefined;
      const entered = await memberApiRequest(`/api/member/campaigns/${encodeURIComponent(slug)}/enter`, {
        method: 'POST',
        body: JSON.stringify({ referralCode: refCode }),
      });
      if (entered.bundle) hydrateMember(entered.bundle);
      setCampaigns((prev) =>
        prev.map((c) => (c.slug === slug ? { ...c, entryCount: c.entryCount + 1 } : c))
      );
      showToast('ok', 'Payout destination saved & entry confirmed.');
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setSavingPayout(false);
    }
  };

  const handleAuthenticated = useCallback(
    (nextBundle: any, opts?: { fromOAuth?: boolean; fromEmailRegister?: boolean; linked?: boolean }) => {
      hydrateMember(nextBundle);

      const attemptPendingEntry = (slug: string) => {
        const refCode = new URLSearchParams(window.location.search).get('ref') || undefined;
        window.setTimeout(() => {
          memberApiRequest(`/api/member/campaigns/${encodeURIComponent(slug)}/enter`, {
            method: 'POST',
            body: JSON.stringify({ referralCode: refCode }),
          })
            .then((res) => {
              if (res.bundle) hydrateMember(res.bundle);
              setCampaigns((prev) =>
                prev.map((c) => (c.slug === slug ? { ...c, entryCount: c.entryCount + 1 } : c))
              );
              showToast('ok', 'Entry confirmed.');
            })
            .catch((err) => {
              if (err instanceof ApiError && err.code === 'VERIFICATION_REQUIRED') {
                setPendingEnterSlug(slug);
                setAuthMode('verify_prompt');
                setAuthOpen(true);
              } else if (err instanceof ApiError && err.code === 'PAYOUT_DESTINATION_REQUIRED') {
                openPayoutModalForSlug(slug);
              }
              showToast('err', (err as Error).message);
            });
        }, 150);
      };

      if (opts?.linked) {
        showToast('ok', 'Truemoi Identity connected to your account.');
        loadTruemoiVerification();
        if (pendingEnterSlug) {
          const slug = pendingEnterSlug;
          setPendingEnterSlug(null);
          attemptPendingEntry(slug);
        }
        return;
      }

      if (
        opts?.fromOAuth &&
        branding.requireOnboardingAfterOAuth &&
        !nextBundle.member?.onboardingCompleted
      ) {
        setAuthMode('complete_profile');
        setAuthOpen(true);
        showToast('ok', 'Complete your profile to finish setup.');
        return;
      }

      if (!opts?.fromEmailRegister) {
        setAuthOpen(false);
      }

      showToast('ok', `Welcome, ${nextBundle.member?.displayName || nextBundle.member?.firstName || 'member'}.`);

      if (pendingEnterSlug) {
        const slug = pendingEnterSlug;
        setPendingEnterSlug(null);
        attemptPendingEntry(slug);
      }
    },
    [branding.requireOnboardingAfterOAuth, hydrateMember, loadTruemoiVerification, openPayoutModalForSlug, pendingEnterSlug, showToast]
  );

  const handleLinkFromSecurity = async () => {
    try {
      setLinkingTruemoi(true);
      const res = await memberApiRequest<{ url: string }>('/api/member/truemoi/link-url');
      const popup = window.open(res.url, 'oauth_popup', 'width=600,height=700');
      if (!popup) {
        setLinkingTruemoi(false);
        showToast('err', 'Please allow popups to connect Truemoi Identity.');
      }
    } catch (err) {
      setLinkingTruemoi(false);
      showToast('err', (err as Error).message);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/truemoi/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // ignore
    }
    setMemberToken(null);
    setBundle(null);
    setTruemoiVerif(null);
    setNotifOpen(false);
    setTab('explore');
    showToast('ok', 'Signed out.');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await memberApiRequest('/api/member/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          ...profileForm,
          localityId: profileForm.localityId || null,
        }),
      });
      hydrateMember(updated);
      showToast('ok', 'Profile saved.');
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      showToast('err', 'New passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      await memberApiRequest('/api/member/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword || undefined,
          newPassword: pwForm.newPassword,
        }),
      });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showToast('ok', 'Password updated.');
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setSavingPw(false);
    }
  };

  const handleSyncTruemoi = async () => {
    setSyncingTruemoi(true);
    try {
      const res = await memberApiRequest('/api/member/truemoi/sync', { method: 'POST' });
      hydrateMember(res);
      await loadTruemoiVerification();
      showToast('ok', 'Verification status refreshed from Truemoi.');
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setSyncingTruemoi(false);
    }
  };

  const handleConsentToggle = async (field: 'marketingConsent' | 'analyticsConsent', value: boolean) => {
    try {
      const updated = await memberApiRequest('/api/member/consent', {
        method: 'PATCH',
        body: JSON.stringify({ [field]: value }),
      });
      hydrateMember(updated);
      showToast('ok', 'Preference updated.');
    } catch (err) {
      showToast('err', (err as Error).message);
    }
  };

  const handleExportData = async () => {
    try {
      const token = getMemberToken();
      const res = await fetch('/api/member/export', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Unable to export your data.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `my-data-${bundle?.member?.id || 'member'}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('ok', 'Your personal archive was downloaded.');
    } catch (err) {
      showToast('err', (err as Error).message);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await memberApiRequest('/api/member/account', { method: 'DELETE' });
      setMemberToken(null);
      setBundle(null);
      setConfirmDelete(false);
      setTab('explore');
      showToast('ok', 'Account deleted and anonymized.');
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  const handleSavePayoutAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPayout(true);
    try {
      const payload =
        payoutForm.preferredRail === 'fiat'
          ? {
              preferredRail: 'fiat' as const,
              fiatCurrency: payoutForm.fiatCurrency,
              bankCode: payoutForm.bankCode.trim(),
              bankName: payoutForm.bankName.trim(),
              accountNumber: payoutForm.accountNumber.replace(/\s+/g, ''),
              accountName: payoutForm.accountName.trim(),
            }
          : {
              preferredRail: 'crypto' as const,
              cryptoAsset: payoutForm.cryptoAsset,
              cryptoNetwork: payoutForm.cryptoNetwork,
              walletAddress: payoutForm.walletAddress.trim(),
            };
      const res = await memberApiRequest('/api/member/payout-account', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              member: { ...prev.member, payoutAccount: res.payoutAccount },
            }
          : prev
      );
      setPayoutForm((prev) => ({
        ...prev,
        accountNumber: '',
        walletAddress: '',
      }));
      showToast('ok', 'Payout destination saved securely.');
    } catch (err) {
      showToast('err', (err as Error).message);
    } finally {
      setSavingPayout(false);
    }
  };

  const filteredAdmin1 = useMemo(
    () => options.admin1.filter((a) => a.parentId === profileForm.countryId),
    [options.admin1, profileForm.countryId]
  );
  const filteredCities = useMemo(
    () => options.cities.filter((c) => c.parentId === profileForm.admin1Id),
    [options.cities, profileForm.admin1Id]
  );
  const filteredLocalities = useMemo(
    () => (options.localities || []).filter((l) => l.parentId === profileForm.cityId),
    [options.localities, profileForm.cityId]
  );

  const member = bundle?.member;

  const totalPoolUsd = useMemo(
    () => campaigns.reduce((sum, c) => sum + (c.totalPrizeValueUsd || 0), 0),
    [campaigns]
  );

  const profileCompletionPct = useMemo(() => {
    if (!member) return 0;
    const checks = [
      Boolean(member.displayName || member.firstName),
      Boolean(member.email),
      Boolean(member.phone),
      Boolean(member.countryId),
      Boolean(member.cityId),
      Boolean(Array.isArray(member.interests) && member.interests.length > 0),
      Boolean(member.verificationStatus && member.verificationStatus !== 'unverified'),
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [member]);

  const upcomingDeadlinesCount = useMemo(
    () =>
      (bundle?.entries || []).filter((e) => {
        if (!e.campaignEndsAt || e.campaignStatus !== 'active') return false;
        const ms = new Date(e.campaignEndsAt).getTime() - Date.now();
        return ms > 0 && ms <= 14 * 86_400_000;
      }).length,
    [bundle?.entries]
  );

  const pendingVerificationRewards = useMemo(
    () => (bundle?.rewards || []).filter((r) => r.claimStatus !== 'fulfilled').length,
    [bundle?.rewards]
  );

  const featuredPools = useMemo(() => {
    const pinned = Array.isArray(branding.featuredCampaignIds) ? branding.featuredCampaignIds : [];
    if (pinned.length > 0) {
      const matched = pinned
        .map((id) => campaigns.find((c) => c.id === id))
        .filter((c): c is PublicCampaign => Boolean(c));
      if (matched.length > 0) return matched;
    }
    return [...campaigns]
      .sort((a, b) => {
        if (a.status === 'active' && b.status !== 'active') return -1;
        if (b.status === 'active' && a.status !== 'active') return 1;
        return (b.totalPrizeValueUsd || 0) - (a.totalPrizeValueUsd || 0);
      })
      .slice(0, 5);
  }, [branding.featuredCampaignIds, campaigns]);

  const hotPools = useMemo(() => {
    const pinned = Array.isArray(branding.hotCampaignIds) ? branding.hotCampaignIds : [];
    if (pinned.length > 0) {
      const matched = pinned
        .map((id) => campaigns.find((c) => c.id === id))
        .filter((c): c is PublicCampaign => Boolean(c));
      if (matched.length > 0) return matched;
    }
    return [...campaigns]
      .sort((a, b) => {
        const scoreA = (a.isTrending ? 1000 : 0) + (a.isEndingSoon ? 500 : 0) + (a.entryCount || 0);
        const scoreB = (b.isTrending ? 1000 : 0) + (b.isEndingSoon ? 500 : 0) + (b.entryCount || 0);
        return scoreB - scoreA;
      })
      .slice(0, 8);
  }, [branding.hotCampaignIds, campaigns]);

  useEffect(() => {
    if (featuredIdx >= featuredPools.length && featuredPools.length > 0) {
      setFeaturedIdx(0);
    }
  }, [featuredIdx, featuredPools.length]);

  useEffect(() => {
    const sec = branding.carouselAutoplaySeconds ?? 6;
    if (sec <= 0 || carouselPaused || tab !== 'explore' || featuredPools.length <= 1) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setFeaturedIdx((prev) => (prev + 1) % featuredPools.length);
    }, sec * 1000);
    return () => window.clearInterval(id);
  }, [branding.carouselAutoplaySeconds, carouselPaused, featuredPools.length, tab]);

  const guestNotifications = useMemo<MemberNotification[]>(() => {
    const items: MemberNotification[] = [];
    for (const w of winners.slice(0, 3)) {
      items.push({
        id: `pub_win_${w.id}`,
        category: 'winner',
        title: `${w.displayName} won ${w.rewardTitle}`,
        body: `${w.campaignTitle} · ${w.region}`,
        createdAt: w.selectedAt,
        campaignSlug: w.campaignSlug,
      });
    }
    for (const c of campaigns.filter((x) => x.isEndingSoon || x.isNew).slice(0, 3)) {
      items.push({
        id: `pub_camp_${c.id}`,
        category: c.isEndingSoon ? 'deadline' : 'campaign',
        title: c.isEndingSoon ? `Closing soon: ${c.name}` : `New release: ${c.name}`,
        body: `${formatDealValue(c.totalPrizeValueUsd, branding.currencyCode)} pool · ${fmtNum(c.entryCount)} entered`,
        createdAt: c.startsAt,
        campaignSlug: c.slug,
      });
    }
    return items.slice(0, 8);
  }, [branding.currencyCode, campaigns, winners]);

  const activeNotifications = member ? bundle?.notifications || [] : guestNotifications;
  const activeUnreadCount = useMemo(
    () => activeNotifications.filter((n) => !readNotifIds.includes(n.id)).length,
    [activeNotifications, readNotifIds]
  );

  const visibleWinners = useMemo(() => {
    const q = winnerSearch.trim().toLowerCase();
    return winners.filter((w) => {
      if (winnerFilter !== 'all' && w.claimStatus !== winnerFilter) return false;
      if (q) {
        const hay = `${w.displayName} ${w.region} ${w.rewardTitle} ${w.campaignTitle}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [winnerFilter, winnerSearch, winners]);

  const scrollHotTrack = (dir: -1 | 1) => {
    if (!hotTrackRef.current) return;
    hotTrackRef.current.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  const markAllVisibleNotificationsRead = () => {
    const merged = Array.from(new Set([...readNotifIds, ...activeNotifications.map((n) => n.id)]));
    setReadNotifIds(merged);
    writeStoredIds(READ_NOTIFS_KEY, merged);
  };

  const scrollToSection = (id: string) => {
    setSettingsOpen(false);
    setTab('explore');
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#0B0C0F] text-[#171717] dark:text-[#F5F5F4] flex flex-col">
      {/* Slim Optional Whitelabel Announcement Bar */}
      {branding.featuredBannerEnabled && branding.featuredBannerText && (
        <div
          className="h-9 px-4 text-xs text-white flex items-center justify-center gap-3 text-center"
          style={{ backgroundColor: branding.primaryColor }}
        >
          <span className="truncate">{branding.featuredBannerText}</span>
          {branding.featuredBannerCta && (
            <button
              type="button"
              onClick={() => scrollToSection('curated-drops')}
              className="underline underline-offset-4 font-medium whitespace-nowrap shrink-0 hover:opacity-85"
            >
              {branding.featuredBannerCta}
            </button>
          )}
        </div>
      )}

      {/* Floating Anchored Corner Controls — transitions to frosted glassmorphic bar on scroll */}
      <div
        className={`sticky top-0 z-30 pt-safe border-b border-transparent glass-header-bar ${
          scrolled ? 'is-scrolled pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          {/* Top-left floating brand mark on theme-adjustable color gradient shadow */}
          <BrandMark
            as="button"
            onClick={() => setTab('explore')}
            className="pointer-events-auto"
          />

          {/* Top-right floating Controls — Settings & Notifications gated until signed in */}
          <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 relative">
            {member && (
              <>
                <button
                  type="button"
                  onClick={() => { setSettingsOpen(true); setNotifOpen(false); }}
                  aria-label="Open settings and menu"
                  className={`w-10 h-10 rounded-full backdrop-blur-md border shadow-sm flex items-center justify-center text-stone-700 dark:text-stone-200 transition-colors btn-press ${
                    scrolled
                      ? 'bg-white/60 dark:bg-white/10 border-white/60 dark:border-white/15 hover:bg-white/85 dark:hover:bg-white/15'
                      : 'bg-white/85 dark:bg-[#111216]/85 border-stone-200/80 dark:border-stone-800/80 hover:bg-white dark:hover:bg-[#16181f]'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => { setNotifOpen((v) => !v); setSettingsOpen(false); }}
                    aria-label="Notifications"
                    className={`w-10 h-10 rounded-full backdrop-blur-md border shadow-sm flex items-center justify-center text-stone-700 dark:text-stone-200 transition-colors relative btn-press ${
                      scrolled
                        ? 'bg-white/60 dark:bg-white/10 border-white/60 dark:border-white/15 hover:bg-white/85 dark:hover:bg-white/15'
                        : 'bg-white/85 dark:bg-[#111216]/85 border-stone-200/80 dark:border-stone-800/80 hover:bg-white dark:hover:bg-[#16181f]'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                    {activeUnreadCount > 0 && (
                      <span
                        className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold text-white flex items-center justify-center tabular-nums"
                        style={{ backgroundColor: branding.accentColor }}
                      >
                        {activeUnreadCount > 9 ? '9+' : activeUnreadCount}
                      </span>
                    )}
                  </button>

                  {notifOpen && (
                    <div className="fixed sm:absolute right-4 sm:right-0 top-16 sm:top-12 w-[calc(100vw-2rem)] sm:w-80 bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-fade-in">
                      <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between">
                        <span className="text-xs font-semibold">
                          Notifications ({activeUnreadCount})
                        </span>
                        <div className="flex items-center gap-2">
                          {activeUnreadCount > 0 && (
                            <button
                              type="button"
                              onClick={markAllVisibleNotificationsRead}
                              className="text-[11px] underline text-stone-500 hover:text-stone-900 dark:hover:text-white"
                            >
                              Mark read
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setNotifOpen(false)}
                            aria-label="Close notifications"
                            className="text-stone-400 hover:text-stone-700 dark:hover:text-white"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800/70">
                        {activeNotifications.length === 0 ? (
                          <div className="p-6 text-center text-xs text-stone-500">All caught up.</div>
                        ) : (
                          activeNotifications.map((n) => {
                            const isUnread = !readNotifIds.includes(n.id);
                            return (
                              <button
                                key={n.id}
                                type="button"
                                onClick={() => {
                                  setNotifOpen(false);
                                  if (n.category === 'winner') {
                                    setTab('rewards');
                                  } else if (n.category === 'verification') {
                                    setTab('security');
                                  } else if (n.campaignSlug) {
                                    window.location.href = `/c/${encodeURIComponent(n.campaignSlug)}`;
                                  } else {
                                    setTab('entries');
                                  }
                                }}
                                className={`w-full text-left px-4 py-3 hover:bg-stone-50 dark:hover:bg-stone-900/60 transition-colors ${
                                  isUnread ? 'bg-amber-50/40 dark:bg-amber-950/15' : ''
                                }`}
                              >
                                <div className="text-xs font-medium text-stone-900 dark:text-stone-100">{n.title}</div>
                                <div className="text-[11px] text-stone-500 mt-0.5 leading-relaxed">{n.body}</div>
                                <div className="text-[10px] text-stone-400 mt-1 tabular-nums">
                                  {new Date(n.createdAt).toLocaleDateString()}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}

            {!member ? (
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setAuthOpen(true); }}
                className="h-10 px-4 sm:px-5 rounded-full text-white text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 shadow-sm btn-press"
                style={{ backgroundColor: branding.primaryColor }}
              >
                Join
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setTab('entries')}
                aria-label="My Access"
                className="h-10 px-3.5 rounded-full text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-sm btn-press"
                style={{ backgroundColor: branding.primaryColor }}
              >
                <span className="uppercase">
                  {(member.displayName || member.firstName || 'M').slice(0, 1)}
                </span>
                <span className="hidden sm:inline">My Access</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Slide-Over Settings & Quick Navigation Drawer (authenticated members only) */}
      {settingsOpen && member && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close settings overlay"
            onClick={() => setSettingsOpen(false)}
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-fade-in"
          />
          <aside className="relative w-full max-w-xs bg-[#FAF9F6] dark:bg-[#111216] border-l border-stone-200 dark:border-stone-800 h-full shadow-2xl p-6 flex flex-col justify-between gap-6 overflow-y-auto animate-fade-in">
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-stone-200 dark:border-stone-800">
                <div>
                  <div className="font-editorial text-lg font-semibold">{branding.brandName}</div>
                  <div className="text-xs text-stone-500">Settings &amp; navigation</div>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Close settings"
                  className="p-2 rounded-full hover:bg-stone-200/70 dark:hover:bg-stone-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-medium text-stone-400 px-2 pb-1">Explore</div>
                {([
                  ['explore', 'Drops & Pools', Compass],
                  ['winners', 'Winners Gallery', Trophy],
                ] as [PortalTab, string, React.ComponentType<{ className?: string }>][]).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => { setTab(id); setSettingsOpen(false); }}
                    className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                      tab === id
                        ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900'
                        : 'text-stone-700 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                ))}
                {branding.showHowItWorks && (
                  <button
                    type="button"
                    onClick={() => scrollToSection('how-it-works')}
                    className="w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm text-stone-700 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800"
                  >
                    <Check className="w-4 h-4 shrink-0" />
                    <span>How It Works</span>
                  </button>
                )}
              </div>

              {member && (
                <div className="space-y-1 pt-2 border-t border-stone-200 dark:border-stone-800">
                  <div className="text-[11px] font-medium text-stone-400 px-2 pb-1">Account</div>
                  {([
                    ['entries', 'My Access', Ticket],
                    ['rewards', 'My Rewards', Gift],
                    ['profile', 'Profile', UserIcon],
                    ['security', 'Verification & Security', ShieldCheck],
                    ['privacy', 'Privacy & Data', Lock],
                  ] as [PortalTab, string, React.ComponentType<{ className?: string }>][]).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => { setTab(id); setSettingsOpen(false); }}
                      className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors ${
                        tab === id
                          ? 'bg-stone-900 text-white dark:bg-white dark:text-stone-900'
                          : 'text-stone-700 dark:text-stone-300 hover:bg-stone-200/60 dark:hover:bg-stone-800'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-3 pt-4 border-t border-stone-200 dark:border-stone-800">
                <div className="flex items-center justify-between px-2">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Appearance</span>
                  <button
                    type="button"
                    onClick={onToggleDark}
                    className="h-9 px-3 rounded-full border border-stone-300 dark:border-stone-700 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                    <span>{darkMode ? 'Light' : 'Dark'}</span>
                  </button>
                </div>

                {branding.showLocationDiscovery && options.countries.length > 0 && (
                  <label className="block px-2 space-y-1">
                    <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Region Filter</span>
                    <select
                      value={locationCountryId}
                      onChange={(e) => setLocationCountryId(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0B0C0F] text-xs"
                    >
                      <option value="">All regions</option>
                      {options.countries.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="px-2">
                  <PWAInstallButton variant="inline" />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-stone-200 dark:border-stone-800 space-y-2">
              {member ? (
                <button
                  type="button"
                  onClick={() => { setSettingsOpen(false); handleLogout(); }}
                  className="w-full h-10 rounded-full border border-stone-300 dark:border-stone-700 text-xs font-medium inline-flex items-center justify-center gap-2 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); setAuthMode('register'); setAuthOpen(true); }}
                    className="w-full h-10 rounded-full text-white text-xs font-medium"
                    style={{ backgroundColor: branding.primaryColor }}
                  >
                    Join Now
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSettingsOpen(false); setAuthMode('login'); setAuthOpen(true); }}
                    className="w-full h-10 rounded-full border border-stone-300 dark:border-stone-700 text-xs font-medium"
                  >
                    Sign In
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Inline Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 animate-fade-in">
          <div
            className={`px-4 py-2.5 rounded-lg shadow-xl border text-xs sm:text-sm font-medium flex items-center gap-2 ${
              toast.kind === 'ok'
                ? 'bg-white dark:bg-[#141519] border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-white dark:bg-[#141519] border-red-300 dark:border-red-800 text-red-700 dark:text-red-300'
            }`}
          >
            {toast.kind === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      <main className="flex-1 w-full">
        {tab === 'explore' && (
          <div>
            {/* 1. Centered Hero & Live Featured Pools Carousel */}
            <section className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 pb-12 sm:pt-10 space-y-10 text-center">
              <div className="max-w-2xl mx-auto space-y-5 animate-rise">
                <div className="text-xs font-medium tracking-wide" style={{ color: branding.accentColor }}>
                  {branding.heroEyebrow}
                </div>
                <h1
                  className="font-editorial font-bold tracking-tight leading-[1.09] text-stone-900 dark:text-stone-50"
                  style={{ fontSize: 'clamp(2.2rem, 4.6vw, 3.75rem)', textWrap: 'balance' }}
                >
                  {branding.heroHeadline}
                </h1>
                <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 leading-relaxed max-w-xl mx-auto">
                  {branding.heroSubheadline}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToSection('curated-drops')}
                    className="h-11 px-6 rounded-full text-white text-sm font-medium inline-flex items-center gap-2 shadow-sm btn-press"
                    style={{ backgroundColor: branding.primaryColor }}
                  >
                    <span>{member ? 'Browse Drops' : branding.heroCtaLabel}</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('winners')}
                    className="h-11 px-5 rounded-full border border-stone-300 dark:border-stone-700 text-sm font-medium inline-flex items-center gap-2 hover:bg-stone-100 dark:hover:bg-stone-800/80 transition-colors btn-press"
                  >
                    <Trophy className="w-4 h-4" style={{ color: branding.accentColor }} />
                    <span>Winners ({winners.length})</span>
                  </button>
                </div>
              </div>

              {/* Featured Pools Interactive Carousel */}
              {branding.showFeaturedCarousel && featuredPools.length > 0 && (() => {
                const activeSlide = featuredPools[featuredIdx] || featuredPools[0];
                const slideImg = getCampaignImage(activeSlide.slug, activeSlide.category, featuredIdx);
                const slideEntered = enteredCampaignIds.has(activeSlide.id);
                const slideSaved = savedSlugs.includes(activeSlide.slug);
                return (
                  <div
                    className="relative max-w-5xl mx-auto rounded-2xl overflow-hidden bg-stone-900 shadow-xl text-left group animate-rise stagger-2"
                    onMouseEnter={() => setCarouselPaused(true)}
                    onMouseLeave={() => setCarouselPaused(false)}
                    onFocus={() => setCarouselPaused(true)}
                    onBlur={() => setCarouselPaused(false)}
                  >
                    <div className="relative h-[340px] sm:h-[430px]">
                      <img
                        key={activeSlide.id}
                        src={slideImg}
                        alt={activeSlide.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover animate-fade-in transition-transform duration-700 group-hover:scale-[1.02]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/15" />

                      {/* Slide Top Controls */}
                      <div className="absolute top-4 inset-x-4 flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-white/90">
                          Featured Pool · {featuredIdx + 1} / {featuredPools.length}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleSaveDrop(activeSlide.slug)}
                            aria-label={slideSaved ? 'Unsave pool' : 'Save pool'}
                            className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white backdrop-blur-sm flex items-center justify-center btn-press"
                          >
                            <Bookmark className={`w-4 h-4 ${slideSaved ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleShareCampaign(activeSlide)}
                            aria-label="Share pool"
                            className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white backdrop-blur-sm flex items-center justify-center btn-press"
                          >
                            <Share2 className="w-4 h-4" />
                          </button>
                          {featuredPools.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setCarouselPaused((p) => !p)}
                              aria-label={carouselPaused ? 'Resume slideshow' : 'Pause slideshow'}
                              className="w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 text-white backdrop-blur-sm flex items-center justify-center btn-press"
                            >
                              {carouselPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Slide Bottom Content */}
                      <div className="absolute inset-x-0 bottom-0 p-6 sm:p-9 text-white space-y-3">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/80">
                          <span className="capitalize">{activeSlide.category.replace(/_/g, ' ')}</span>
                          {(activeSlide.payoutRail === 'fiat' || activeSlide.payoutRail === 'crypto') && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-emerald-300">
                                {activeSlide.payoutRail === 'crypto'
                                  ? `Crypto (${activeSlide.payoutCurrency || 'USDT'})`
                                  : `Bank (${activeSlide.payoutCurrency || 'USD'})`}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>Closes {formatClosingDate(activeSlide.endsAt)}</span>
                          {branding.showEntryCounts && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{fmtNum(activeSlide.entryCount)} entered</span>
                            </>
                          )}
                        </div>
                        <h2 className="font-editorial text-2xl sm:text-4xl font-medium leading-tight max-w-2xl">
                          {activeSlide.name}
                        </h2>
                        <p className="text-xs sm:text-sm text-white/80 max-w-xl line-clamp-2">
                          {activeSlide.description}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                          {branding.showPrizePools && (
                            <div className="text-lg sm:text-xl font-semibold tabular-nums text-amber-200">
                              {formatDealValue(activeSlide.totalPrizeValueUsd, branding.currencyCode)} pool
                            </div>
                          )}
                          <div className="flex items-center gap-3">
                            <a
                              href={`/c/${encodeURIComponent(activeSlide.slug)}`}
                              className="h-10 px-4 rounded-full border border-white/35 text-xs font-medium text-white inline-flex items-center hover:bg-white/15 transition-colors"
                            >
                              Details
                            </a>
                            {slideEntered ? (
                              <span className="h-10 px-4 rounded-full bg-emerald-600/90 text-xs font-semibold inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" /> Entered
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={activeSlide.status !== 'active' || isPoolAwaitingFunding(activeSlide) || enteringSlug === activeSlide.slug}
                                onClick={() => enterCampaign(activeSlide.slug)}
                                className="h-10 px-5 rounded-full bg-white text-stone-950 text-xs font-semibold hover:bg-stone-100 disabled:opacity-50 btn-press"
                              >
                                {enteringSlug === activeSlide.slug
                                  ? 'Entering…'
                                  : activeSlide.status !== 'active'
                                    ? 'Upcoming'
                                    : isPoolAwaitingFunding(activeSlide)
                                      ? 'Awaiting Pool'
                                      : 'Enter Now'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Prev / Next Arrows */}
                      {featuredPools.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setFeaturedIdx((p) => (p - 1 + featuredPools.length) % featuredPools.length)}
                            aria-label="Previous featured pool"
                            className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 text-white backdrop-blur-sm items-center justify-center transition-opacity btn-press"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setFeaturedIdx((p) => (p + 1) % featuredPools.length)}
                            aria-label="Next featured pool"
                            className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 text-white backdrop-blur-sm items-center justify-center transition-opacity btn-press"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </>
                      )}
                    </div>

                    {/* Slide Selector Dots */}
                    {featuredPools.length > 1 && (
                      <div className="bg-stone-950/90 px-6 py-3 flex items-center justify-center gap-2">
                        {featuredPools.map((fp, i) => (
                          <button
                            key={fp.id}
                            type="button"
                            onClick={() => setFeaturedIdx(i)}
                            aria-label={`Show ${fp.name}`}
                            className={`h-1.5 rounded-full transition-all ${
                              i === featuredIdx ? 'w-8 bg-white' : 'w-2 bg-white/35 hover:bg-white/60'
                            }`}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Clean Centered Proof Strip */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 max-w-4xl mx-auto pt-6 border-t border-stone-200 dark:border-stone-800">
                <div>
                  <div className="text-xs text-stone-500">Open Drops</div>
                  <div className="font-editorial text-2xl sm:text-3xl font-medium mt-1 tabular-nums">{campaigns.length}</div>
                </div>
                {branding.showPrizePools && (
                  <div>
                    <div className="text-xs text-stone-500">Reward Pool</div>
                    <div className="font-editorial text-2xl sm:text-3xl font-medium mt-1 tabular-nums">
                      {formatDealValue(totalPoolUsd, branding.currencyCode)}
                    </div>
                  </div>
                )}
                {branding.showEntryCounts && (
                  <div>
                    <div className="text-xs text-stone-500">Total Entries</div>
                    <div className="font-editorial text-2xl sm:text-3xl font-medium mt-1 tabular-nums">
                      {fmtNum(campaigns.reduce((sum, c) => sum + (c.entryCount || 0), 0))}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-xs text-stone-500">Winners Selected</div>
                  <div className="font-editorial text-2xl sm:text-3xl font-medium mt-1 tabular-nums">{winners.length}</div>
                </div>
              </div>
            </section>

            {/* 2. Live Winners Showcase Carousel (Marquee Strip) */}
            {branding.showWinnersCarousel && winners.length > 0 && (
              <section className="py-8 border-y border-stone-200 dark:border-stone-800 bg-white/50 dark:bg-[#0f1014]/60 space-y-5 overflow-hidden">
                <div className="max-w-6xl mx-auto px-4 sm:px-8 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Trophy className="w-4 h-4" style={{ color: branding.accentColor }} />
                    <span>Recent Winners</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('winners')}
                    className="text-xs font-medium underline underline-offset-4 hover:opacity-75 whitespace-nowrap"
                  >
                    View all winners
                  </button>
                </div>

                <div className="winner-marquee-container overflow-hidden">
                  <div className="winner-marquee-track gap-4 px-4">
                    {[...winners, ...winners].map((w, idx) => (
                      <button
                        key={`${w.id}_${idx}`}
                        type="button"
                        onClick={() => setTab('winners')}
                        className="w-72 shrink-0 text-left p-4 rounded-xl bg-white dark:bg-[#14161b] border border-stone-200/80 dark:border-stone-800 hover:border-stone-400 dark:hover:border-stone-600 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-stone-500">
                          <span className="font-medium text-emerald-700 dark:text-emerald-400">
                            {w.claimStatus === 'fulfilled' ? 'Delivered' : 'Verified'}
                          </span>
                          <span className="tabular-nums">{formatClosingDate(w.selectedAt)}</span>
                        </div>
                        <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {w.rewardTitle}
                        </div>
                        <div className="text-xs text-stone-500 truncate">
                          {w.displayName} · {w.region}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* 3. Hot Pools Horizontal Snap Carousel */}
            {branding.showHotPoolsCarousel && hotPools.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-8 py-12 space-y-6">
                <div className="flex items-end justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: branding.accentColor }}>
                      <Flame className="w-3.5 h-3.5" />
                      <span>Hot Pools</span>
                    </div>
                    <h2 className="font-editorial text-2xl sm:text-3xl font-medium tracking-tight">
                      High-momentum releases
                    </h2>
                  </div>
                  <div className="hidden sm:flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollHotTrack(-1)}
                      aria-label="Scroll hot pools left"
                      className="w-9 h-9 rounded-full border border-stone-300 dark:border-stone-700 flex items-center justify-center hover:bg-stone-100 dark:hover:bg-stone-800 btn-press"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollHotTrack(1)}
                      aria-label="Scroll hot pools right"
                      className="w-9 h-9 rounded-full border border-stone-300 dark:border-stone-700 flex items-center justify-center hover:bg-stone-100 dark:hover:bg-stone-800 btn-press"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div
                  ref={hotTrackRef}
                  className="carousel-track flex gap-5 overflow-x-auto scrollbar-none pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
                >
                  {hotPools.map((c, idx) => {
                    const entered = enteredCampaignIds.has(c.id);
                    const imgSrc = getCampaignImage(c.slug, c.category, idx);
                    return (
                      <article
                        key={`hot_${c.id}`}
                        className="carousel-slide w-[290px] sm:w-[320px] shrink-0 rounded-2xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 overflow-hidden flex flex-col justify-between card-lift"
                      >
                        <div>
                          <a href={`/c/${encodeURIComponent(c.slug)}`} className="block relative aspect-16/10 bg-stone-200 dark:bg-stone-900 overflow-hidden">
                            <img
                              src={imgSrc}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] text-white font-medium">
                              <span>{c.isEndingSoon ? 'Ending soon' : c.isTrending ? 'Hot' : 'Open'}</span>
                              {branding.showEntryCounts && (
                                <span className="tabular-nums">{fmtNum(c.entryCount)} entered</span>
                              )}
                            </div>
                          </a>
                          <div className="p-4 space-y-1">
                            <div className="flex items-center justify-between gap-2 text-[11px] text-stone-500 capitalize">
                              <span>{c.category.replace(/_/g, ' ')}</span>
                              {(c.payoutRail === 'fiat' || c.payoutRail === 'crypto') && (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                                  {c.payoutRail === 'crypto' ? <Wallet className="w-3 h-3" /> : <Banknote className="w-3 h-3" />}
                                  {c.payoutCurrency || (c.payoutRail === 'crypto' ? 'USDT' : 'USD')}
                                </span>
                              )}
                            </div>
                            <h3 className="font-semibold text-sm leading-snug line-clamp-1">
                              <a href={`/c/${encodeURIComponent(c.slug)}`} className="hover:underline underline-offset-4">
                                {c.name}
                              </a>
                            </h3>
                          </div>
                        </div>
                        <div className="px-4 pb-4 flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold tabular-nums" style={{ color: branding.accentColor }}>
                            {branding.showPrizePools
                              ? formatDealValue(c.totalPrizeValueUsd, branding.currencyCode)
                              : 'Open'}
                          </span>
                          {entered ? (
                            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Entered
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={c.status !== 'active' || isPoolAwaitingFunding(c) || enteringSlug === c.slug}
                              onClick={() => enterCampaign(c.slug)}
                              className="h-8 px-3.5 rounded-full text-white text-xs font-medium disabled:opacity-45 btn-press"
                              style={{ backgroundColor: branding.primaryColor }}
                            >
                              {enteringSlug === c.slug ? '…' : isPoolAwaitingFunding(c) ? 'Funding' : 'Enter'}
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Centered Inline View Switcher */}
            <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-2 flex justify-center">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-stone-200/70 dark:bg-stone-800/70 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setTab('explore')}
                  className="px-4 py-1.5 rounded-full bg-white dark:bg-[#111216] text-stone-900 dark:text-white shadow-sm"
                >
                  All Pools
                </button>
                <button
                  type="button"
                  onClick={() => setTab('winners')}
                  className="px-4 py-1.5 rounded-full text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                >
                  Winners ({winners.length})
                </button>
                {member && (
                  <>
                    <button
                      type="button"
                      onClick={() => setTab('entries')}
                      className="px-4 py-1.5 rounded-full text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                    >
                      My Access
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('rewards')}
                      className="px-4 py-1.5 rounded-full text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                    >
                      Rewards
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* 2. Campaign Discovery, Location Filter & Sort */}
            <section
              id="curated-drops"
              className="max-w-7xl mx-auto px-4 sm:px-8 py-14 border-t border-stone-200 dark:border-stone-800 space-y-8"
            >
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium" style={{ color: branding.accentColor }}>
                    Discover Opportunities
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl font-medium tracking-tight">
                    Open Drops &amp; Partner Offers
                  </h2>
                </div>

                {/* Search + Sort + Location Selector */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {branding.showLocationDiscovery && options.countries.length > 0 && (
                    <div className="relative flex items-center">
                      <MapPin className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 pointer-events-none" />
                      <select
                        value={locationCountryId}
                        onChange={(e) => setLocationCountryId(e.target.value)}
                        aria-label="Filter by country"
                        className="h-9 pl-8 pr-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs"
                      >
                        <option value="">All locations</option>
                        {options.countries.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {member?.countryId && branding.showLocationDiscovery && locationCountryId !== member.countryId && (
                    <button
                      type="button"
                      onClick={() => setLocationCountryId(member.countryId)}
                      className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 text-xs hover:bg-stone-100 dark:hover:bg-stone-800 whitespace-nowrap"
                    >
                      Near me
                    </button>
                  )}

                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="Sort campaigns"
                    className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="ending_soon">Ending soonest</option>
                    <option value="highest_value">Highest reward value</option>
                    <option value="popular">Most participants</option>
                    <option value="newest">Newest first</option>
                  </select>

                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search drops or prizes…"
                    className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs w-full sm:w-48 focus:outline-none focus:border-stone-600"
                  />
                </div>
              </div>

              {/* Smart Discovery Filter Tabs + Dynamic Categories */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
                  {([
                    ['all', 'All Drops'],
                    ['trending', 'Trending'],
                    ['new', 'New'],
                    ['ending_soon', 'Ending Soon'],
                    ['cash', 'Cash & Vouchers'],
                    ['physical', 'Physical Gifts'],
                    ['saved', `Saved${savedSlugs.length ? ` (${savedSlugs.length})` : ''}`],
                  ] as [SmartFilter, string][]).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSmartFilter(key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                        smartFilter === key
                          ? 'text-white border-transparent'
                          : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#111216] text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                      }`}
                      style={smartFilter === key ? { backgroundColor: branding.primaryColor } : undefined}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {categories.length > 2 && (
                  <div className="flex items-center gap-2 overflow-x-auto scrollbar-none text-xs text-stone-500">
                    <span className="shrink-0">Category:</span>
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`capitalize whitespace-nowrap shrink-0 transition-colors ${
                          categoryFilter === cat
                            ? 'text-stone-900 dark:text-white font-semibold underline underline-offset-4'
                            : 'hover:text-stone-900 dark:hover:text-white'
                        }`}
                      >
                        {cat === 'all' ? 'All' : cat.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {loadingCampaigns ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                  {[1, 2, 3].map((n) => (
                    <div key={n} className="space-y-4">
                      <div className="aspect-4/3 rounded-lg bg-stone-200/70 dark:bg-stone-800/50 animate-pulse" />
                      <div className="h-4 w-1/3 bg-stone-200/70 dark:bg-stone-800/50 rounded" />
                      <div className="h-5 w-3/4 bg-stone-200/70 dark:bg-stone-800/50 rounded" />
                    </div>
                  ))}
                </div>
              ) : visibleCampaigns.length === 0 ? (
                <div className="py-16 border-y border-stone-200 dark:border-stone-800 text-center space-y-3">
                  <p className="font-editorial text-xl">No matching releases right now</p>
                  <p className="text-sm text-stone-500">Try clearing your category, search, or location filters.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSmartFilter('all');
                      setCategoryFilter('all');
                      setLocationCountryId('');
                      setSearchQuery('');
                    }}
                    className="h-9 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                  {visibleCampaigns.map((c, idx) => {
                    const entered = enteredCampaignIds.has(c.id);
                    const saved = savedSlugs.includes(c.slug);
                    const isLive = c.status === 'active';
                    const imgSrc = getCampaignImage(c.slug, c.category, idx);
                    const staggerCls = `stagger-${Math.min(idx + 1, 6)}`;
                    const geoLabel = c.eligibilitySummary.isGlobal
                      ? 'Global'
                      : c.eligibilitySummary.allowedCountries.slice(0, 2).join(', ') +
                        (c.eligibilitySummary.allowedCountries.length > 2
                          ? ` +${c.eligibilitySummary.allowedCountries.length - 2}`
                          : '');

                    return (
                      <article key={c.id} className={`group card-lift animate-rise ${staggerCls} flex flex-col justify-between gap-4`}>
                        <div className="space-y-4">
                          <div className="relative aspect-4/3 rounded-lg overflow-hidden bg-stone-200 dark:bg-stone-900">
                            <a href={`/c/${encodeURIComponent(c.slug)}`} className="block w-full h-full">
                              <img
                                src={imgSrc}
                                alt={c.name}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                              />
                            </a>
                            <div className="absolute top-3 right-3 flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleSaveDrop(c.slug)}
                                aria-label={saved ? 'Remove saved drop' : 'Save drop'}
                                className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-sm flex items-center justify-center transition-colors btn-press"
                              >
                                <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-amber-400 text-amber-400' : ''}`} />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleShareCampaign(c)}
                                aria-label="Share campaign"
                                className="w-8 h-8 rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-sm flex items-center justify-center transition-colors btn-press"
                              >
                                <Share2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                              <span className="capitalize">{c.category.replace(/_/g, ' ')}</span>
                              <span aria-hidden="true">·</span>
                              <span>{isLive ? 'Open now' : 'Upcoming'}</span>
                              {c.isEndingSoon && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span style={{ color: branding.accentColor }} className="font-medium">Ending soon</span>
                                </>
                              )}
                              {branding.showEntryCounts && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="tabular-nums">{fmtNum(c.entryCount)} entered</span>
                                </>
                              )}
                            </div>

                            <h3 className="text-lg font-semibold tracking-tight leading-snug text-stone-900 dark:text-stone-50">
                              <a href={`/c/${encodeURIComponent(c.slug)}`} className="hover:underline underline-offset-4 decoration-1">
                                {c.name}
                              </a>
                            </h3>

                            <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed line-clamp-2">
                              {c.description}
                            </p>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] text-stone-500 tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                Closes {formatClosingDate(c.endsAt)}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3" />
                                {geoLabel}
                              </span>
                              {(c.payoutRail === 'fiat' || c.payoutRail === 'crypto') && (
                                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                                  {c.payoutRail === 'crypto' ? <Wallet className="w-3 h-3" /> : <Banknote className="w-3 h-3" />}
                                  {c.payoutRail === 'crypto'
                                    ? `${c.payoutCurrency || 'USDT'}${c.payoutNetwork ? ` · ${c.payoutNetwork}` : ''}`
                                    : `${c.payoutCurrency || 'USD'} Bank`}
                                </span>
                              )}
                              <span>Ages {c.eligibilitySummary.minAge}–{c.eligibilitySummary.maxAge}</span>
                              {c.drawPolicySummary && (
                                <span className="font-medium text-stone-700 dark:text-stone-300">
                                  {c.drawPolicySummary.winnerCount} winner{c.drawPolicySummary.winnerCount === 1 ? '' : 's'}
                                </span>
                              )}
                            </div>

                            {c.closeOnMaxEntries && c.maxEntries > 0 && (
                              <div className="pt-2 space-y-1">
                                <div className="flex items-center justify-between text-[11px] text-stone-500 tabular-nums">
                                  <span>
                                    {fmtNum(c.entryCount)} / {fmtNum(c.maxEntries)} spots
                                  </span>
                                  <span>
                                    {c.spotsRemaining === 0
                                      ? 'Pool full'
                                      : `${fmtNum(c.spotsRemaining ?? Math.max(0, c.maxEntries - c.entryCount))} left · auto-closes`}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-stone-200/80 dark:bg-stone-800 overflow-hidden">
                                  <div
                                    className="h-full rounded-full transition-all duration-500"
                                    style={{
                                      width: `${Math.min(100, c.fillPct ?? Math.round((c.entryCount / c.maxEntries) * 100))}%`,
                                      backgroundColor: branding.accentColor,
                                    }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3">
                          <div className="text-sm font-semibold tabular-nums" style={{ color: branding.accentColor }}>
                            {branding.showPrizePools
                              ? `${formatDealValue(c.totalPrizeValueUsd, branding.currencyCode)} pool`
                              : 'Free entry'}
                          </div>
                          <div className="flex items-center gap-3">
                            <a
                              href={`/c/${encodeURIComponent(c.slug)}`}
                              className="text-xs text-stone-500 hover:text-stone-900 dark:hover:text-white underline-offset-4 hover:underline"
                            >
                              Details
                            </a>
                            {entered ? (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Entered
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={!isLive || isPoolAwaitingFunding(c) || enteringSlug === c.slug}
                                onClick={() => enterCampaign(c.slug)}
                                className="h-9 px-4 rounded-md text-white text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-45 whitespace-nowrap btn-press"
                                style={{ backgroundColor: branding.primaryColor }}
                              >
                                {enteringSlug === c.slug
                                  ? 'Entering…'
                                  : !isLive
                                    ? 'Upcoming'
                                    : isPoolAwaitingFunding(c)
                                      ? 'Awaiting Pool'
                                      : 'Enter Free'}
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 3. Verified Recent Winners (Privacy-Safe Real Data Only) */}
            {branding.showRecentWinners && winners.length > 0 && (
              <section
                id="recent-winners"
                className="max-w-7xl mx-auto px-4 sm:px-8 py-14 border-t border-stone-200 dark:border-stone-800 space-y-8"
              >
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-medium" style={{ color: branding.accentColor }}>
                      Selection Ledger
                    </div>
                    <h2 className="font-editorial text-3xl font-medium tracking-tight">Recent Winners</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('winners')}
                    className="text-xs font-medium underline underline-offset-4 hover:opacity-75 self-start sm:self-auto"
                  >
                    Open Winners Gallery
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {winners.slice(0, 4).map((w) => (
                    <div
                      key={w.id}
                      className="p-5 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium capitalize">
                          <Award className="w-3.5 h-3.5" />
                          {w.claimStatus === 'fulfilled' ? 'Delivered' : 'Verified'}
                        </span>
                        <span className="tabular-nums">{formatClosingDate(w.selectedAt)}</span>
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">{w.rewardTitle}</div>
                        <div className="text-xs text-stone-500 mt-0.5 line-clamp-1">{w.campaignTitle}</div>
                      </div>
                      <div className="pt-2 border-t border-stone-100 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400">
                        {w.displayName} · {w.region}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 4. 6-Step Editorial How It Works */}
            {branding.showHowItWorks && (
              <section
                id="how-it-works"
                className="max-w-7xl mx-auto px-4 sm:px-8 py-16 border-t border-stone-200 dark:border-stone-800 space-y-10"
              >
                <div className="space-y-1.5 max-w-xl">
                  <div className="text-xs font-medium" style={{ color: branding.accentColor }}>
                    How It Works
                  </div>
                  <h2 className="font-editorial text-3xl sm:text-4xl font-medium tracking-tight">
                    From discovery to reward.
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-10 gap-y-8">
                  {[
                    { num: '01', title: 'Discover a release', body: 'Browse drops and partner offers filtered by category or region.' },
                    { num: '02', title: 'Check eligibility', body: 'Review age limits, geographic availability, closing date, and prize details.' },
                    { num: '03', title: 'Enter in one click', body: 'Join using your member profile.' },
                    { num: '04', title: 'Track your status', body: 'Follow entry references and closing dates in My Access.' },
                    { num: '05', title: 'Get notified', body: 'Updates appear inside your Notifications Center.' },
                    { num: '06', title: 'Claim your reward', body: 'Confirm claim details to arrange fulfillment.' },
                  ].map((item) => (
                    <div key={item.num} className="space-y-2">
                      <div className="text-xs font-mono tabular-nums" style={{ color: branding.accentColor }}>
                        {item.num}.
                      </div>
                      <h3 className="font-editorial text-xl font-medium tracking-tight">{item.title}</h3>
                      <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">{item.body}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* 5. Trust Highlights */}
            {branding.showTrustSection && (
              <section className="max-w-7xl mx-auto px-4 sm:px-8 py-14 border-t border-stone-200 dark:border-stone-800 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
                  <div className="space-y-2">
                    <Gift className="w-4 h-4" style={{ color: branding.accentColor }} />
                    <h3 className="font-semibold">Curated rewards</h3>
                    <p className="text-xs text-stone-500 leading-relaxed">
                      Hardware drops, vouchers, and partner privileges.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <ShieldCheck className="w-4 h-4" style={{ color: branding.accentColor }} />
                    <h3 className="font-semibold">Verified members</h3>
                    <p className="text-xs text-stone-500 leading-relaxed">
                      Account checks keep participation fair.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Award className="w-4 h-4" style={{ color: branding.accentColor }} />
                    <h3 className="font-semibold">Tracked fulfillment</h3>
                    <p className="text-xs text-stone-500 leading-relaxed">
                      Follow every claim from selection to delivery.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Lock className="w-4 h-4" style={{ color: branding.accentColor }} />
                    <h3 className="font-semibold">Account control</h3>
                    <p className="text-xs text-stone-500 leading-relaxed">
                      Export or remove your profile data anytime.
                    </p>
                  </div>
                </div>
                {branding.freeParticipationDisclosure && branding.freeParticipationDisclosure.trim() && (
                  <p className="text-xs text-stone-500 border-t border-stone-200/70 dark:border-stone-800/70 pt-5 leading-relaxed max-w-3xl">
                    {branding.freeParticipationDisclosure}
                  </p>
                )}
              </section>
            )}

            {/* 6. Interactive FAQ Accordion (Admin-Editable) */}
            {branding.showFaqSection && (branding.faqItems || []).length > 0 && (
              <section
                id="portal-faq"
                className="max-w-4xl mx-auto px-4 sm:px-8 py-14 border-t border-stone-200 dark:border-stone-800 space-y-6"
              >
                <div className="text-center space-y-1.5">
                  <div className="text-xs font-medium" style={{ color: branding.accentColor }}>Questions</div>
                  <h2 className="font-editorial text-3xl font-medium tracking-tight">Frequently Asked Questions</h2>
                </div>
                <div className="divide-y divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800">
                  {branding.faqItems.map((item) => {
                    const isOpen = openFaqId === item.id;
                    return (
                      <div key={item.id}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                          className="w-full py-4 flex items-center justify-between gap-4 text-left text-sm font-medium text-stone-900 dark:text-stone-100 hover:opacity-80"
                        >
                          <span>{item.question}</span>
                          <ChevronDown className={`w-4 h-4 shrink-0 text-stone-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {isOpen && (
                          <div className="pb-4 text-sm text-stone-600 dark:text-stone-400 leading-relaxed animate-fade-in">
                            {item.answer}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Dedicated Winners Gallery View */}
        {tab === 'winners' && (
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-12 space-y-10 animate-fade-in">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: branding.accentColor }}>
                <Trophy className="w-4 h-4" />
                <span>Winners Gallery</span>
              </div>
              <h1 className="font-editorial text-3xl sm:text-5xl font-medium tracking-tight">
                Members who won
              </h1>
              <p className="text-sm text-stone-500">
                Selected winners across recent pools and completed drops.
              </p>
              <div className="pt-2 flex justify-center">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-stone-200/70 dark:bg-stone-800/70 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setTab('explore')}
                    className="px-4 py-1.5 rounded-full text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                  >
                    All Pools
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('winners')}
                    className="px-4 py-1.5 rounded-full bg-white dark:bg-[#111216] text-stone-900 dark:text-white shadow-sm"
                  >
                    Winners ({winners.length})
                  </button>
                  {member && (
                    <button
                      type="button"
                      onClick={() => setTab('rewards')}
                      className="px-4 py-1.5 rounded-full text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white"
                    >
                      My Rewards
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4 max-w-2xl mx-auto text-center py-5 border-y border-stone-200 dark:border-stone-800">
              <div>
                <div className="text-xs text-stone-500">Selected</div>
                <div className="font-editorial text-2xl sm:text-3xl font-medium mt-0.5 tabular-nums">{winners.length}</div>
              </div>
              <div>
                <div className="text-xs text-stone-500">Delivered</div>
                <div className="font-editorial text-2xl sm:text-3xl font-medium mt-0.5 tabular-nums">
                  {winners.filter((w) => w.claimStatus === 'fulfilled').length}
                </div>
              </div>
              <div>
                <div className="text-xs text-stone-500">Verified</div>
                <div className="font-editorial text-2xl sm:text-3xl font-medium mt-0.5 tabular-nums">
                  {winners.filter((w) => w.claimStatus === 'verified').length}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {([
                ['all', 'All Winners'],
                ['fulfilled', 'Delivered'],
                ['verified', 'Verified'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setWinnerFilter(key)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                    winnerFilter === key
                      ? 'text-white border-transparent'
                      : 'border-stone-300 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800'
                  }`}
                  style={winnerFilter === key ? { backgroundColor: branding.primaryColor } : undefined}
                >
                  {label}
                </button>
              ))}
              <input
                type="search"
                value={winnerSearch}
                onChange={(e) => setWinnerSearch(e.target.value)}
                placeholder="Search winner, prize, or region…"
                className="h-8 px-3.5 rounded-full border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-xs w-60 focus:outline-none focus:border-stone-500"
              />
            </div>

            {visibleWinners.length === 0 ? (
              <div className="py-16 text-center border-y border-stone-200 dark:border-stone-800 space-y-2">
                <Award className="w-6 h-6 mx-auto text-stone-400" />
                <p className="font-editorial text-xl">No winners match this filter yet</p>
                <p className="text-xs text-stone-500">Check back after upcoming pool draws complete.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {visibleWinners.map((w, idx) => (
                  <article
                    key={w.id}
                    className="rounded-2xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 overflow-hidden flex flex-col justify-between card-lift"
                  >
                    <div>
                      <div className="relative aspect-16/9 bg-stone-200 dark:bg-stone-900 overflow-hidden">
                        <img
                          src={getCampaignImage(w.campaignSlug, w.campaignCategory || 'Giveaway', idx)}
                          alt={w.rewardTitle}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-xs text-white">
                          <span className="font-medium inline-flex items-center gap-1">
                            <Award className="w-3.5 h-3.5 text-amber-300" />
                            {w.claimStatus === 'fulfilled' ? 'Delivered' : 'Verified'}
                          </span>
                          <span className="tabular-nums">{formatClosingDate(w.selectedAt)}</span>
                        </div>
                      </div>
                      <div className="p-5 space-y-1.5">
                        <h2 className="font-semibold text-base text-stone-900 dark:text-stone-100">{w.rewardTitle}</h2>
                        <div className="text-xs text-stone-500">{w.campaignTitle}</div>
                      </div>
                    </div>
                    <div className="px-5 py-3.5 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-medium text-stone-900 dark:text-stone-100">{w.displayName}</span>
                        <span className="text-stone-400"> · {w.region}</span>
                      </div>
                      {w.rewardValueUsd && branding.showPrizePools ? (
                        <span className="font-semibold tabular-nums" style={{ color: branding.accentColor }}>
                          {formatDealValue(w.rewardValueUsd, branding.currencyCode)}
                        </span>
                      ) : w.campaignSlug ? (
                        <a
                          href={`/c/${encodeURIComponent(w.campaignSlug)}`}
                          className="underline underline-offset-4 text-stone-500 hover:text-stone-900 dark:hover:text-white"
                        >
                          Pool
                        </a>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Authenticated Personal Dashboard & My Participation */}
        {tab === 'entries' && member && (
          <div className="max-w-5xl mx-auto px-4 sm:px-8 py-10 space-y-8 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pb-6 border-b border-stone-200 dark:border-stone-800">
              <div className="space-y-1">
                <div className="text-xs text-stone-500">Personal Rewards Dashboard</div>
                <h1 className="font-editorial text-3xl font-medium tracking-tight">
                  Welcome back, {member.displayName || member.firstName}
                </h1>
              </div>
              {branding.enableReferrals && (
                <div className="flex items-center gap-3">
                  <div>
                    <div className="text-[11px] text-stone-500">Referral Code</div>
                    <div className="font-mono text-sm font-semibold">
                      {member.referralCodeOwned || `AXG-${member.id.slice(-6).toUpperCase()}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const code = member.referralCodeOwned || '';
                      if (!code) return;
                      navigator.clipboard?.writeText(`${window.location.origin}/?ref=${code}`);
                      setCopiedRef(true);
                      window.setTimeout(() => setCopiedRef(false), 2000);
                    }}
                    className="h-9 px-3 rounded-md border border-stone-300 dark:border-stone-700 text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    {copiedRef ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedRef ? 'Copied' : 'Copy Link'}
                  </button>
                </div>
              )}
            </div>

            {/* Profile Completion Meter */}
            {profileCompletionPct < 100 && (
              <div className="p-4 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">Profile completion</span>
                    <span className="tabular-nums font-semibold" style={{ color: branding.accentColor }}>{profileCompletionPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${profileCompletionPct}%`, backgroundColor: branding.accentColor }}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab(member.verificationStatus === 'unverified' ? 'security' : 'profile')}
                  className="h-9 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-xs font-medium whitespace-nowrap hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  Complete Profile
                </button>
              </div>
            )}

            {/* Personal KPI Strip */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                ['Active Entries', bundle?.entries.length || 0],
                ['Closing Soon', upcomingDeadlinesCount],
                ['Rewards Won', bundle?.rewards?.length || 0],
                ['Pending Claims', pendingVerificationRewards],
                ['Referrals', bundle?.referralsMade || 0],
              ].map(([label, value]) => (
                <div key={String(label)} className="p-4 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800">
                  <div className="text-[11px] text-stone-500">{label}</div>
                  <div className="font-editorial text-2xl sm:text-3xl mt-1 tabular-nums">{value}</div>
                </div>
              ))}
            </div>

            {/* Participation History Table */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">My Participation History</h2>
                <button
                  type="button"
                  onClick={() => setTab('explore')}
                  className="text-xs underline underline-offset-4 text-stone-500 hover:text-stone-900 dark:hover:text-white"
                >
                  Browse more drops
                </button>
              </div>

              {(bundle?.entries || []).length === 0 ? (
                <div className="py-12 border-y border-stone-200 dark:border-stone-800 text-center space-y-3">
                  <p className="font-editorial text-xl">No active participations yet</p>
                  <button
                    type="button"
                    onClick={() => setTab('explore')}
                    className="h-10 px-5 rounded-md text-white text-sm font-medium"
                    style={{ backgroundColor: branding.primaryColor }}
                  >
                    Explore Open Drops
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800">
                  {bundle!.entries.map((e) => {
                    const st = selectionStatusLabel(e.selectionStatus || 'participating');
                    return (
                      <div key={e.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <a
                            href={e.campaignSlug ? `/c/${encodeURIComponent(e.campaignSlug)}` : '#'}
                            className="text-sm font-semibold hover:underline underline-offset-4"
                          >
                            {e.campaignName}
                          </a>
                          <div className="text-xs text-stone-500 mt-0.5 tabular-nums flex flex-wrap gap-x-2">
                            <span>Ref: <code className="font-mono">{e.entryReference || e.id}</code></span>
                            <span aria-hidden="true">·</span>
                            <span>Entered {new Date(e.enteredAt).toLocaleDateString()}</span>
                            {e.campaignEndsAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Closes {formatClosingDate(e.campaignEndsAt)}</span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span className={`font-semibold ${st.className}`}>{st.label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Dedicated My Rewards Centre */}
        {tab === 'rewards' && member && (
          <div className="max-w-4xl mx-auto px-4 sm:px-8 py-10 space-y-8 animate-fade-in">
            <div className="pb-4 border-b border-stone-200 dark:border-stone-800">
              <h1 className="font-editorial text-3xl font-medium tracking-tight">My Rewards</h1>
              <p className="text-sm text-stone-500 mt-1">
                Selected prizes, claim status, and fulfillment history.
              </p>
            </div>

            {(bundle?.rewards || []).length === 0 ? (
              <div className="py-16 border-y border-stone-200 dark:border-stone-800 text-center space-y-3">
                <Gift className="w-6 h-6 mx-auto text-stone-400" />
                <p className="font-editorial text-xl">No rewards won yet</p>
                <p className="text-xs text-stone-500 max-w-sm mx-auto">
                  Keep tracking your active entries in My Access. Whenever you are selected in a draw, your reward claim card will appear here.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('explore')}
                  className="h-10 px-5 rounded-md text-white text-sm font-medium"
                  style={{ backgroundColor: branding.primaryColor }}
                >
                  Discover Drops
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {bundle!.rewards.map((r) => (
                  <div
                    key={r.id}
                    className="p-6 rounded-xl bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-[11px] uppercase tracking-wider text-stone-500">{r.sponsorName}</div>
                        <h3 className="font-editorial text-xl font-medium mt-0.5">{r.rewardTitle}</h3>
                        <div className="text-xs text-stone-500 mt-0.5">{r.campaignName}</div>
                      </div>
                      {r.valueUsd !== null && branding.showPrizePools && (
                        <div className="text-sm font-semibold tabular-nums" style={{ color: branding.accentColor }}>
                          {formatDealValue(r.valueUsd, branding.currencyCode)}
                        </div>
                      )}
                    </div>
                    <div className="pt-3 border-t border-stone-100 dark:border-stone-800 space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-stone-500">Fulfillment status</span>
                        <span className={`font-semibold capitalize ${r.claimStatus === 'fulfilled' || r.payoutStatus === 'success' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                          {r.claimStatus === 'fulfilled' || r.payoutStatus === 'success'
                            ? 'Delivered (Confirmed)'
                            : r.claimStatus === 'verified'
                              ? 'Processing fulfillment'
                              : 'Pending verification'}
                        </span>
                      </div>
                      {(r.payoutRail === 'fiat' || r.payoutRail === 'crypto') && (
                        <>
                          <div className="flex justify-between items-center">
                            <span className="text-stone-500">Payout rail</span>
                            <span className="font-medium inline-flex items-center gap-1">
                              {r.payoutRail === 'crypto' ? <Wallet className="w-3.5 h-3.5 text-indigo-500" /> : <Banknote className="w-3.5 h-3.5 text-emerald-600" />}
                              <span>
                                {r.payoutAmount != null ? `${fmtNum(r.payoutAmount)} ` : ''}
                                {r.payoutCurrency || (r.payoutRail === 'crypto' ? 'USDT' : 'USD')}
                                {r.payoutRail === 'crypto' && r.payoutNetwork ? ` (${r.payoutNetwork})` : ''}
                              </span>
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-stone-500">Payout status</span>
                            <span className={`font-semibold ${
                              r.payoutStatus === 'success'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : r.payoutStatus === 'failed' || r.payoutStatus === 'cancelled'
                                  ? 'text-red-600 dark:text-red-400'
                                  : r.payoutStatus === 'processing'
                                    ? 'text-sky-700 dark:text-sky-400'
                                    : 'text-amber-700 dark:text-amber-400'
                            }`}>
                              {r.payoutStatus === 'success'
                                ? 'Paid (Confirmed)'
                                : r.payoutStatus === 'processing'
                                  ? 'Processing'
                                  : r.payoutStatus === 'awaiting_approval'
                                    ? 'Awaiting approval'
                                    : r.payoutStatus === 'awaiting_destination'
                                      ? 'Awaiting destination'
                                      : r.payoutStatus === 'failed'
                                        ? 'Failed'
                                        : r.payoutStatus === 'cancelled'
                                          ? 'Cancelled'
                                          : 'Pending'}
                            </span>
                          </div>
                        </>
                      )}
                      <p className="text-stone-500 leading-relaxed pt-1">{r.claimInstructions}</p>
                    </div>
                    {r.payoutStatus === 'awaiting_destination' && (
                      <button
                        type="button"
                        onClick={() => setTab('security')}
                        className="w-full h-9 rounded-md text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                        style={{ backgroundColor: branding.accentColor }}
                      >
                        {r.payoutRail === 'crypto' ? <Wallet className="w-3.5 h-3.5" /> : <Banknote className="w-3.5 h-3.5" />}
                        <span>Add {r.payoutRail === 'crypto' ? 'Crypto Wallet' : 'Bank Account'}</span>
                      </button>
                    )}
                    {r.claimStatus !== 'fulfilled' && r.payoutStatus !== 'awaiting_destination' && r.verificationRequired && (
                      <button
                        type="button"
                        onClick={() => setTab('security')}
                        className="w-full h-9 rounded-md text-white text-xs font-medium"
                        style={{ backgroundColor: branding.primaryColor }}
                      >
                        Complete Verification
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'profile' && member && (
          <form onSubmit={handleSaveProfile} className="max-w-3xl mx-auto px-4 sm:px-8 py-12 space-y-8 animate-fade-in">
            <div className="pb-4 border-b border-stone-200 dark:border-stone-800">
              <h1 className="font-editorial text-3xl font-medium tracking-tight">Your Profile</h1>
              <p className="text-sm text-stone-500 mt-1">Keep your details current for accurate drop eligibility.</p>
            </div>

            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Display Name</span>
                  <input
                    value={profileForm.displayName}
                    onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                  />
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Phone Number</span>
                  <input
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Occupation</span>
                  <input
                    value={profileForm.occupation}
                    onChange={(e) => setProfileForm({ ...profileForm, occupation: e.target.value })}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                  />
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Preferred Updates</span>
                  <select
                    value={profileForm.preferredChannel}
                    onChange={(e) => setProfileForm({ ...profileForm, preferredChannel: e.target.value })}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                  >
                    <option value="email">Email</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="sms">SMS</option>
                    <option value="push">Push notification</option>
                  </select>
                </label>
              </div>
              <div className={`grid grid-cols-1 gap-4 ${filteredLocalities.length > 0 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Country</span>
                  <select
                    value={profileForm.countryId}
                    onChange={(e) => setProfileForm({ ...profileForm, countryId: e.target.value, admin1Id: '', cityId: '', localityId: '' })}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                  >
                    {options.countries.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">State / Region</span>
                  <select
                    value={profileForm.admin1Id}
                    onChange={(e) => setProfileForm({ ...profileForm, admin1Id: e.target.value, cityId: '', localityId: '' })}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                  >
                    {filteredAdmin1.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-stone-600 dark:text-stone-300">LGA / City</span>
                  <select
                    value={profileForm.cityId}
                    onChange={(e) => setProfileForm({ ...profileForm, cityId: e.target.value, localityId: '' })}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                  >
                    {filteredCities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </label>
                {filteredLocalities.length > 0 && (
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-stone-600 dark:text-stone-300">Ward / Community</span>
                    <select
                      value={profileForm.localityId}
                      onChange={(e) => setProfileForm({ ...profileForm, localityId: e.target.value })}
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      <option value="">Select community…</option>
                      {filteredLocalities.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                    </select>
                  </label>
                )}
              </div>
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-stone-600 dark:text-stone-300">About You</span>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={profileForm.bio}
                  onChange={(e) => setProfileForm({ ...profileForm, bio: e.target.value })}
                  className="w-full p-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm resize-none"
                />
              </label>

              <div className="space-y-2">
                <div className="text-xs font-medium text-stone-600 dark:text-stone-300">Interests</div>
                <div className="flex flex-wrap gap-2">
                  {options.interests.map((item) => {
                    const active = profileForm.interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setProfileForm((p) => ({
                            ...p,
                            interests: active ? p.interests.filter((x) => x !== item) : [...p.interests, item].slice(0, 12),
                          }))
                        }
                        className="px-3 py-1.5 rounded-md border text-xs transition-colors"
                        style={
                          active
                            ? { backgroundColor: branding.primaryColor, borderColor: branding.primaryColor, color: '#fff' }
                            : undefined
                        }
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium text-stone-600 dark:text-stone-300">Member Goals</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MEMBER_GOAL_OPTIONS.map((goal) => {
                    const active = profileForm.goals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() =>
                          setProfileForm((p) => ({
                            ...p,
                            goals: active ? p.goals.filter((x) => x !== goal) : [...p.goals, goal].slice(0, 6),
                          }))
                        }
                        className="px-3 py-2 rounded-md border text-left text-xs transition-colors"
                        style={active ? { borderColor: branding.accentColor, fontWeight: 500 } : undefined}
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="h-11 px-6 rounded-md text-white text-sm font-medium disabled:opacity-50"
                style={{ backgroundColor: branding.primaryColor }}
              >
                {savingProfile ? 'Saving…' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}

        {tab === 'security' && member && (
          <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12 space-y-10 animate-fade-in">
            <div className="pb-4 border-b border-stone-200 dark:border-stone-800">
              <h1 className="font-editorial text-3xl font-medium tracking-tight">Verification &amp; Security</h1>
              <p className="text-sm text-stone-500 mt-1">Manage identity verification and account security.</p>
            </div>

            <div className="space-y-4 pb-8 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-start gap-3">
                <TruemoiIcon size={28} variant="tile" label="Truemoi Identity" className="mt-0.5" />
                <div className="space-y-1">
                  <h2 className="text-sm font-semibold">Truemoi Identity Link</h2>
                  <p className="text-xs text-stone-500">
                    {member.truemoiLinked ? 'Connected' : 'Not connected yet'} · Status:{' '}
                    <span className="capitalize text-stone-800 dark:text-stone-200">
                      {(truemoiVerif?.truemoiVerificationStatus || member.truemoiVerificationStatus || member.verificationStatus).replace(/_/g, ' ')}
                    </span>
                    {typeof (truemoiVerif?.truemoiEffectiveTier ?? member.truemoiEffectiveTier ?? member.truemoiVerificationTier) === 'number' && (
                      <>
                        {' '}· Effective Tier:{' '}
                        <span className="text-stone-800 dark:text-stone-200 tabular-nums font-medium">
                          Tier {truemoiVerif?.truemoiEffectiveTier ?? member.truemoiEffectiveTier ?? member.truemoiVerificationTier}
                        </span>
                      </>
                    )}
                    {(truemoiVerif?.countryVerified || member.truemoiCountryVerified) && (truemoiVerif?.verifiedCountry || member.truemoiVerifiedCountry) && (
                      <>
                        {' '}· Verified Country:{' '}
                        <span className="text-stone-800 dark:text-stone-200 font-medium">
                          {truemoiVerif?.verifiedCountry || member.truemoiVerifiedCountry}
                        </span>
                      </>
                    )}
                  </p>
                  {(truemoiVerif?.verifiedContacts || member.truemoiVerifiedContacts) && (
                    <p className="text-[11px] text-stone-500">
                      Verified contacts:{' '}
                      <span className={(truemoiVerif?.verifiedContacts?.email ?? member.truemoiVerifiedContacts?.email) ? 'text-emerald-700 dark:text-emerald-400 font-medium' : ''}>
                        Email {(truemoiVerif?.verifiedContacts?.email ?? member.truemoiVerifiedContacts?.email) ? 'verified' : 'pending'}
                      </span>
                      {' · '}
                      <span className={(truemoiVerif?.verifiedContacts?.phone ?? member.truemoiVerifiedContacts?.phone) ? 'text-emerald-700 dark:text-emerald-400 font-medium' : ''}>
                        Phone {(truemoiVerif?.verifiedContacts?.phone ?? member.truemoiVerifiedContacts?.phone) ? 'verified' : 'pending'}
                      </span>
                    </p>
                  )}
                </div>
              </div>
              {(truemoiVerif?.requiresReverification || member.truemoiRequiresReverification) && (
                <div className="p-3 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 text-xs text-amber-800 dark:text-amber-300">
                  <span className="font-semibold">Re-verification required.</span>{' '}
                  {(truemoiVerif?.inGracePeriod || member.truemoiInGracePeriod) && (truemoiVerif?.graceUntil || member.truemoiGraceUntil)
                    ? `Grace period active until ${new Date((truemoiVerif?.graceUntil || member.truemoiGraceUntil)!).toLocaleDateString()}. Complete updated steps on Truemoi to keep full tier access.`
                    : 'Please complete your updated verification check on Truemoi to restore full giveaway & payout eligibility.'}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {!member.truemoiLinked && truemoiStatus?.configured && (
                  <TruemoiButton
                    variant="verify"
                    theme="dark"
                    size="sm"
                    borderRadius={6}
                    loading={linkingTruemoi}
                    loadingLabel="Connecting…"
                    label="Connect Truemoi Account"
                    onClick={handleLinkFromSecurity}
                  />
                )}
                {safeExternalUrl(truemoiVerif?.portalVerificationUrl) && (
                  <a
                    href={safeExternalUrl(truemoiVerif?.portalVerificationUrl)!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-xs sm:text-sm font-medium inline-flex items-center gap-2"
                  >
                    <span>Complete KYC on Truemoi</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                {safeExternalUrl(truemoiVerif?.verificationWidgetUrl) &&
                  safeExternalUrl(truemoiVerif?.verificationWidgetUrl) !== safeExternalUrl(truemoiVerif?.portalVerificationUrl) && (
                    <a
                      href={safeExternalUrl(truemoiVerif?.verificationWidgetUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-10 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-xs sm:text-sm font-medium inline-flex items-center gap-2"
                    >
                      <span>Open Verification Widget</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                <button
                  type="button"
                  disabled={syncingTruemoi}
                  onClick={handleSyncTruemoi}
                  className="h-10 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-xs sm:text-sm font-medium inline-flex items-center gap-2 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingTruemoi ? 'animate-spin' : ''}`} />
                  <span>Sync Status</span>
                </button>
              </div>
            </div>

            {/* Payout Destination Setup (Fiat Bank / Crypto Wallet via OpenPay) */}
            <form onSubmit={handleSavePayoutAccount} className="space-y-4 pb-8 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  {payoutForm.preferredRail === 'crypto' ? (
                    <Wallet className="w-5 h-5 mt-0.5 shrink-0" style={{ color: branding.accentColor }} />
                  ) : (
                    <Banknote className="w-5 h-5 mt-0.5 shrink-0" style={{ color: branding.accentColor }} />
                  )}
                  <div>
                    <h2 className="text-sm font-semibold">Winner Payout Destination</h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Add a bank account or crypto wallet to receive cash and digital reward payouts when selected.
                    </p>
                  </div>
                </div>
              </div>

              {member.payoutAccount && (
                <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/60 text-xs space-y-1">
                  <div className="font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Saved payout method ({member.payoutAccount.preferredRail === 'crypto' ? 'Crypto Wallet' : 'Fiat Bank'})</span>
                  </div>
                  <div className="text-emerald-700/90 dark:text-emerald-400 tabular-nums">
                    {member.payoutAccount.bankMasked && (
                      <span>Bank: {member.payoutAccount.bankName || member.payoutAccount.bankCode} · {member.payoutAccount.bankMasked} ({member.payoutAccount.fiatCurrency})</span>
                    )}
                    {member.payoutAccount.bankMasked && member.payoutAccount.walletMasked && <span> · </span>}
                    {member.payoutAccount.walletMasked && (
                      <span>Wallet: {member.payoutAccount.cryptoAsset} ({member.payoutAccount.cryptoNetwork}) · {member.payoutAccount.walletMasked}</span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {payoutOptions.enabledRails.includes('fiat') && (
                  <button
                    type="button"
                    onClick={() => setPayoutForm((p) => ({ ...p, preferredRail: 'fiat' }))}
                    className={`h-9 px-4 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      payoutForm.preferredRail === 'fiat'
                        ? 'text-white border-transparent'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                    style={payoutForm.preferredRail === 'fiat' ? { backgroundColor: branding.primaryColor } : undefined}
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>Bank Account (Fiat)</span>
                  </button>
                )}
                {payoutOptions.enabledRails.includes('crypto') && (
                  <button
                    type="button"
                    onClick={() => setPayoutForm((p) => ({ ...p, preferredRail: 'crypto' }))}
                    className={`h-9 px-4 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      payoutForm.preferredRail === 'crypto'
                        ? 'text-white border-transparent'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                    style={payoutForm.preferredRail === 'crypto' ? { backgroundColor: branding.primaryColor } : undefined}
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Crypto Wallet</span>
                  </button>
                )}
              </div>

              {payoutForm.preferredRail === 'fiat' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-xs text-stone-500">Currency</span>
                    <select
                      value={payoutForm.fiatCurrency}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, fiatCurrency: e.target.value }))}
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      {payoutOptions.fiatCurrencies.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs text-stone-500">Bank Name</span>
                    <input
                      value={payoutForm.bankName}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, bankName: e.target.value }))}
                      placeholder="e.g., GTBank / Chase / Barclays"
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs text-stone-500">Bank / Routing Code</span>
                    <input
                      required
                      value={payoutForm.bankCode}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, bankCode: e.target.value }))}
                      placeholder="e.g., 058 or 021000021"
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs text-stone-500">Account Number</span>
                    <input
                      required
                      value={payoutForm.accountNumber}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, accountNumber: e.target.value }))}
                      placeholder={member.payoutAccount?.bankMasked ? `Replace (${member.payoutAccount.bankMasked})` : 'Enter account number'}
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 block sm:col-span-2">
                    <span className="text-xs text-stone-500">Account Holder Name</span>
                    <input
                      value={payoutForm.accountName}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, accountName: e.target.value }))}
                      placeholder="Full name matching your bank account"
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    />
                  </label>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 block">
                    <span className="text-xs text-stone-500">Asset</span>
                    <select
                      value={payoutForm.cryptoAsset}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, cryptoAsset: e.target.value }))}
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      {payoutOptions.cryptoAssets.map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs text-stone-500">Network</span>
                    <select
                      value={payoutForm.cryptoNetwork}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, cryptoNetwork: e.target.value }))}
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                    >
                      {payoutOptions.cryptoNetworks.map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block sm:col-span-2">
                    <span className="text-xs text-stone-500">Wallet Address</span>
                    <input
                      required
                      value={payoutForm.walletAddress}
                      onChange={(e) => setPayoutForm((p) => ({ ...p, walletAddress: e.target.value }))}
                      placeholder={
                        member.payoutAccount?.walletMasked
                          ? `Replace (${member.payoutAccount.walletMasked})`
                          : `Enter your ${payoutForm.cryptoNetwork} wallet address`
                      }
                      className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm font-mono"
                    />
                  </label>
                </div>
              )}

              <button
                type="submit"
                disabled={savingPayout}
                className="h-10 px-5 rounded-md text-white text-sm font-medium disabled:opacity-50"
                style={{ backgroundColor: branding.primaryColor }}
              >
                {savingPayout ? 'Saving…' : 'Save Payout Destination'}
              </button>
            </form>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-stone-500" />
                <h2 className="text-sm font-semibold">{member.hasPassword ? 'Change Password' : 'Set a Password'}</h2>
              </div>
              {member.hasPassword && (
                <input
                  type="password"
                  required
                  value={pwForm.currentPassword}
                  onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                  placeholder="Current password"
                  className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.newPassword}
                  onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                  placeholder="New password (8+ chars)"
                  className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={pwForm.confirmPassword}
                  onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                  placeholder="Confirm new password"
                  className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#111216] text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingPw}
                className="h-10 px-5 rounded-md text-white text-sm font-medium disabled:opacity-50"
                style={{ backgroundColor: branding.primaryColor }}
              >
                {savingPw ? 'Updating…' : 'Update Password'}
              </button>
            </form>
          </div>
        )}

        {tab === 'privacy' && member && (
          <div className="max-w-3xl mx-auto px-4 sm:px-8 py-12 space-y-10 animate-fade-in">
            <div className="pb-4 border-b border-stone-200 dark:border-stone-800">
              <h1 className="font-editorial text-3xl font-medium tracking-tight">Privacy &amp; Data</h1>
              <p className="text-sm text-stone-500 mt-1">Manage your communication consent, archive exports, and account deletion.</p>
            </div>

            <div className="space-y-6 pb-8 border-b border-stone-200 dark:border-stone-800">
              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Drop alerts &amp; partner offers</div>
                  <div className="text-xs text-stone-500 mt-0.5">Receive invitations to private releases and winner updates.</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(member.marketingConsent)}
                  onChange={(e) => handleConsentToggle('marketingConsent', e.target.checked)}
                  className="w-4 h-4 mt-1 accent-stone-900"
                />
              </label>
              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Personalized recommendations</div>
                  <div className="text-xs text-stone-500 mt-0.5">Allow your region and interests to tailor featured drops.</div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(member.analyticsConsent)}
                  onChange={(e) => handleConsentToggle('analyticsConsent', e.target.checked)}
                  className="w-4 h-4 mt-1 accent-stone-900"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-8 border-b border-stone-200 dark:border-stone-800">
              <div>
                <div className="text-sm font-semibold">Download your data</div>
                <div className="text-xs text-stone-500 mt-0.5">Export your profile, entries, and consent record as JSON.</div>
              </div>
              <button
                type="button"
                onClick={handleExportData}
                className="h-10 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Download JSON</span>
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <div className="text-sm font-semibold text-red-700 dark:text-red-400">Delete account</div>
                <div className="text-xs text-stone-500 mt-0.5">Permanently removes your personal details and signs you out.</div>
              </div>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="h-10 px-4 rounded-md border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-sm font-medium inline-flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete My Account</span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={handleDeleteAccount}
                    className="h-10 px-4 rounded-md bg-red-600 hover:bg-red-700 text-white text-sm font-medium disabled:opacity-50"
                  >
                    {deleting ? 'Deleting…' : 'Confirm Deletion'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="h-10 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-sm font-medium"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Quiet Editorial Whitelabel Footer — ZERO admin links */}
      <footer className={`border-t border-stone-200 dark:border-stone-800 py-10 ${member ? 'pb-24 md:pb-10' : ''}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-stone-500">
          <div className="space-y-1.5">
            <BrandMark size="sm" className="-ml-3" />
            <div>{branding.footerText}</div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <PWAInstallButton variant="header" />
            {branding.supportEmail && (
              <a href={`mailto:${branding.supportEmail}`} className="hover:text-stone-900 dark:hover:text-white">
                {branding.supportEmail}
              </a>
            )}
            {safeExternalUrl(branding.termsUrl) && (
              <a href={safeExternalUrl(branding.termsUrl)!} target="_blank" rel="noopener noreferrer" className="hover:text-stone-900 dark:hover:text-white">
                Terms
              </a>
            )}
            {safeExternalUrl(branding.privacyUrl) && (
              <a href={safeExternalUrl(branding.privacyUrl)!} target="_blank" rel="noopener noreferrer" className="hover:text-stone-900 dark:hover:text-white">
                Privacy
              </a>
            )}
            {safeExternalUrl(branding.socialLinks?.website) && (
              <a href={safeExternalUrl(branding.socialLinks?.website)!} target="_blank" rel="noopener noreferrer" className="hover:text-stone-900 dark:hover:text-white">
                Website
              </a>
            )}
            {safeExternalUrl(branding.socialLinks?.instagram) && (
              <a href={safeExternalUrl(branding.socialLinks?.instagram)!} target="_blank" rel="noopener noreferrer" className="hover:text-stone-900 dark:hover:text-white">
                Instagram
              </a>
            )}
            <span>© {new Date().getFullYear()} {branding.legalCompanyName}</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Thumb Navigation when signed in */}
      {member && (
        <nav
          aria-label="Member navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-stone-200 dark:border-stone-800 bg-[#FAF9F6]/95 dark:bg-[#0B0C0F]/95 backdrop-blur-md pb-safe"
        >
          <div className="grid grid-cols-5 h-14">
            {([
              ['explore', 'Drops', Compass],
              ['winners', 'Winners', Trophy],
              ['entries', 'Access', Ticket],
              ['rewards', 'Rewards', Gift],
              ['profile', 'Profile', UserIcon],
            ] as [PortalTab, string, React.ComponentType<{ className?: string }>][]).map(([id, label, Icon]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors btn-press"
                  style={active ? { color: branding.accentColor } : undefined}
                >
                  <Icon className={`w-4 h-4 ${active ? '' : 'text-stone-400'}`} />
                  <span className={active ? '' : 'text-stone-500'}>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      <UserAuthModal
        open={authOpen}
        initialMode={authMode}
        existingMember={member}
        options={options}
        truemoiStatus={truemoiStatus}
        onClose={() => { setAuthOpen(false); setPendingEnterSlug(null); }}
        onAuthenticated={handleAuthenticated}
      />

      {/* Pre-Entry Payout Credentials Modal (Fiat Bank / Crypto Wallet) */}
      {payoutModalCamp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4" onClick={() => setPayoutModalCamp(null)}>
          <form
            onSubmit={handleSavePayoutAndEnter}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-[#111216] border border-stone-200 dark:border-stone-800 rounded-2xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5">
                {payoutModalCamp.rail === 'crypto' ? (
                  <Wallet className="w-5 h-5 mt-0.5 shrink-0" style={{ color: branding.accentColor }} />
                ) : (
                  <Banknote className="w-5 h-5 mt-0.5 shrink-0" style={{ color: branding.accentColor }} />
                )}
                <div>
                  <h2 className="font-editorial text-xl font-medium">
                    {payoutModalCamp.rail === 'crypto' ? 'Add Crypto Wallet to Join' : 'Add Bank Details to Join'}
                  </h2>
                  <p className="text-xs text-stone-500 mt-0.5">
                    This funded pool credits winners automatically when the poll closes. Provide your{' '}
                    {payoutModalCamp.rail === 'crypto'
                      ? `${payoutModalCamp.currency} (${payoutModalCamp.network || 'TRC20'}) wallet`
                      : `${payoutModalCamp.currency} bank account`}{' '}
                    to complete entry.
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setPayoutModalCamp(null)} aria-label="Close modal">
                <X className="w-4 h-4 text-stone-400" />
              </button>
            </div>

            {payoutModalCamp.rail === 'fiat' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 block">
                  <span className="text-stone-500">Currency</span>
                  <select
                    value={payoutForm.fiatCurrency}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, fiatCurrency: e.target.value }))}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0B0C0F] text-sm"
                  >
                    {payoutOptions.fiatCurrencies.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-stone-500">Bank Name</span>
                  <input
                    required
                    value={payoutForm.bankName}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, bankName: e.target.value }))}
                    placeholder="e.g. GTBank / Chase"
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-stone-500">Bank / Routing Code</span>
                  <input
                    required
                    value={payoutForm.bankCode}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, bankCode: e.target.value }))}
                    placeholder="e.g. 058"
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-stone-500">Account Number</span>
                  <input
                    required
                    value={payoutForm.accountNumber}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, accountNumber: e.target.value }))}
                    placeholder="Account number"
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm tabular-nums"
                  />
                </label>
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-stone-500">Account Holder Name</span>
                  <input
                    required
                    value={payoutForm.accountName}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, accountName: e.target.value }))}
                    placeholder="Full name on account"
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
                  />
                </label>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1 block">
                  <span className="text-stone-500">Asset</span>
                  <select
                    value={payoutForm.cryptoAsset}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, cryptoAsset: e.target.value }))}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0B0C0F] text-sm"
                  >
                    {payoutOptions.cryptoAssets.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-stone-500">Network</span>
                  <select
                    value={payoutForm.cryptoNetwork}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, cryptoNetwork: e.target.value }))}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0B0C0F] text-sm"
                  >
                    {payoutOptions.cryptoNetworks.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-stone-500">Wallet Address</span>
                  <input
                    required
                    value={payoutForm.walletAddress}
                    onChange={(e) => setPayoutForm((p) => ({ ...p, walletAddress: e.target.value }))}
                    placeholder={`Enter your ${payoutForm.cryptoNetwork || payoutModalCamp.network || 'TRC20'} wallet address`}
                    className="w-full h-10 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-transparent text-sm font-mono"
                  />
                </label>
              </div>
            )}

            <button
              type="submit"
              disabled={savingPayout}
              className="w-full h-11 rounded-md text-white text-sm font-medium disabled:opacity-50 btn-press"
              style={{ backgroundColor: branding.primaryColor }}
            >
              {savingPayout ? 'Saving & Joining…' : 'Save & Join Pool'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
