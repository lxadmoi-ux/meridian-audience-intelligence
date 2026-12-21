import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  History,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  computePillarFingerprint,
  getChangeImpactAlerts,
  getOverallBrandProgress,
  getRecommendedActions,
  getSectionProgress,
} from '../../data/brandCatalog';
import type {
  ApprovalPillar,
  BrandCompany,
  BrandMilestone,
  BrandRelationship,
  CompanyEntity,
  SectionId,
} from '../../types/brand';
import { LogoPreview } from '../LogoPreview';

interface Props {
  brand: BrandCompany;
  company?: CompanyEntity | null;
  onChange: (updated: BrandCompany) => void;
  onJumpToSection: (section: SectionId) => void;
}

const PILLAR_META: {
  id: ApprovalPillar;
  label: string;
  scope: string;
  editSection: SectionId;
}[] = [
  {
    id: 'strategy',
    label: 'Strategy & positioning',
    scope: 'Purpose, mission, primary audience, positioning',
    editSection: '01-foundation',
  },
  {
    id: 'voice',
    label: 'Voice & messaging',
    scope: 'Tone words, tagline, pitch, avoid list',
    editSection: '04-voice',
  },
  {
    id: 'logo',
    label: 'Logo & mark',
    scope: 'Logo type, symbol, wordmark & geometry',
    editSection: '05-logo',
  },
  {
    id: 'visualSystem',
    label: 'Color & typography',
    scope: '60/30/10 palette, typefaces, imagery',
    editSection: '06-color',
  },
];

