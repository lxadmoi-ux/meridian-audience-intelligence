import React, { useState } from 'react';
import { Check, Download } from 'lucide-react';
import { LOGO_CONTEXTS, LOGO_SYMBOLS, LOGO_TYPES } from '../../data/brandCatalog';
import type { BrandCompany, LogoType } from '../../types/brand';
import {
  downloadSvgAsPng,
  downloadTextFile,
  generateLogoSvgString,
  type LogoExportVariant,
} from '../../utils/logoSvg';
import { LogoPreview } from '../LogoPreview';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section05LogoStudio: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);
  const [previewTab, setPreviewTab] = useState<'surface' | 'scale' | 'clarity'>('surface');

  const l = brand.logo;
  const studio = l.studio;

  const updateLogo = (patch: Partial<BrandCompany['logo']>) => {
    onChange({
      ...brand,
      logo: { ...l, ...patch },
    });
  };

  const updateStudio = (patch: Partial<BrandCompany['logo']['studio']>) => {
    updateLogo({
      studio: { ...studio, ...patch },
    });
  };

  const toggleStyle = (id: LogoType) => {
    const exists = l.selectedStyles.includes(id);
    const next = exists
      ? l.selectedStyles.filter((s) => s !== id)
      : [...l.selectedStyles, id];
    updateLogo({
      selectedStyles: next,
      studio: !exists ? { ...studio, primaryType: id } : studio,
    });
  };

  const toggleContext = (ctx: string) => {
    const exists = l.usageContexts.includes(ctx);
    updateLogo({
      usageContexts: exists
        ? l.usageContexts.filter((c) => c !== ctx)
        : [...l.usageContexts, ctx],
    });
  };

  const handleDownloadSvg = (variant: LogoExportVariant) => {
    const slug = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const svg = generateLogoSvgString(brand, variant);
    downloadTextFile(`${slug}-logo-${variant}.svg`, svg, 'image/svg+xml');
  };

  const handleDownloadPng = (variant: LogoExportVariant) => {
    const slug = brand.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const svg = generateLogoSvgString(brand, variant);
    downloadSvgAsPng(`${slug}-logo-${variant}.png`, svg, 3);
  };

  const steps = [
    { title: 'Logo direction', isComplete: l.selectedStyles.length >= 1 },
    { title: 'Logo builder', isComplete: Boolean(studio.customText.trim()) },
    {
      title: 'Contexts & brief',
      isComplete: l.usageContexts.length >= 1 && Boolean(l.hintAt.trim() || l.mustHaves.trim()),
    },
  ];

  return (
    <div className="space-y-6">
      <GuidedStepBar
        steps={steps}
        activeIndex={activeIndex}
        mode={mode}
        onModeChange={setMode}
        onSelectStep={setActiveIndex}
      />

      <QuestionBlock
        index={0}
        total={3}
        title="Choose the type of mark that suits your brand"
        prompt="Select the logo styles you are drawn to. Your selection also updates the builder."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Long names often suit a Lettermark or Combination mark; short names work cleanly as Wordmarks.',
          example: 'Combination gives you both an icon for favicons and a full lockup for headers.',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {LOGO_TYPES.map((lt) => {
            const selected = l.selectedStyles.includes(lt.id);
            const isPrimary = studio.primaryType === lt.id;
            return (
              <div
                key={lt.id}
                onClick={() => toggleStyle(lt.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    toggleStyle(lt.id);
                  }
                }}
                className={`p-4 rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-4 ${
                  selected
                    ? 'border-slate-900 bg-slate-50/70'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="h-12 flex items-center">
                    {lt.id === 'wordmark' && (
                      <span className="text-xl font-extrabold tracking-tight text-slate-900">
                        brand
                      </span>
                    )}
                    {lt.id === 'lettermark' && (
                      <span className="w-10 h-10 rounded-md bg-slate-900 text-emerald-400 font-bold text-lg flex items-center justify-center">
                        B
                      </span>
                    )}
                    {lt.id === 'symbol' && (
                      <span className="w-10 h-10 rounded-full bg-slate-900 flex items-center justify-center">
                        <span className="w-4 h-4 rounded-full bg-emerald-400" />
                      </span>
                    )}
                    {lt.id === 'combination' && (
                      <span className="inline-flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-slate-900 flex items-center justify-center">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                        </span>
                        <span className="text-lg font-bold text-slate-900">brand</span>
                      </span>
                    )}
                    {lt.id === 'emblem' && (
                      <span className="w-11 h-11 rounded-full border-2 border-slate-900 flex items-center justify-center text-[9px] font-bold tracking-wider">
                        BRAND
                      </span>
                    )}
                    {lt.id === 'mascot' && (
                      <span className="w-10 h-10 rounded-full bg-emerald-500 text-slate-900 font-bold text-xs flex items-center justify-center">
                        ^_^
                      </span>
                    )}
                  </div>

                  <div
                    className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                      selected
                        ? 'bg-[#111827] border-[#111827] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">{lt.label}</span>
                    {isPrimary && (
                      <span className="text-[11px] font-medium text-emerald-700">Active</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{lt.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={3}
        title="Logo builder"
        prompt="Refine your company’s mark, test legibility across contexts, and download SVG or PNG files."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'A mark that looks strong large can break down at 32px. Switch preview tabs on the right to verify.',
          example: 'Adjust stroke weight and corner radius until both full lockup and square icon stay clear.',
        }}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Preview Column First on Mobile so users see changes immediately */}
          <div className="lg:col-span-7 lg:order-2 space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto scrollbar-none">
                {(
                  [
                    { id: 'surface', label: 'Light & Dark' },
                    { id: 'scale', label: 'Real-world scale' },
                    { id: 'clarity', label: 'Clarity tests' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPreviewTab(t.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                      previewTab === t.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {previewTab === 'surface' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div
                  className="rounded-xl border border-slate-200 p-6 flex flex-col items-center justify-between min-h-[170px]"
                  style={{ backgroundColor: brand.color.palette.lightNeutral.hex }}
                >
                  <span className="text-[11px] font-medium text-slate-500 self-start">
                    Light surface
                  </span>
                  <LogoPreview brand={brand} variant="color" className="max-h-20 w-auto my-2" />
                  <div className="flex items-center gap-3 self-end">
                    <button
                      type="button"
                      onClick={() => handleDownloadSvg('color')}
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 underline cursor-pointer"
                    >
                      SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPng('color')}
                      className="text-xs font-medium text-slate-700 hover:text-slate-900 underline cursor-pointer"
                    >
                      PNG
                    </button>
                  </div>
                </div>

                <div
                  className="rounded-xl border border-slate-800 p-6 flex flex-col items-center justify-between min-h-[170px]"
                  style={{ backgroundColor: brand.color.palette.darkNeutral.hex }}
                >
                  <span className="text-[11px] font-medium text-slate-400 self-start">
                    Dark surface
                  </span>
                  <LogoPreview brand={brand} variant="dark" className="max-h-20 w-auto my-2" />
                  <div className="flex items-center gap-3 self-end">
                    <button
                      type="button"
                      onClick={() => handleDownloadSvg('dark')}
                      className="text-xs font-medium text-slate-300 hover:text-white underline cursor-pointer"
                    >
                      SVG
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPng('dark')}
                      className="text-xs font-medium text-slate-300 hover:text-white underline cursor-pointer"
                    >
                      PNG
                    </button>
                  </div>
                </div>
              </div>
            )}

            {previewTab === 'scale' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4 space-y-2.5">
                  <div className="text-xs text-slate-500">32px Favicon</div>
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <div className="w-5 h-5 rounded flex items-center justify-center overflow-hidden shrink-0">
                      <LogoPreview brand={brand} variant="icon" className="w-4 h-4" />
                    </div>
                    <span className="text-xs text-slate-800 truncate font-medium">
                      {brand.name}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4 space-y-2.5">
                  <div className="text-xs text-slate-500">Social avatar</div>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="w-10 h-10 rounded-full border border-slate-200 flex items-center justify-center p-1.5 shrink-0"
                      style={{ backgroundColor: brand.color.palette.lightNeutral.hex }}
                    >
                      <LogoPreview brand={brand} variant="icon" className="w-full h-full" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {brand.name}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        @{brand.name.toLowerCase().replace(/[^a-z0-9]/g, '')}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-4 space-y-2.5">
                  <div className="text-xs text-slate-500">Website header</div>
                  <div className="flex items-center justify-between bg-white border border-slate-200 rounded-lg px-2.5 py-2">
                    <LogoPreview brand={brand} variant="color" className="h-5 w-auto max-w-[90px]" />
                    <span className="text-[10px] text-slate-400">Work · About</span>
                  </div>
                </div>
              </div>
            )}

            {previewTab === 'clarity' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Peripheral blur test
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Strong marks stay distinct even at a glance.
                    </div>
                  </div>
                  <div className="w-20 h-12 flex items-center justify-center shrink-0 blur-[2px] grayscale opacity-85">
                    <LogoPreview brand={brand} variant="color" className="max-h-10 w-auto" />
                  </div>
                </div>

                <div className="bg-slate-50/70 border border-slate-200/80 rounded-xl p-5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-900">
                      Single-color stamp
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Confirms silhouette clarity without color.
                    </div>
                  </div>
                  <div className="w-20 h-12 flex items-center justify-center shrink-0 grayscale contrast-125">
                    <LogoPreview brand={brand} variant="icon" className="max-h-9 w-auto" />
                  </div>
                </div>
              </div>
            )}

            {/* Clean Export Row */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleDownloadSvg('color')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Primary SVG
              </button>
              <button
                type="button"
                onClick={() => handleDownloadSvg('icon')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Icon SVG
              </button>
              <button
                type="button"
                onClick={() => handleDownloadPng('color')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                3x PNG
              </button>
            </div>
          </div>

          {/* Controls Column */}
          <div className="lg:col-span-5 lg:order-1 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Lockup name</label>
                <input
                  type="text"
                  value={studio.customText}
                  onChange={(e) => updateStudio({ customText: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Initials</label>
                <input
                  type="text"
                  maxLength={3}
                  value={studio.initials}
                  onChange={(e) => updateStudio({ initials: e.target.value.toUpperCase() })}
                  className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Format</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {LOGO_TYPES.map((lt) => (
                  <button
                    key={lt.id}
                    type="button"
                    onClick={() => updateStudio({ primaryType: lt.id })}
                    className={`px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                      studio.primaryType === lt.id
                        ? 'bg-[#111827] border-[#111827] text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {lt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Symbol mark</label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {LOGO_SYMBOLS.map((sym) => (
                  <button
                    key={sym.id}
                    type="button"
                    onClick={() => updateStudio({ symbolId: sym.id })}
                    title={sym.hint}
                    className={`px-2 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer truncate ${
                      studio.symbolId === sym.id
                        ? 'bg-emerald-700 border-emerald-700 text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {sym.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Layout</label>
                <div className="flex gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['horizontal', 'stacked'] as const).map((lay) => (
                    <button
                      key={lay}
                      type="button"
                      onClick={() => updateStudio({ layout: lay })}
                      className={`flex-1 py-1.5 text-xs font-medium rounded capitalize cursor-pointer ${
                        studio.layout === lay
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {lay}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">Weight</label>
                <select
                  value={studio.fontWeight}
                  onChange={(e) =>
                    updateStudio({ fontWeight: Number(e.target.value) as 500 | 600 | 700 | 800 })
                  }
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value={500}>Medium</option>
                  <option value={600}>SemiBold</option>
                  <option value={700}>Bold</option>
                  <option value={800}>ExtraBold</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 pt-1">
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Stroke weight</span>
                  <span className="font-mono tabular-nums">{studio.strokeWidth.toFixed(1)}px</span>
                </div>
                <input
                  type="range"
                  min={1.4}
                  max={3.6}
                  step={0.2}
                  value={studio.strokeWidth}
                  onChange={(e) => updateStudio({ strokeWidth: Number(e.target.value) })}
                  className="w-full accent-[#111827]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Letter spacing</span>
                  <span className="font-mono tabular-nums">{studio.letterSpacing}px</span>
                </div>
                <input
                  type="range"
                  min={-2}
                  max={6}
                  step={0.5}
                  value={studio.letterSpacing}
                  onChange={(e) => updateStudio({ letterSpacing: Number(e.target.value) })}
                  className="w-full accent-[#111827]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Corner radius</span>
                  <span className="font-mono tabular-nums">{studio.cornerRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={24}
                  step={2}
                  value={studio.cornerRadius}
                  onChange={(e) => updateStudio({ cornerRadius: Number(e.target.value) })}
                  className="w-full accent-[#111827]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={studio.showTaglineInLockup}
                  onChange={(e) => updateStudio({ showTaglineInLockup: e.target.checked })}
                  className="rounded border-slate-300"
                />
                Show tagline under mark
              </label>
            </div>
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={3}
        title="Usage contexts & design brief"
        prompt="Specify where the logo must work cleanly, plus non-negotiables for any future designer."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Embroidery, signage, and 16px favicons impose different constraints.',
          example: 'Must work at 16px favicon size and single-color stamp. Avoid thin hairlines.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Color"
      >
        <div className="space-y-6">
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-700">
              Where does your logo need to work?
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {LOGO_CONTEXTS.map((ctx) => {
                const checked = l.usageContexts.includes(ctx);
                return (
                  <button
                    key={ctx}
                    type="button"
                    onClick={() => toggleContext(ctx)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      checked
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span className="truncate">{ctx}</span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Must-haves
              </label>
              <textarea
                rows={3}
                value={l.mustHaves}
                onChange={(e) => updateLogo({ mustHaves: e.target.value })}
                placeholder="Ideas, shapes, or requirements..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Avoid
              </label>
              <textarea
                rows={3}
                value={l.avoid}
                onChange={(e) => updateLogo({ avoid: e.target.value })}
                placeholder="Clichés or styles to skip..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              What should the logo hint at?
            </label>
            <input
              type="text"
              value={l.hintAt}
              onChange={(e) => updateLogo({ hintAt: e.target.value })}
              placeholder="e.g. growth, craft, community, speed, precision"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>
      </QuestionBlock>
    </div>
  );
};
