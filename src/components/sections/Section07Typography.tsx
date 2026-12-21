import React, { useState } from 'react';
import { Check } from 'lucide-react';
import { CURATED_FONTS, TEXT_APPEARANCES, TYPOGRAPHY_LEANINGS } from '../../data/brandCatalog';
import type { BrandCompany } from '../../types/brand';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section07Typography: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);

  const t = brand.typography;

  const updateTypo = (patch: Partial<BrandCompany['typography']>) => {
    onChange({
      ...brand,
      typography: { ...t, ...patch },
    });
  };

  const toggleLeaning = (item: string) => {
    const exists = t.leanings.includes(item);
    updateTypo({
      leanings: exists ? t.leanings.filter((x) => x !== item) : [...t.leanings, item],
    });
  };

  const toggleAppearance = (item: string) => {
    const exists = t.textAppearances.includes(item);
    updateTypo({
      textAppearances: exists
        ? t.textAppearances.filter((x) => x !== item)
        : [...t.textAppearances, item],
    });
  };

  const steps = [
    { title: 'Style leaning', isComplete: t.leanings.length >= 1 },
    {
      title: 'Font pairing',
      isComplete: Boolean(t.headingFont.trim() && t.bodyFont.trim()),
    },
    { title: 'Surfaces & notes', isComplete: t.textAppearances.length >= 1 },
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
        title="Typography leaning"
        prompt="Choose the typographic family that best fits your brand character."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Serifs feel editorial and established; sans-serifs feel modern and clear; monospace signals technical rigor.',
          example: 'Sans-serif headings + Monospace specs for an architectural hardware brand.',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-3 gap-3 text-center sm:text-left">
            <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/70 space-y-1">
              <div className="text-2xl sm:text-3xl font-serif font-bold text-slate-900">Aa</div>
              <div className="text-xs sm:text-sm font-semibold text-slate-900">Serif</div>
              <div className="hidden sm:block text-xs text-slate-500">Editorial, trusted.</div>
            </div>
            <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/70 space-y-1">
              <div className="text-2xl sm:text-3xl font-sans font-bold text-slate-900">Aa</div>
              <div className="text-xs sm:text-sm font-semibold text-slate-900">Sans</div>
              <div className="hidden sm:block text-xs text-slate-500">Modern, clear.</div>
            </div>
            <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/70 space-y-1">
              <div className="text-2xl sm:text-3xl font-mono font-bold text-slate-900">Aa</div>
              <div className="text-xs sm:text-sm font-semibold text-slate-900">Mono</div>
              <div className="hidden sm:block text-xs text-slate-500">Technical, precise.</div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {TYPOGRAPHY_LEANINGS.map((item) => {
              const checked = t.leanings.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleLeaning(item)}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between transition-colors cursor-pointer min-h-[42px] ${
                    checked
                      ? 'bg-[#111827] border-[#111827] text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span>{item}</span>
                  {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={3}
        title="Heading, body & accent fonts"
        prompt="Select licensed Google Fonts and inspect how your hierarchy looks together."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Two well-paired fonts keep layouts cohesive: one distinctive display face and one effortless body face.',
          example: 'Heading: Playfair Display · Body: DM Sans · Accent: JetBrains Mono.',
        }}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Heading font</label>
              <select
                value={t.headingFont}
                onChange={(e) => updateTypo({ headingFont: e.target.value })}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl"
              >
                {CURATED_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name} ({f.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Body font</label>
              <select
                value={t.bodyFont}
                onChange={(e) => updateTypo({ bodyFont: e.target.value })}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl"
              >
                {CURATED_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name} ({f.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Accent font (optional)
              </label>
              <select
                value={t.accentFont}
                onChange={(e) => updateTypo({ accentFont: e.target.value })}
                className="w-full px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-xl"
              >
                <option value="">None</option>
                {CURATED_FONTS.map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name} ({f.category})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            className="rounded-xl border border-slate-200/80 p-6 sm:p-8 space-y-3"
            style={{
              backgroundColor: brand.color.palette.lightNeutral.hex,
              color: brand.color.palette.darkNeutral.hex,
            }}
          >
            <div className="text-[11px] opacity-60 font-mono">
              Live specimen · {t.headingFont} + {t.bodyFont}
            </div>
            <h4
              className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight text-balance"
              style={{
                fontFamily: `'${t.headingFont}', sans-serif`,
                color: brand.color.palette.primary.hex,
              }}
            >
              {brand.voice.taglineIdeas[brand.voice.selectedTaglineIndex] ||
                `${brand.name} — Built for clarity`}
            </h4>
            <p
              className="text-sm sm:text-[15px] leading-relaxed opacity-85 max-w-xl"
              style={{ fontFamily: `'${t.bodyFont}', sans-serif` }}
            >
              {brand.voice.thirtySecondPitch ||
                'Body text carries most of your message, so it must stay effortless to read at small sizes across screens and print.'}
            </p>
            {t.accentFont && (
              <div
                className="text-xs font-medium pt-1"
                style={{
                  fontFamily: `'${t.accentFont}', monospace`,
                  color: brand.color.palette.accent.hex,
                }}
              >
                SPEC · {brand.color.palette.primary.hex} · {t.accentFont}
              </div>
            )}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={3}
        title="Existing fonts, dislikes & primary surfaces"
        prompt="Note any fonts you already license, styles to avoid, and where text appears most."
        hint={{
          necessity: 'Optional',
          whyItMatters:
            'If most copy appears in dense product UI or packaging labels, legibility at small sizes matters most.',
          example: 'Website, Packaging · Dislike: Thin hairlines and decorative scripts.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Imagery"
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Fonts you already own
              </label>
              <input
                type="text"
                value={t.fontsOwned}
                onChange={(e) => updateTypo({ fontsOwned: e.target.value })}
                placeholder="e.g. Google Fonts OFL, Adobe Fonts"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">Fonts you dislike</label>
              <input
                type="text"
                value={t.fontsDisliked}
                onChange={(e) => updateTypo({ fontsDisliked: e.target.value })}
                placeholder="e.g. Geometric sci-fi, handwritten scripts"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-700">
              Where will text appear most?
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {TEXT_APPEARANCES.map((app) => {
                const checked = t.textAppearances.includes(app);
                return (
                  <button
                    key={app}
                    type="button"
                    onClick={() => toggleAppearance(app)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      checked
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span className="truncate">{app}</span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </QuestionBlock>
    </div>
  );
};
