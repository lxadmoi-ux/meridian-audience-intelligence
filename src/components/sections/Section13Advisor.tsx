import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  FileSearch,
  KeyRound,
  Loader2,
  Megaphone,
  MessageSquareText,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type { BrandCompany, CompanyEntity } from '../../types/brand';
import type { AiByokPolicy } from '../../types/platform';
import {
  AdvisorMode,
  AdvisorProposal,
  AdvisorResponse,
  requestBrandAdvice,
  verifyUserGeminiKey,
} from '../../utils/api';

interface Props {
  brand: BrandCompany;
  company?: CompanyEntity | null;
  onChange: (updated: BrandCompany) => void;
  userGeminiKey: string;
  onUserGeminiKeyChange: (key: string) => void;
  aiPolicy: AiByokPolicy;
  serverAiAvailable: boolean;
}

const MODES: {
  id: AdvisorMode;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'positioning',
    label: 'Positioning critique',
    desc: 'Stress-test differentiation against competitors and sharpen value.',
    icon: Target,
  },
  {
    id: 'messaging',
    label: 'Tagline & messaging',
    desc: 'Generate tagline and welcome sentence options tuned to your tone.',
    icon: Megaphone,
  },
  {
    id: 'pitch',
    label: 'Pitch refiner',
    desc: 'Tighten your 30-second pitch for conversational clarity.',
    icon: MessageSquareText,
  },
  {
    id: 'audit',
    label: 'Copy audit',
    desc: 'Paste draft copy to verify alignment with your voice guardrails.',
    icon: FileSearch,
  },
];