export const Section00Command: React.FC<Props> = ({
  brand,
  company,
  onChange,
  onJumpToSection,
}) => {
  const [milestoneLabel, setMilestoneLabel] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  const overall = getOverallBrandProgress(brand);
  const alerts = getChangeImpactAlerts(brand);
  const recommendations = getRecommendedActions(brand);
  const tagline = brand.voice.taglineIdeas[brand.voice.selectedTaglineIndex] || '';

  const governance = brand.governance || {
    approvals: {
      strategy: { status: 'draft' },
      voice: { status: 'draft' },
      logo: { status: 'draft' },
      visualSystem: { status: 'draft' },
    },
    milestones: [],
    auditLog: [],
  };

  const approvedCount = PILLAR_META.filter(
    (p) => governance.approvals[p.id]?.status === 'approved'
  ).length;

  const setPillarStatus = (pillar: ApprovalPillar, status: 'draft' | 'approved') => {
    const now = new Date().toISOString();
    const label = PILLAR_META.find((p) => p.id === pillar)?.label || pillar;
    const nextApprovals = {
      ...governance.approvals,
      [pillar]:
        status === 'approved'
          ? {
              status: 'approved' as const,
              approvedAt: now,
              fingerprint: computePillarFingerprint(brand, pillar),
            }
          : {
              status: 'draft' as const,
            },
    };
    const nextAudit = [
      {
        id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now,
        action: status === 'approved' ? `${label} approved` : `${label} returned to draft`,
        detail:
          status === 'approved'
            ? 'Baseline fingerprint locked for change-impact tracking.'
            : 'Unlocked for drafting.',
      },
      ...(governance.auditLog || []),
    ].slice(0, 25);

    onChange({
      ...brand,
      governance: {
        ...governance,
        approvals: nextApprovals,
        auditLog: nextAudit,
      },
    });
  };

  const handleSaveMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = milestoneLabel.trim();
    if (!clean) return;
    const now = new Date().toISOString();
    const milestone: BrandMilestone = {
      id: `ms_${Date.now()}`,
      label: clean,
      createdAt: now,
      summary: `${overall.percent}% complete · ${approvedCount}/4 pillars approved`,
      tagline: tagline || 'No tagline set',
      primaryHex: brand.color.palette.primary.hex,
      accentHex: brand.color.palette.accent.hex,
      headingFont: brand.typography.headingFont,
      bodyFont: brand.typography.bodyFont,
      logoType: brand.logo.studio.primaryType,
    };
    const auditEvent = {
      id: `evt_${Date.now()}_ms`,
      timestamp: now,
      action: `Saved milestone "${clean}"`,
      detail: milestone.summary,
    };

    onChange({
      ...brand,
      governance: {
        ...governance,
        milestones: [milestone, ...(governance.milestones || [])].slice(0, 12),
        auditLog: [auditEvent, ...(governance.auditLog || [])].slice(0, 25),
      },
    });
    setMilestoneLabel('');
  };

  const pFoundation = getSectionProgress(brand, '01-foundation');
  const pAudience = getSectionProgress(brand, '02-audience');
  const pPers = getSectionProgress(brand, '03-personality');
  const pVoice = getSectionProgress(brand, '04-voice');
  const pLogo = getSectionProgress(brand, '05-logo');
  const pColor = getSectionProgress(brand, '06-color');
  const pType = getSectionProgress(brand, '07-typography');
  const pImg = getSectionProgress(brand, '08-imagery');
  const pTouch = getSectionProgress(brand, '09-touchpoints');
  const pRoll = getSectionProgress(brand, '11-rollout');

  const pillarBars: { label: string; completed: number; total: number; target: SectionId }[] = [
    {
      label: 'Foundation',
      completed: pFoundation.completed,
      total: pFoundation.total,
      target: '01-foundation',
    },
    {
      label: 'Audience & positioning',
      completed: pAudience.completed,
      total: pAudience.total,
      target: '02-audience',
    },
    {
      label: 'Personality & voice',
      completed: pPers.completed + pVoice.completed,
      total: pPers.total + pVoice.total,
      target: '04-voice',
    },
    {
      label: 'Visual system & logo',
      completed: pLogo.completed + pColor.completed + pType.completed + pImg.completed,
      total: pLogo.total + pColor.total + pType.total + pImg.total,
      target: '05-logo',
    },
    {
      label: 'Touchpoints & rollout',
      completed: pTouch.completed + pRoll.completed,
      total: pTouch.total + pRoll.total,
      target: '09-touchpoints',
    },
  ];

  const formatDate = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Executive Header */}
      <section className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {company && (
                <>
                  <span className="font-medium text-slate-800">{company.name}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{brand.relationship}</span>
              <span aria-hidden="true">·</span>
              <span>{brand.industry}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{approvedCount}/4 approved</span>
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                {brand.name}
              </h2>
              {tagline && <p className="text-sm font-medium text-slate-600">{tagline}</p>}
            </div>

            <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
              {brand.foundation.purpose ||
                'Define your core purpose in Chapter 01 so every visual and copy decision stays anchored.'}
            </p>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs text-slate-500">
              <span>
                <strong className="font-medium text-slate-700">Archetypes:</strong>{' '}
                {brand.personality.archetypes.join(' + ') || 'Not set'}
              </span>
              <span>
                <strong className="font-medium text-slate-700">Steward:</strong>{' '}
                {brand.touchpoints.brandOwner || 'Unassigned'}
              </span>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-3">
            <div
              className="rounded-xl border border-slate-200/80 p-4 flex items-center justify-center min-h-[100px]"
              style={{ backgroundColor: brand.color.palette.lightNeutral.hex }}
            >
              <LogoPreview brand={brand} variant="color" className="max-h-14 w-auto" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Brand stage"
                value={brand.stage}
                onChange={(e) =>
                  onChange({ ...brand, stage: e.target.value as BrandCompany['stage'] })
                }
                className="px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
              >
                <option value="Concept">Stage: Concept</option>
                <option value="Launch">Stage: Launch</option>
                <option value="Growth">Stage: Growth</option>
                <option value="Rebrand">Stage: Rebrand</option>
              </select>
              <select
                aria-label="Brand relationship"
                value={brand.relationship}
                onChange={(e) =>
                  onChange({ ...brand, relationship: e.target.value as BrandRelationship })
                }
                className="px-2.5 py-2 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer"
              >
                <option value="Primary brand">Primary brand</option>
                <option value="Sub-brand">Sub-brand</option>
                <option value="Product line">Product line</option>
                <option value="Venture">Venture</option>
              </select>
            </div>
          </div>
        </div>

        {/* Quick Shortcuts Strip */}
        <div className="px-5 sm:px-7 py-3.5 bg-slate-50/70 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500">
            Workbook readiness:{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {overall.percent}% ({overall.completed}/{overall.total})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onJumpToSection('10-snapshot')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
            >
              <FileText className="w-3.5 h-3.5" />
              Snapshot
            </button>
            <button
              type="button"
              onClick={() => onJumpToSection('12-collateral')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Layers className="w-3.5 h-3.5" />
              Collateral
            </button>
            <button
              type="button"
              onClick={() => onJumpToSection('13-advisor')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-xl cursor-pointer min-h-[38px]"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              AI Advisor
            </button>
          </div>
        </div>
      </section>

      {/* Change-Impact Alerts */}
      {alerts.length > 0 && (
        <section className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-amber-950">
                {alerts.length} approved pillar{alerts.length > 1 ? 's' : ''} modified
              </h3>
              <p className="text-xs text-amber-900">
                Update the affected touchpoints below, then re-approve to clear each alert.
              </p>
            </div>
          </div>

          <div className="space-y-2.5 sm:pl-8">
            {alerts.map((alert) => {
              const editSection =
                PILLAR_META.find((p) => p.id === alert.pillar)?.editSection || '01-foundation';
              return (
                <div
                  key={alert.pillar}
                  className="bg-white border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-900">{alert.pillarLabel}</div>
                    <p className="text-xs text-slate-600">{alert.reason}</p>
                    <p className="text-[11px] font-medium text-amber-900">
                      Touchpoints: {alert.affectedTouchpoints.join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onJumpToSection(editSection)}
                      className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer"
                    >
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={() => setPillarStatus(alert.pillar, 'approved')}
                      className="px-3 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-xl cursor-pointer"
                    >
                      Re-approve
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Pillar Completion + Next Recommended Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <section className="lg:col-span-6 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Workbook progress</h3>
            <span className="text-xs text-slate-400">Tap any row to edit</span>
          </div>
          <div className="space-y-3.5">
            {pillarBars.map((bar) => {
              const pct = bar.total === 0 ? 0 : Math.round((bar.completed / bar.total) * 100);
              return (
                <button
                  key={bar.label}
                  type="button"
                  onClick={() => onJumpToSection(bar.target)}
                  className="w-full text-left group cursor-pointer space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 group-hover:text-slate-900 group-hover:underline">
                      {bar.label}
                    </span>
                    <span className="font-mono tabular-nums text-slate-800 font-medium">
                      {pct}% ({bar.completed}/{bar.total})
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#10B981] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Recommended next steps</h3>
          </div>
          <div className="space-y-2.5">
            {recommendations.map((rec, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onJumpToSection(rec.targetSection)}
                className="w-full text-left p-3.5 rounded-xl border border-slate-200/80 hover:border-slate-400 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-semibold text-slate-900">{rec.title}</div>
                  <p className="text-xs text-slate-500">{rec.detail}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Pillar Approval Controls */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h3 className="text-sm font-semibold text-slate-900">Brand pillar approvals</h3>
          </div>
          <span className="text-xs text-slate-400">
            Lock a pillar when finalized to detect future drift
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PILLAR_META.map((pillar) => {
            const rec = governance.approvals[pillar.id];
            const isApproved = rec?.status === 'approved';
            return (
              <div
                key={pillar.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isApproved
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{pillar.label}</span>
                    <span
                      className={`text-xs font-medium inline-flex items-center gap-1 ${
                        isApproved ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {isApproved ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approved
                        </>
                      ) : (
                        <>
                          <Clock className="w-3.5 h-3.5" /> Draft
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">{pillar.scope}</p>
                  {isApproved && rec?.approvedAt && (
                    <p className="text-[11px] text-slate-400">
                      Locked on {formatDate(rec.approvedAt)}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => onJumpToSection(pillar.editSection)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer py-1"
                  >
                    Open chapter
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPillarStatus(pillar.id, isApproved ? 'draft' : 'approved')
                    }
                    className={`px-3.5 py-2 text-xs font-semibold rounded-xl cursor-pointer transition-colors min-h-[38px] ${
                      isApproved
                        ? 'text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
                        : 'text-white bg-[#059669] hover:bg-[#047857]'
                    }`}
                  >
                    {isApproved ? 'Unlock to draft' : 'Approve pillar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Collapsible Milestones & Activity Log */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <button
          type="button"
          onClick={() => setHistoryOpen((v) => !v)}
          className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <History className="w-4 h-4 text-slate-500" />
            <span>
              Milestones &amp; change log ({governance.milestones.length} saved)
            </span>
          </div>
          {historyOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {historyOpen && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-slate-100">
            <div className="lg:col-span-6 space-y-4">
              <div className="text-xs font-semibold text-slate-700">Save a milestone snapshot</div>
              <form onSubmit={handleSaveMilestone} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={milestoneLabel}
                  onChange={(e) => setMilestoneLabel(e.target.value)}
                  placeholder="Milestone name (e.g. v1.1 Board Review)"
                  className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
                <button
                  type="submit"
                  disabled={!milestoneLabel.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 disabled:opacity-40 rounded-xl cursor-pointer whitespace-nowrap min-h-[38px]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save milestone
                </button>
              </form>

              {governance.milestones.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  No milestones saved yet. Save one after major brand reviews.
                </p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {governance.milestones.map((ms) => (
                    <div
                      key={ms.id}
                      className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{ms.label}</span>
                        <span className="text-[11px] font-mono text-slate-400">
                          {formatDate(ms.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">{ms.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 space-y-3">
              <div className="text-xs font-semibold text-slate-700">Recent activity</div>
              {governance.auditLog.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">
                  Approvals, milestones, and advisor updates appear here.
                </p>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {governance.auditLog.map((evt) => (
                    <div
                      key={evt.id}
                      className="py-2 px-3 rounded-xl border border-slate-100 bg-slate-50/50 space-y-0.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-900">{evt.action}</span>
                        <span className="text-[11px] font-mono text-slate-400 shrink-0">
                          {formatDate(evt.timestamp)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{evt.detail}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
