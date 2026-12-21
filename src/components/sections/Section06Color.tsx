import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { COLOR_MOODS, COLOR_PSYCHOLOGY_SWATCHES } from '../../data/brandCatalog';
import type { BrandCompany, ColorRoleEntry } from '../../types/brand';
import {
  formatCmyk,
  formatRgb,
  getContrastRatio,
  getWcagGrade,
  normalizeHex,
} from '../../utils/color';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section06Color: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);
  const [showPsychology, setShowPsychology] = useState(false);

  const c = brand.color;

  const updateColor = (patch: Partial<BrandCompany['color']>) => {
    onChange({
      ...brand,
      color: { ...c, ...patch },
    });
  };

  const updateRole = (
    roleKey: keyof BrandCompany['color']['palette'],
    patch: Partial<ColorRoleEntry>
  ) => {
    updateColor({
      palette: {
        ...c.palette,
        [roleKey]: { ...c.palette[roleKey], ...patch },
      },
    });
  };

  const toggleMood = (mood: string) => {
    const exists = c.moods.includes(mood);
    updateColor({
      moods: exists ? c.moods.filter((m) => m !== mood) : [...c.moods, mood],
    });
  };

  const roles: (keyof BrandCompany['color']['palette'])[] = [
    'primary',
    'secondary',
    'accent',
    'lightNeutral',
    'darkNeutral',
  ];

  const contrastDarkOnLight = getContrastRatio(
    c.palette.darkNeutral.hex,
    c.palette.lightNeutral.hex
  );
  const contrastWhiteOnPrimary = getContrastRatio('#FFFFFF', c.palette.primary.hex);
  const contrastDarkOnAccent = getContrastRatio(c.palette.darkNeutral.hex, c.palette.accent.hex);
  const accentVsNeutralPop = getContrastRatio(c.palette.accent.hex, c.palette.lightNeutral.hex);

  const steps = [
    { title: 'Color mood', isComplete: c.moods.length >= 1 },
    {
      title: '60/30/10 palette',
      isComplete: Boolean(c.palette.primary.colorName.trim() && c.palette.accent.colorName.trim()),
    },
    {
      title: 'Contrast check',
      isComplete: Boolean(c.palette.primary.usedFor.trim()),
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
        title="Color mood"
        prompt="Select the emotional moods that match your brand personality."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Choosing a mood narrows thousands of possible hues down to one cohesive family.',
          example: 'Cool, Muted, High contrast -> Anodized charcoal + warm brass accent.',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {COLOR_MOODS.map((m) => {
              const checked = c.moods.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMood(m)}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between transition-colors cursor-pointer min-h-[42px] ${
                    checked
                      ? 'bg-[#111827] border-[#111827] text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span>{m}</span>
                  {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowPsychology((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  showPsychology ? 'rotate-180' : ''
                }`}
              />
              {showPsychology
                ? 'Hide color psychology starting swatches'
                : 'Optional: pick from color psychology starting swatches'}
            </button>

            {showPsychology && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3">
                {COLOR_PSYCHOLOGY_SWATCHES.map((sw) => (
                  <div
                    key={sw.name}
                    className="border border-slate-200/80 rounded-xl overflow-hidden bg-white"
                  >
                    <div
                      className="h-10 border-b border-slate-100"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="p-2.5 space-y-1">
                      <div className="text-xs font-semibold text-slate-900">{sw.name}</div>
                      <div className="text-[11px] text-slate-500">{sw.meaning}</div>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            updateRole('primary', { hex: sw.hex, colorName: sw.name })
                          }
                          className="text-[11px] font-medium text-slate-700 hover:text-slate-900 underline cursor-pointer"
                        >
                          Primary
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateRole('accent', { hex: sw.hex, colorName: sw.name })
                          }
                          className="text-[11px] font-medium text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                        >
                          Accent
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={3}
        title="Build your 60 / 30 / 10 palette"
        prompt="Assign your primary, secondary, 10% accent, and neutrals. RGB and CMYK convert automatically."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            '60% neutral whitespace + 30% primary surfaces + 10% accent keeps interfaces calm and scannable.',
          example: '60% Drafting Paper (#F6F5F1) · 30% Charcoal (#14171C) · 10% Warm Brass (#C68B2C).',
        }}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-6">
          <div className="h-10 rounded-xl overflow-hidden border border-slate-200 flex text-xs font-medium">
            <div
              className="w-[60%] px-3 flex items-center truncate"
              style={{
                backgroundColor: c.palette.lightNeutral.hex,
                color: c.palette.darkNeutral.hex,
              }}
            >
              60% Neutral
            </div>
            <div
              className="w-[30%] px-3 flex items-center truncate text-white"
              style={{ backgroundColor: c.palette.primary.hex }}
            >
              30% Primary
            </div>
            <div
              className="w-[10%] px-1.5 flex items-center justify-center truncate"
              style={{
                backgroundColor: c.palette.accent.hex,
                color: c.palette.darkNeutral.hex,
              }}
            >
              10%
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {roles.map((roleKey) => {
              const entry = c.palette[roleKey];
              return (
                <div
                  key={roleKey}
                  className="py-4 first:pt-0 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                >
                  <div className="md:col-span-3 flex items-center gap-3">
                    <input
                      type="color"
                      value={normalizeHex(entry.hex)}
                      onChange={(e) =>
                        updateRole(roleKey, { hex: e.target.value.toUpperCase() })
                      }
                      aria-label={`Pick ${entry.label} color`}
                      className="w-10 h-10 rounded-lg border border-slate-200 cursor-pointer shrink-0 bg-white p-0.5"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">{entry.label}</div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {formatRgb(entry.hex)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:contents gap-2.5">
                    <div className="md:col-span-3">
                      <input
                        type="text"
                        value={entry.colorName}
                        onChange={(e) => updateRole(roleKey, { colorName: e.target.value })}
                        placeholder="Color name"
                        className="w-full px-3 py-2 text-xs font-medium bg-slate-50/60 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <input
                        type="text"
                        value={entry.hex}
                        onChange={(e) => updateRole(roleKey, { hex: e.target.value })}
                        onBlur={(e) => updateRole(roleKey, { hex: normalizeHex(e.target.value) })}
                        placeholder="#000000"
                        className="w-full px-3 py-2 text-xs font-mono bg-slate-50/60 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-4 flex items-center gap-2">
                    <input
                      type="text"
                      value={entry.usedFor}
                      onChange={(e) => updateRole(roleKey, { usedFor: e.target.value })}
                      placeholder="Used for..."
                      className="flex-1 px-3 py-2 text-xs bg-slate-50/60 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-emerald-600"
                    />
                    <span className="hidden lg:inline text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                      CMYK {formatCmyk(entry.hex)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={3}
        title="Contrast & legibility check"
        prompt="Verify readable text contrast and confirm colors to avoid."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'WCAG AA requires 4.5:1 for readable text. High contrast prevents eye strain.',
          example: 'Avoid neon blue and stark white; pair Dark Neutral text on Light Neutral.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Typography"
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[
              {
                label: 'Body text on light canvas',
                fg: c.palette.darkNeutral.hex,
                bg: c.palette.lightNeutral.hex,
                ratio: contrastDarkOnLight,
              },
              {
                label: 'White text on primary button',
                fg: '#FFFFFF',
                bg: c.palette.primary.hex,
                ratio: contrastWhiteOnPrimary,
              },
              {
                label: 'Dark text on accent',
                fg: c.palette.darkNeutral.hex,
                bg: c.palette.accent.hex,
                ratio: contrastDarkOnAccent,
              },
              {
                label: 'Accent isolation vs ground',
                fg: c.palette.accent.hex,
                bg: c.palette.lightNeutral.hex,
                ratio: accentVsNeutralPop,
              },
            ].map((pair) => {
              const grade = getWcagGrade(pair.ratio);
              return (
                <div
                  key={pair.label}
                  className="rounded-xl border border-slate-200/80 overflow-hidden bg-white"
                >
                  <div
                    className="px-4 py-3 text-sm font-semibold"
                    style={{ backgroundColor: pair.bg, color: pair.fg }}
                  >
                    Sample readable text
                  </div>
                  <div className="px-4 py-2.5 flex items-center justify-between text-xs border-t border-slate-100">
                    <span className="text-slate-600 truncate pr-2">{pair.label}</span>
                    <span
                      className={`font-mono font-semibold tabular-nums shrink-0 ${
                        grade.passAA ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {pair.ratio}:1 · {grade.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Colors to avoid
            </label>
            <input
              type="text"
              value={c.colorsToAvoid}
              onChange={(e) => updateColor({ colorsToAvoid: e.target.value })}
              placeholder="e.g. Competitor royal blue, harsh neon magenta..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
            />
          </div>
        </div>
      </QuestionBlock>
    </div>
  );
};
