import React, { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { ARCHETYPES, PERSONALITY_SCALES } from '../../data/brandCatalog';
import type { BrandCompany } from '../../types/brand';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section03Personality: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);

  const p = brand.personality;

  const updatePersonality = (patch: Partial<BrandCompany['personality']>) => {
    onChange({
      ...brand,
      personality: { ...p, ...patch },
    });
  };

  const toggleArchetype = (id: string) => {
    if (p.archetypes.includes(id)) {
      updatePersonality({ archetypes: p.archetypes.filter((a) => a !== id) });
    } else if (p.archetypes.length < 2) {
      updatePersonality({ archetypes: [...p.archetypes, id] });
    } else {
      updatePersonality({ archetypes: [p.archetypes[0], id] });
    }
  };

  const steps = [
    { title: 'Archetypes', isComplete: p.archetypes.length >= 1 },
    {
      title: 'Scales & 3 words',
      isComplete: p.words.filter((w) => w.trim()).length >= 3,
    },
    {
      title: 'Contrasts',
      isComplete: p.contrasts.some((c) => c.weAre.trim() && c.weAreNot.trim()),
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
        title="Choose one or two archetypes"
        prompt="Select your primary character archetype first, plus an optional supporting archetype (max 2)."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Archetypes give designers an instant shorthand. A Creator + Sage brand feels completely different from Rebel + Jester.',
          example: 'Primary: Creator (Imagines, makes) · Supporting: Sage (Informs, clarifies).',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ARCHETYPES.map((arch) => {
            const idx = p.archetypes.indexOf(arch.id);
            const selected = idx !== -1;
            return (
              <button
                key={arch.id}
                type="button"
                onClick={() => toggleArchetype(arch.id)}
                className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                  selected
                    ? 'border-slate-900 bg-slate-50/80'
                    : 'border-slate-200/80 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{arch.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{arch.desc}</div>
                  {selected && (
                    <div className="text-[11px] font-medium text-emerald-700 mt-1.5">
                      {idx === 0 ? 'Primary' : 'Supporting'}
                    </div>
                  )}
                </div>
                <div
                  className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 mt-0.5 ${
                    selected
                      ? 'bg-[#111827] border-[#111827] text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>
            );
          })}
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={3}
        title="Personality scales & three core words"
        prompt="Plot where your brand sits on each spectrum, then distill your personality into 3 words."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Scales anchor subjective discussions to concrete tensions like Traditional vs. Modern.',
          example: 'Words: Measured · Tactile · Unflappable.',
        }}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-8">
          <div className="space-y-5">
            {PERSONALITY_SCALES.map((scale) => {
              const current = p.scales[scale.key];
              return (
                <div
                  key={scale.key}
                  className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2.5 pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
                >
                  {/* Mobile shows left/right labels clearly above the 5 buttons */}
                  <div className="flex sm:hidden items-center justify-between text-xs font-medium text-slate-700">
                    <span>{scale.left}</span>
                    <span>{scale.right}</span>
                  </div>

                  <div className="hidden sm:block sm:col-span-3 text-sm font-medium text-slate-700 text-right">
                    {scale.left}
                  </div>
                  <div className="sm:col-span-6 flex items-center justify-between gap-2 sm:px-3">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          updatePersonality({
                            scales: { ...p.scales, [scale.key]: val },
                          })
                        }
                        aria-label={`${scale.left} to ${scale.right}: ${val} of 5`}
                        className={`w-10 h-10 sm:w-9 sm:h-9 rounded-full border text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                          current === val
                            ? 'bg-[#111827] border-[#111827] text-white font-semibold'
                            : 'bg-white border-slate-300 text-slate-500 hover:border-slate-500'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                  <div className="hidden sm:block sm:col-span-3 text-sm font-medium text-slate-700">
                    {scale.right}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Personality word {i + 1}
                </label>
                <input
                  type="text"
                  value={p.words[i]}
                  onChange={(e) => {
                    const next: [string, string, string] = [...p.words] as [string, string, string];
                    next[i] = e.target.value;
                    updatePersonality({ words: next });
                  }}
                  placeholder={`Word ${i + 1}`}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            ))}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={3}
        title="We are / We are not"
        prompt="Define your character by sharp contrast so teammates know where the boundary lies."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Guardrails prevent tone drift — “Warm, not casual” or “Confident, not arrogant” keeps copy consistent.',
          example: 'We are: Confident in our craft / We are not: Pretentious or exclusive.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Voice"
      >
        <div className="space-y-4">
          {p.contrasts.map((ct, idx) => (
            <div
              key={ct.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
            >
              <div className="md:col-span-5">
                <input
                  type="text"
                  value={ct.weAre}
                  onChange={(e) => {
                    const next = [...p.contrasts];
                    next[idx] = { ...ct, weAre: e.target.value };
                    updatePersonality({ contrasts: next });
                  }}
                  placeholder="We are... (e.g. Confident)"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div className="md:col-span-6 flex items-center gap-2">
                <input
                  type="text"
                  value={ct.weAreNot}
                  onChange={(e) => {
                    const next = [...p.contrasts];
                    next[idx] = { ...ct, weAreNot: e.target.value };
                    updatePersonality({ contrasts: next });
                  }}
                  placeholder="We are not... (e.g. Arrogant)"
                  className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {p.contrasts.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updatePersonality({
                        contrasts: p.contrasts.filter((c) => c.id !== ct.id),
                      })
                    }
                    className="md:hidden p-2 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer shrink-0"
                    aria-label="Remove contrast"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="hidden md:flex md:col-span-1 justify-end">
                {p.contrasts.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updatePersonality({
                        contrasts: p.contrasts.filter((c) => c.id !== ct.id),
                      })
                    }
                    className="p-2 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
          {p.contrasts.length < 5 && (
            <button
              type="button"
              onClick={() =>
                updatePersonality({
                  contrasts: [...p.contrasts, { id: `ct_${Date.now()}`, weAre: '', weAreNot: '' }],
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add contrast pair
            </button>
          )}
        </div>
      </QuestionBlock>
    </div>
  );
};