export const Section13Advisor: React.FC<Props> = ({
  brand,
  company,
  onChange,
  userGeminiKey,
  onUserGeminiKeyChange,
  aiPolicy,
  serverAiAvailable,
}) => {
  const [mode, setMode] = useState<AdvisorMode>('positioning');
  const [draftCopy, setDraftCopy] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AdvisorResponse | null>(null);
  const [appliedIds, setAppliedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [keyPanelOpen, setKeyPanelOpen] = useState(
    aiPolicy === 'byok-required' && !userGeminiKey.trim()
  );
  const [contextOpen, setContextOpen] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [verifyingKey, setVerifyingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{
    state: 'idle' | 'valid' | 'invalid';
    message?: string;
  }>({ state: 'idle' });

  const handleVerifyKey = async () => {
    if (!userGeminiKey.trim() || verifyingKey) return;
    setVerifyingKey(true);
    setKeyStatus({ state: 'idle' });
    try {
      const ok = await verifyUserGeminiKey(userGeminiKey.trim());
      setKeyStatus({
        state: ok ? 'valid' : 'invalid',
        message: ok ? 'Personal key verified for this session.' : 'Key check failed.',
      });
    } catch (err) {
      setKeyStatus({
        state: 'invalid',
        message: err instanceof Error ? err.message : 'Unable to verify key.',
      });
    } finally {
      setVerifyingKey(false);
    }
  };

  const handleRunAdvisor = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await requestBrandAdvice({
        mode,
        brand,
        company,
        draftCopy: mode === 'audit' ? draftCopy : undefined,
        userGeminiKey,
      });
      setResult(data);
      setAppliedIds({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI Brand Advisor.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyProposal = (proposal: AdvisorProposal) => {
    const now = new Date().toISOString();
    const governance = brand.governance || {
      approvals: {
        strategy: { status: 'draft' as const },
        voice: { status: 'draft' as const },
        logo: { status: 'draft' as const },
        visualSystem: { status: 'draft' as const },
      },
      milestones: [],
      auditLog: [],
    };

    let nextBrand = { ...brand };
    let appliedLabel = '';

    if (proposal.targetField === 'tagline') {
      const ideas = [...brand.voice.taglineIdeas] as [string, string, string];
      const emptyIdx = ideas.findIndex((t) => !t.trim());
      const targetIdx = emptyIdx !== -1 ? emptyIdx : 2;
      ideas[targetIdx] = proposal.content;
      nextBrand = {
        ...nextBrand,
        voice: {
          ...nextBrand.voice,
          taglineIdeas: ideas,
          selectedTaglineIndex: targetIdx,
        },
      };
      appliedLabel = `Applied tagline slot ${targetIdx + 1}`;
    } else if (proposal.targetField === 'pitch') {
      nextBrand = {
        ...nextBrand,
        voice: {
          ...nextBrand.voice,
          thirtySecondPitch: proposal.content,
        },
      };
      appliedLabel = 'Updated 30-second pitch';
    } else if (proposal.targetField === 'positioningBenefit') {
      nextBrand = {
        ...nextBrand,
        audience: {
          ...nextBrand.audience,
          positioning: {
            ...nextBrand.audience.positioning,
            keyBenefit: proposal.content,
          },
        },
      };
      appliedLabel = 'Updated positioning key benefit';
    } else {
      nextBrand = {
        ...nextBrand,
        voice: {
          ...nextBrand.voice,
          brandSentence: proposal.content,
        },
      };
      appliedLabel = 'Updated one-sentence brand greeting';
    }

    nextBrand.governance = {
      ...governance,
      auditLog: [
        {
          id: `evt_${Date.now()}_ai`,
          timestamp: now,
          action: `Advisor proposal applied (${appliedLabel})`,
          detail: proposal.content.slice(0, 120),
        },
        ...(governance.auditLog || []),
      ].slice(0, 25),
    };

    onChange(nextBrand);
    setAppliedIds((prev) => ({ ...prev, [proposal.id]: true }));
  };

  const handleCopy = async (proposal: AdvisorProposal) => {
    try {
      await navigator.clipboard.writeText(proposal.content);
      setCopiedId(proposal.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const activeMode = MODES.find((m) => m.id === mode)!;
  const allowByok = aiPolicy === 'byok-preferred' || aiPolicy === 'byok-required';

  const statusSummary =
    aiPolicy === 'disabled'
      ? 'AI Advisor disabled by admin'
      : aiPolicy === 'server-only'
      ? 'Managed workspace Gemini key'
      : userGeminiKey.trim()
      ? keyStatus.state === 'valid'
        ? 'Personal BYOK key verified for this session'
        : 'Personal BYOK key active for this session'
      : aiPolicy === 'byok-required'
      ? 'Personal Gemini API key required'
      : serverAiAvailable
      ? 'Using workspace key (optional personal BYOK available)'
      : 'Add your Gemini API key to run advisor';

  return (
    <div className="space-y-6">
      {/* Compact Credentials & Shared Context Bar */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-700 min-w-0">
            <KeyRound className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="truncate font-medium">{statusSummary}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setContextOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <span>Context</span>
              {contextOpen ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {allowByok && (
              <button
                type="button"
                onClick={() => setKeyPanelOpen((v) => !v)}
                className="px-3 py-1.5 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                {keyPanelOpen ? 'Hide key' : userGeminiKey.trim() ? 'Manage key' : 'Add BYOK key'}
              </button>
            )}
          </div>
        </div>

        {contextOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100 text-xs">
            <div>
              <span className="font-semibold text-slate-800 block">Brand</span>
              <span className="text-slate-600">
                {brand.name}
                {company ? ` (${company.name})` : ''}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block">Archetypes &amp; tone</span>
              <span className="text-slate-600">
                {[...brand.personality.archetypes, ...brand.voice.toneWords.slice(0, 2)].join(
                  ' · '
                ) || 'Unset'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block">Primary audience</span>
              <span className="text-slate-600">
                {brand.audience.primaryAudience || 'Not defined yet'}
              </span>
            </div>
            <div>
              <span className="font-semibold text-slate-800 block">Words to avoid</span>
              <span className="text-slate-600">{brand.voice.wordsToAvoid || 'None specified'}</span>
            </div>
          </div>
        )}

        {allowByok && keyPanelOpen && (
          <div className="space-y-3 pt-3 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Your key stays strictly in active browser session memory and is never saved to disk.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={userGeminiKey}
                  onChange={(e) => {
                    onUserGeminiKeyChange(e.target.value);
                    setKeyStatus({ state: 'idle' });
                  }}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Paste your Gemini API key (AIza...)"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((v) => !v)}
                  aria-label={showKey ? 'Hide API key' : 'Show API key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer p-1"
                >
                  {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleVerifyKey}
                  disabled={!userGeminiKey.trim() || verifyingKey}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-xl cursor-pointer whitespace-nowrap min-h-[40px]"
                >
                  {verifyingKey ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Testing...
                    </>
                  ) : (
                    'Verify key'
                  )}
                </button>
                {userGeminiKey && (
                  <button
                    type="button"
                    onClick={() => {
                      onUserGeminiKeyChange('');
                      setKeyStatus({ state: 'idle' });
                    }}
                    title="Clear session key"
                    className="inline-flex items-center justify-center gap-1 px-3 py-2.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-xl cursor-pointer min-h-[40px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {keyStatus.state !== 'idle' && (
              <div
                className={`text-xs flex items-center gap-1.5 ${
                  keyStatus.state === 'valid' ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {keyStatus.state === 'valid' ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5" />
                )}
                <span>{keyStatus.message}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Mode Selection & Trigger */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MODES.map((m) => {
            const Icon = m.icon;
            const selected = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1.5 ${
                  selected
                    ? 'border-slate-900 bg-slate-50/80'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <Icon className={`w-4 h-4 ${selected ? 'text-emerald-700' : 'text-slate-400'}`} />
                  {m.label}
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">{m.desc}</p>
              </button>
            );
          })}
        </div>

        {mode === 'audit' && (
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Draft copy to audit (website hero, landing page, ad, or email)
            </label>
            <textarea
              rows={4}
              value={draftCopy}
              onChange={(e) => setDraftCopy(e.target.value)}
              placeholder="Paste draft copy here to test alignment against your tone words and Words We Avoid..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:outline-none focus:bg-white focus:border-emerald-600"
            />
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Proposals never overwrite your brand until you choose to apply them.
          </p>
          <button
            type="button"
            onClick={handleRunAdvisor}
            disabled={loading || aiPolicy === 'disabled'}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-50 rounded-xl cursor-pointer whitespace-nowrap min-h-[42px]"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing brand...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Run {activeMode.label.toLowerCase()}
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-sm text-red-900">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">Advisor unavailable</div>
              <p className="text-xs text-red-800">{error}</p>
            </div>
          </div>
        )}
      </section>

      {/* Structured Diagnostic & Proposal Cards */}
      {result && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-emerald-700">Synthesis</div>
              <div className="text-xs text-slate-400">
                {result.keySource === 'byok' ? 'Personal BYOK' : 'Workspace key'}
                {result.modelUsed ? ` · ${result.modelUsed}` : ''}
              </div>
            </div>
            <p className="text-sm text-slate-800 leading-relaxed">{result.summary}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-slate-100">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900">What is already sharp</h3>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {result.strengths.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900">Gaps &amp; clarity risks</h3>
                <ul className="space-y-1.5 text-xs text-slate-700">
                  {result.gaps.map((g, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>{g}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Actionable proposals ({result.proposals.length})
              </h3>
              <span className="text-xs text-slate-500">
                Apply any option directly to your workbook
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.proposals.map((prop) => {
                const isApplied = !!appliedIds[prop.id];
                const applyTargetLabel =
                  prop.targetField === 'tagline'
                    ? 'Use as tagline'
                    : prop.targetField === 'pitch'
                    ? 'Use as 30s pitch'
                    : prop.targetField === 'positioningBenefit'
                    ? 'Use as positioning'
                    : 'Use as brand greeting';

                return (
                  <article
                    key={prop.id}
                    className={`bg-white border rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                      isApplied ? 'border-emerald-300 bg-emerald-50/30' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">{prop.title}</h4>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          {prop.targetField}
                        </span>
                      </div>
                      <blockquote className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-sm font-medium text-slate-900 leading-relaxed">
                        {prop.content}
                      </blockquote>
                      <p className="text-xs text-slate-600">{prop.rationale}</p>
                      <p className="text-[11px] text-emerald-700 font-medium">
                        Clarity note: {prop.clarityNote}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(prop)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer"
                      >
                        {copiedId === prop.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApplyProposal(prop)}
                        disabled={isApplied}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer transition-colors min-h-[38px] ${
                          isApplied
                            ? 'bg-emerald-100 text-emerald-800 cursor-default'
                            : 'bg-[#059669] hover:bg-[#047857] text-white'
                        }`}
                      >
                        {isApplied ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Applied
                          </>
                        ) : (
                          applyTargetLabel
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
