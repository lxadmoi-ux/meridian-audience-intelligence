import React, { useState } from 'react';
import {
  Download,
  Printer,
  FileJson,
  ArrowRight,
  Edit3,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  PERSUASION_LEVERS,
  PERSONALITY_SCALES,
  TOUCHPOINT_LIST,
  getChangeImpactAlerts,
} from '../../data/brandCatalog';
import type { BrandCompany, CompanyEntity, SectionId } from '../../types/brand';
import { formatCmyk, formatRgb } from '../../utils/color';
import {
  downloadSvgAsPng,
  downloadTextFile,
  generateLogoSvgString,
} from '../../utils/logoSvg';
import { LogoPreview } from '../LogoPreview';

interface Props {
  brand: BrandCompany;
  company?: CompanyEntity | null;
  requireApprovalBeforePrint?: boolean;
  onJumpToSection: (section: SectionId) => void;
  onNextSection: () => void;
}

type BriefMode = 'full' | 'designer' | 'voice';

export const Section10Snapshot: React.FC<Props> = ({
  brand,
  company,
  requireApprovalBeforePrint = false,
  onJumpToSection,
  onNextSection,
}) => {
  const [briefMode, setBriefMode] = useState<BriefMode>('full');
  const [showBlueprint, setShowBlueprint] = useState(false);

  const tagline = brand.voice.taglineIdeas[brand.voice.selectedTaglineIndex] || '';
  const slug = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const alerts = getChangeImpactAlerts(brand);

  const positioningSentence =
    brand.audience.positioning.targetAudience || brand.audience.positioning.keyBenefit
      ? `For ${brand.audience.positioning.targetAudience || 'our core audience'} who need ${
          brand.audience.positioning.problem || 'a better alternative'
        }, ${brand.name} is the ${brand.audience.positioning.category || 'brand'} that ${
          brand.audience.positioning.keyBenefit || 'delivers clarity'
        }${
          brand.audience.positioning.reasonToBelieve
            ? ` because ${brand.audience.positioning.reasonToBelieve}`
            : ''
        }.`
      : brand.foundation.mission || brand.foundation.purpose;

  const paletteList = [
    brand.color.palette.primary,
    brand.color.palette.secondary,
    brand.color.palette.accent,
    brand.color.palette.lightNeutral,
    brand.color.palette.darkNeutral,
  ];

  const nowTouchpoints = TOUCHPOINT_LIST.filter((t) => brand.touchpoints.items[t] === 'now');
  const laterTouchpoints = TOUCHPOINT_LIST.filter((t) => brand.touchpoints.items[t] === 'later');

  const handleExportJson = () => {
    downloadTextFile(
      `${slug}-brand-identity.json`,
      JSON.stringify({ company: company || null, brand }, null, 2),
      'application/json'
    );
  };

  const handleDownloadLogoKit = () => {
    const colorSvg = generateLogoSvgString(brand, 'color');
    const darkSvg = generateLogoSvgString(brand, 'dark');
    const iconSvg = generateLogoSvgString(brand, 'icon');
    downloadTextFile(`${slug}-logo-color.svg`, colorSvg, 'image/svg+xml');
    setTimeout(() => downloadTextFile(`${slug}-logo-dark.svg`, darkSvg, 'image/svg+xml'), 180);
    setTimeout(() => downloadTextFile(`${slug}-logo-icon.svg`, iconSvg, 'image/svg+xml'), 360);
    setTimeout(() => downloadSvgAsPng(`${slug}-logo-color.png`, colorSvg, 3), 540);
  };

  const showStrategy = briefMode === 'full';
  const showVoice = briefMode === 'full' || briefMode === 'voice';
  const showVisual = briefMode === 'full' || briefMode === 'designer';
  const unapprovedCount = brand.governance?.approvals
    ? Object.values(brand.governance.approvals).filter((a) => a.status !== 'approved').length
    : 4;

  return (
    <div className="space-y-6">
      {requireApprovalBeforePrint && unapprovedCount > 0 && (
        <div className="no-print bg-amber-50 border border-amber-200 text-amber-950 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <strong>Approval notice:</strong> {unapprovedCount} brand pillar
            {unapprovedCount > 1 ? 's are' : ' is'} still in Draft. Approve pillars in the Command
            Center before distributing official print packs.
          </div>
          <button
            type="button"
            onClick={() => onJumpToSection('00-command')}
            className="text-xs font-semibold text-amber-900 underline hover:text-amber-950 cursor-pointer shrink-0"
          >
            Review approvals
          </button>
        </div>
      )}

      {alerts.length > 0 && (
        <div className="no-print bg-amber-50 border border-amber-200 rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>{alerts.length} approved pillar{alerts.length > 1 ? 's' : ''}</strong> changed
              since lock ({alerts.map((a) => a.pillarLabel).join(', ')}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => onJumpToSection('00-command')}
            className="text-xs font-semibold text-amber-900 underline hover:text-amber-950 cursor-pointer"
          >
            Open Command Center
          </button>
        </div>
      )}

      {/* Clean Action & View Switcher */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-2xl p-4 sm:px-5 sm:py-3.5">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full lg:w-auto overflow-x-auto scrollbar-none">
          {(
            [
              { id: 'full', label: 'Full Brand Book' },
              { id: 'designer', label: 'Designer Brief' },
              { id: 'voice', label: 'Voice & Pitch' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setBriefMode(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                briefMode === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadLogoKit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" />
            Logo kit
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
          >
            <FileJson className="w-3.5 h-3.5" />
            JSON spec
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-xl cursor-pointer min-h-[38px]"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {/* Master Brand Snapshot Sheet */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden print-clean-container">
        {/* Hero Band */}
        <div
          className="p-6 sm:p-8 md:p-10 border-b border-slate-200/80"
          style={{
            backgroundColor: brand.color.palette.lightNeutral.hex,
            color: brand.color.palette.darkNeutral.hex,
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center">
            <div className="lg:col-span-7 space-y-2.5">
              <div className="text-xs font-medium opacity-75">
                {company ? `${company.name} · ` : ''}
                {brand.relationship} · {brand.industry} · {brand.stage}
              </div>
              <h2
                className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight"
                style={{
                  fontFamily: `'${brand.typography.headingFont}', sans-serif`,
                  color: brand.color.palette.primary.hex,
                }}
              >
                {brand.name}
              </h2>
              {tagline && (
                <p
                  className="text-base sm:text-lg font-medium opacity-90"
                  style={{ fontFamily: `'${brand.typography.headingFont}', sans-serif` }}
                >
                  {tagline}
                </p>
              )}
              {positioningSentence && (
                <p
                  className="text-sm leading-relaxed opacity-85 max-w-2xl pt-1"
                  style={{ fontFamily: `'${brand.typography.bodyFont}', sans-serif` }}
                >
                  {positioningSentence}
                </p>
              )}
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col items-center justify-center min-h-[108px]">
                <LogoPreview brand={brand} variant="color" className="max-h-14 w-auto" />
                <span className="text-[11px] text-slate-400 mt-2">Primary</span>
              </div>
              <div
                className="rounded-xl border border-slate-800 p-4 flex flex-col items-center justify-center min-h-[108px]"
                style={{ backgroundColor: brand.color.palette.darkNeutral.hex }}
              >
                <LogoPreview brand={brand} variant="dark" className="max-h-14 w-auto" />
                <span className="text-[11px] text-slate-400 mt-2">Dark surface</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-8 md:p-10 space-y-9">
          {/* Strategy & Foundation */}
          {showStrategy && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 print-break-inside-avoid">
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-semibold text-slate-900">01. Foundation &amp; values</h3>
                  <button
                    type="button"
                    onClick={() => onJumpToSection('01-foundation')}
                    className="no-print text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                </div>
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Purpose</dt>
                    <dd className="text-slate-800 mt-0.5">
                      {brand.foundation.purpose || 'Not defined yet.'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Mission</dt>
                    <dd className="text-slate-800 mt-0.5">
                      {brand.foundation.mission || 'Not defined yet.'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Core values</dt>
                    <dd className="mt-1 space-y-1">
                      {brand.foundation.coreValues
                        .filter((v) => v.value.trim())
                        .map((v) => (
                          <div key={v.id} className="text-xs text-slate-700">
                            <span className="font-semibold text-slate-900">{v.value}:</span>{' '}
                            {v.behavior}
                          </div>
                        ))}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-semibold text-slate-900">02. Audience &amp; character</h3>
                  <button
                    type="button"
                    onClick={() => onJumpToSection('02-audience')}
                    className="no-print text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                </div>
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Primary audience</dt>
                    <dd className="text-slate-800 mt-0.5">
                      {brand.audience.primaryAudience || 'Not defined yet.'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Archetypes &amp; words</dt>
                    <dd className="text-slate-800 mt-0.5">
                      {brand.personality.archetypes.join(' + ') || 'Unassigned'} ·{' '}
                      {brand.personality.words.filter(Boolean).join(', ') || 'No words set'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-slate-500">Desired after-state</dt>
                    <dd className="text-xs text-slate-700 mt-0.5">
                      Think: {brand.audience.afterThink || '—'} · Feel:{' '}
                      {brand.audience.afterFeel || '—'} · Do: {brand.audience.afterDo || '—'}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          )}

          {/* Voice & Messaging */}
          {showVoice && (
            <div className="print-break-inside-avoid space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Voice, messaging &amp; copy guardrails
                </h3>
                <button
                  type="button"
                  onClick={() => onJumpToSection('04-voice')}
                  className="no-print text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-6 space-y-3 text-xs">
                  <div>
                    <span className="font-semibold text-slate-900 block">Tone words</span>
                    <span className="text-slate-600">
                      {brand.voice.toneWords.join(' · ') || 'None selected'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 block">Brand sentence</span>
                    <span className="text-slate-600">
                      {brand.voice.brandSentence || 'Not written yet.'}
                    </span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 block">30-second pitch</span>
                    <p className="text-slate-600 leading-relaxed mt-0.5">
                      {brand.voice.thirtySecondPitch || 'Not written yet.'}
                    </p>
                  </div>
                </div>

                <div className="md:col-span-6 space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/70">
                      <span className="font-semibold text-emerald-900 block mb-1">
                        Words we use
                      </span>
                      <p className="text-slate-700">{brand.voice.wordsToUse || 'Not listed'}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-red-50/50 border border-red-200/70">
                      <span className="font-semibold text-red-900 block mb-1">Words we avoid</span>
                      <p className="text-slate-700">{brand.voice.wordsToAvoid || 'Not listed'}</p>
                    </div>
                  </div>
                  {brand.voice.keyMessages.some((km) => km.message.trim()) && (
                    <div className="space-y-1.5">
                      <span className="font-semibold text-slate-900 block">
                        Key messages &amp; proof
                      </span>
                      {brand.voice.keyMessages
                        .filter((km) => km.message.trim())
                        .map((km) => (
                          <div key={km.id} className="text-slate-700">
                            <span className="font-semibold text-slate-900">{km.message}</span>
                            {km.proof ? ` — ${km.proof}` : ''}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Personality Spectrum */}
          {(briefMode === 'full' || briefMode === 'voice') && (
            <div className="print-break-inside-avoid space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Personality spectrum &amp; boundaries
                </h3>
                <button
                  type="button"
                  onClick={() => onJumpToSection('03-personality')}
                  className="no-print text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                <div className="md:col-span-5 space-y-2 text-xs">
                  {brand.personality.contrasts
                    .filter((c) => c.weAre.trim())
                    .map((c) => (
                      <div key={c.id} className="text-slate-700">
                        <span className="font-semibold text-slate-900">{c.weAre}</span>{' '}
                        <span className="text-slate-400">· not {c.weAreNot}</span>
                      </div>
                    ))}
                </div>
                <div className="md:col-span-7 space-y-2.5">
                  {PERSONALITY_SCALES.map((sc) => {
                    const val = brand.personality.scales[sc.key];
                    return (
                      <div key={sc.key} className="grid grid-cols-12 items-center gap-2 text-xs">
                        <span className="col-span-4 sm:col-span-3 text-right text-slate-600 truncate">
                          {sc.left}
                        </span>
                        <div className="col-span-4 sm:col-span-6 h-2 bg-slate-100 rounded-full relative overflow-hidden">
                          <div
                            className="h-full bg-[#111827] rounded-full"
                            style={{ width: `${(val / 5) * 100}%` }}
                          />
                        </div>
                        <span className="col-span-4 sm:col-span-3 text-slate-600 truncate">
                          {sc.right}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Color System */}
          {showVisual && (
            <div className="print-break-inside-avoid space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-sm font-semibold text-slate-900">Color system (60 / 30 / 10)</h3>
                <button
                  type="button"
                  onClick={() => onJumpToSection('06-color')}
                  className="no-print text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" /> Edit
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                {paletteList.map((sw) => (
                  <div
                    key={sw.role}
                    className="border border-slate-200/80 rounded-xl overflow-hidden"
                  >
                    <div
                      className="h-14 border-b border-slate-100"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="p-3 space-y-0.5">
                      <div className="text-xs font-semibold text-slate-900">{sw.label}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {sw.colorName || 'Unnamed'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-700 tabular-nums pt-1">
                        {sw.hex}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                        RGB {formatRgb(sw.hex)}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                        CMYK {formatCmyk(sw.hex)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Typography & Logo Specs */}
          {showVisual && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 print-break-inside-avoid">
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-semibold text-slate-900">Typography specimen</h3>
                  <button
                    type="button"
                    onClick={() => onJumpToSection('07-typography')}
                    className="no-print text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2">
                  <div
                    className="text-xl font-bold text-slate-900"
                    style={{ fontFamily: `'${brand.typography.headingFont}', sans-serif` }}
                  >
                    Heading: {brand.typography.headingFont}
                  </div>
                  <div
                    className="text-sm text-slate-700"
                    style={{ fontFamily: `'${brand.typography.bodyFont}', sans-serif` }}
                  >
                    Body ({brand.typography.bodyFont}): Clear hierarchy across digital and print
                    touchpoints.
                  </div>
                  {brand.typography.accentFont && (
                    <div
                      className="text-xs text-slate-500"
                      style={{ fontFamily: `'${brand.typography.accentFont}', monospace` }}
                    >
                      Accent: {brand.typography.accentFont}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-semibold text-slate-900">Logo &amp; imagery specs</h3>
                  <button
                    type="button"
                    onClick={() => onJumpToSection('05-logo')}
                    className="no-print text-xs text-slate-500 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" /> Edit
                  </button>
                </div>
                <dl className="space-y-2 text-xs text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-900">Logo format:</span>{' '}
                    {brand.logo.studio.primaryType} · {brand.logo.studio.symbolId} mark
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Must-haves:</span>{' '}
                    {brand.logo.mustHaves || brand.logo.hintAt || 'Not specified'}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Avoid:</span>{' '}
                    {brand.logo.avoid || 'Not specified'}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Imagery style:</span>{' '}
                    {[
                      ...brand.imagery.photographyStyles,
                      ...brand.imagery.illustrationStyles,
                    ].join(', ') || 'Not specified'}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900">Never show:</span>{' '}
                    {brand.imagery.whatWeNeverShow || 'Not specified'}
                  </div>
                </dl>
              </div>
            </div>
          )}

          {/* Moodboard */}
          {showVisual &&
            brand.imagery.moodboard.some((m) => m.imageUrl || m.swatchHex || m.note.trim()) && (
              <div className="print-break-inside-avoid space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                  Visual moodboard
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                  {brand.imagery.moodboard.map((m) => (
                    <div
                      key={m.id}
                      className="border border-slate-200/80 rounded-xl overflow-hidden bg-white"
                    >
                      <div
                        className="h-20"
                        style={{
                          backgroundColor: m.swatchHex || brand.color.palette.lightNeutral.hex,
                        }}
                      >
                        {m.imageUrl && (
                          <img
                            src={m.imageUrl}
                            alt={m.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-2">
                        <div className="text-[11px] font-semibold text-slate-900 truncate">
                          {m.title}
                        </div>
                        {m.note && (
                          <div className="text-[10px] text-slate-500 truncate">{m.note}</div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Touchpoints & Golden Rules */}
          <div className="print-break-inside-avoid space-y-5 pt-4 border-t border-slate-100">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
              <div>
                <div className="font-semibold text-slate-900 mb-1">Ship now touchpoints</div>
                <div className="text-slate-600 leading-relaxed">
                  {nowTouchpoints.length > 0 ? nowTouchpoints.join(' · ') : 'None prioritized yet'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">Phase 2 (Later)</div>
                <div className="text-slate-600 leading-relaxed">
                  {laterTouchpoints.length > 0 ? laterTouchpoints.join(' · ') : 'None scheduled'}
                </div>
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">Steward &amp; master files</div>
                <div className="text-slate-700">{brand.touchpoints.brandOwner || 'Unassigned'}</div>
                <div className="text-slate-500 truncate">
                  {brand.touchpoints.filesLocation || 'No file path set'}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-5 space-y-1">
              <div className="text-xs font-semibold text-emerald-700">Brand golden rules</div>
              <p className="text-sm text-slate-800 leading-relaxed">
                {brand.touchpoints.simpleRules ||
                  'Keep whitespace generous, stick to your two primary typefaces, and never distort the logo lockup.'}
              </p>
            </div>
          </div>

          {/* Optional Behavioral Blueprint (collapsed on screen, always available on toggle or print) */}
          {(briefMode === 'full' || briefMode === 'voice') && (
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <button
                type="button"
                onClick={() => setShowBlueprint((v) => !v)}
                className="no-print w-full flex items-center justify-between text-left text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <span>Optional: behavioral &amp; persuasion blueprint</span>
                {showBlueprint ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </button>

              <div
                className={`${
                  showBlueprint ? 'block' : 'hidden print:block'
                } print-break-inside-avoid`}
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs pt-2">
                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Jobs-to-be-Done</div>
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-800">Functional:</span>{' '}
                      {brand.audience.jobsToBeDone?.functional || 'Not defined'}
                    </div>
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-800">Emotional:</span>{' '}
                      {brand.audience.jobsToBeDone?.emotional || 'Not defined'}
                    </div>
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-800">Social:</span>{' '}
                      {brand.audience.jobsToBeDone?.social || 'Not defined'}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Trust &amp; persuasion levers</div>
                    {(brand.voice.persuasionLevers || []).length > 0 ? (
                      (brand.voice.persuasionLevers || []).map((id) => {
                        const lever = PERSUASION_LEVERS.find((l) => l.id === id);
                        return lever ? (
                          <div key={id} className="text-slate-600">
                            <span className="font-medium text-slate-800">{lever.label}:</span>{' '}
                            {lever.copyCue}
                          </div>
                        ) : null;
                      })
                    ) : (
                      <div className="text-slate-500">None selected yet</div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-semibold text-slate-900">Peak-End signature moments</div>
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-800">Peak:</span>{' '}
                      {brand.touchpoints.peakMoment || 'Not defined'}
                    </div>
                    <div className="text-slate-600">
                      <span className="font-medium text-slate-800">End:</span>{' '}
                      {brand.touchpoints.endMoment || 'Not defined'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="no-print flex justify-end">
        <button
          type="button"
          onClick={onNextSection}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-xl transition-colors cursor-pointer min-h-[44px]"
        >
          Continue to 11. Put it to work
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
