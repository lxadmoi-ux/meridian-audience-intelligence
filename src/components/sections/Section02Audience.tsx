import React, { useState } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import type { BrandCompany } from '../../types/brand';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section02Audience: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);
  const [showJtbd, setShowJtbd] = useState(
    Boolean(
      brand.audience.jobsToBeDone?.functional?.trim() ||
        brand.audience.jobsToBeDone?.emotional?.trim() ||
        brand.audience.jobsToBeDone?.social?.trim()
    )
  );

  const a = brand.audience;

  const updateAudience = (patch: Partial<BrandCompany['audience']>) => {
    onChange({
      ...brand,
      audience: { ...a, ...patch },
    });
  };

  const steps = [
    { title: 'Primary audience', isComplete: Boolean(a.primaryAudience.trim()) },
    {
      title: 'Needs & outcome',
      isComplete: Boolean(a.needsOrWants.trim() && a.frustrations.trim()),
    },
    {
      title: 'Competitors',
      isComplete: a.competitors.some((c) => c.name.trim()),
    },
    {
      title: 'Positioning',
      isComplete: Boolean(
        a.positioning.targetAudience.trim() && a.positioning.keyBenefit.trim()
      ),
    },
  ];

  const liveStatement = `For ${a.positioning.targetAudience || '[target audience]'} who need ${
    a.positioning.problem || '[their problem]'
  }, ${brand.name} is the ${a.positioning.category || '[category]'} that ${
    a.positioning.keyBenefit || '[key benefit]'
  } because ${a.positioning.reasonToBelieve || '[reason to believe]'}.`;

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
        total={4}
        title="Your primary audience"
        prompt="Who are they? Describe their role, age range, situation, and values."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Narrowing down makes typography, tone, and photography obvious instead of generic.',
          example:
            'Independent architects and product designers (28–52) upgrading a home or studio workspace.',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <textarea
          rows={4}
          value={a.primaryAudience}
          onChange={(e) => updateAudience({ primaryAudience: e.target.value })}
          placeholder="Describe the core person who buys from or champions your brand..."
          className="w-full px-4 py-3.5 text-sm sm:text-[15px] bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
        />
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={4}
        title="Needs, frustrations & transformation"
        prompt="Capture what they want today, what blocks them, and what shifts after meeting your brand."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Great headlines speak directly to frustrations and promise a clear emotional shift.',
          example:
            'Frustrated by flimsy plastic tools -> After meeting us they feel calm confidence and bookmark our spec sheet.',
        }}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                What they need or want
              </label>
              <textarea
                rows={3}
                value={a.needsOrWants}
                onChange={(e) => updateAudience({ needsOrWants: e.target.value })}
                placeholder="Core desire or practical outcome..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                What frustrates them today
              </label>
              <textarea
                rows={3}
                value={a.frustrations}
                onChange={(e) => updateAudience({ frustrations: e.target.value })}
                placeholder="Pain points with existing options..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                After meeting us they think
              </label>
              <input
                type="text"
                value={a.afterThink}
                onChange={(e) => updateAudience({ afterThink: e.target.value })}
                placeholder="e.g. Built to last"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">They feel</label>
              <input
                type="text"
                value={a.afterFeel}
                onChange={(e) => updateAudience({ afterFeel: e.target.value })}
                placeholder="e.g. Assured, relieved"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">They do</label>
              <input
                type="text"
                value={a.afterDo}
                onChange={(e) => updateAudience({ afterDo: e.target.value })}
                placeholder="e.g. Book a demo"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Progressive Disclosure: Optional Behavioral Depth */}
          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowJtbd((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showJtbd ? 'rotate-180' : ''}`}
              />
              {showJtbd
                ? 'Hide deeper motivators (Jobs-to-be-Done)'
                : 'Optional: map functional, emotional & social motivators'}
            </button>

            {showJtbd && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Functional job
                  </label>
                  <input
                    type="text"
                    value={a.jobsToBeDone?.functional || ''}
                    onChange={(e) =>
                      updateAudience({
                        jobsToBeDone: {
                          functional: e.target.value,
                          emotional: a.jobsToBeDone?.emotional || '',
                          social: a.jobsToBeDone?.social || '',
                        },
                      })
                    }
                    placeholder="Practical task..."
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Emotional job
                  </label>
                  <input
                    type="text"
                    value={a.jobsToBeDone?.emotional || ''}
                    onChange={(e) =>
                      updateAudience({
                        jobsToBeDone: {
                          functional: a.jobsToBeDone?.functional || '',
                          emotional: e.target.value,
                          social: a.jobsToBeDone?.social || '',
                        },
                      })
                    }
                    placeholder="How they feel inside..."
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Social job
                  </label>
                  <input
                    type="text"
                    value={a.jobsToBeDone?.social || ''}
                    onChange={(e) =>
                      updateAudience({
                        jobsToBeDone: {
                          functional: a.jobsToBeDone?.functional || '',
                          emotional: a.jobsToBeDone?.emotional || '',
                          social: e.target.value,
                        },
                      })
                    }
                    placeholder="Signal to peers..."
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={4}
        title="Competitors or alternatives"
        prompt="List 2 to 4 alternatives customers consider, what they do well, and how you differ."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Knowing category clichés stops your brand from blending into competitors.',
          example:
            'Dyson -> Good sensor engineering -> We use warm tactile brass instead of clinical plastic.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-4">
          {a.competitors.map((comp, idx) => (
            <div
              key={comp.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
            >
              <div className="md:col-span-3 flex items-center gap-2">
                <input
                  type="text"
                  value={comp.name}
                  onChange={(e) => {
                    const next = [...a.competitors];
                    next[idx] = { ...comp, name: e.target.value };
                    updateAudience({ competitors: next });
                  }}
                  placeholder={`Competitor ${idx + 1}`}
                  className="flex-1 px-3 py-2.5 text-sm font-medium bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {a.competitors.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateAudience({
                        competitors: a.competitors.filter((c) => c.id !== comp.id),
                      })
                    }
                    className="md:hidden p-2 text-slate-400 hover:text-red-600 rounded-lg cursor-pointer shrink-0"
                    aria-label="Remove competitor"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  value={comp.whatTheyDoWell}
                  onChange={(e) => {
                    const next = [...a.competitors];
                    next[idx] = { ...comp, whatTheyDoWell: e.target.value };
                    updateAudience({ competitors: next });
                  }}
                  placeholder="What they do well"
                  className="w-full px-3 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  value={comp.howWeAreDifferent}
                  onChange={(e) => {
                    const next = [...a.competitors];
                    next[idx] = { ...comp, howWeAreDifferent: e.target.value };
                    updateAudience({ competitors: next });
                  }}
                  placeholder="How we are different"
                  className="w-full px-3 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div className="hidden md:flex md:col-span-1 justify-end pt-1">
                {a.competitors.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateAudience({
                        competitors: a.competitors.filter((c) => c.id !== comp.id),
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

          {a.competitors.length < 5 && (
            <button
              type="button"
              onClick={() =>
                updateAudience({
                  competitors: [
                    ...a.competitors,
                    { id: `c_${Date.now()}`, name: '', whatTheyDoWell: '', howWeAreDifferent: '' },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add competitor
            </button>
          )}
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={3}
        total={4}
        title="Positioning statement"
        prompt="Fill in the blanks below, then read the sentence aloud. Does it sound unmistakably like you?"
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'This formula aligns founders, designers, and writers around a single clear claim.',
          example:
            'For studio professionals who need glare-free task lighting, Kestrel is the architectural studio that pairs machined aluminum with 97+ CRI optics because every unit is serialized and modular.',
        }}
        isComplete={steps[3].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Personality"
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                For (target audience)
              </label>
              <input
                type="text"
                value={a.positioning.targetAudience}
                onChange={(e) =>
                  updateAudience({
                    positioning: { ...a.positioning, targetAudience: e.target.value },
                  })
                }
                placeholder="e.g. independent creative studios"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Who need (their problem)
              </label>
              <input
                type="text"
                value={a.positioning.problem}
                onChange={(e) =>
                  updateAudience({
                    positioning: { ...a.positioning, problem: e.target.value },
                  })
                }
                placeholder="e.g. reliable brand documentation"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                {brand.name} is the (category)
              </label>
              <input
                type="text"
                value={a.positioning.category}
                onChange={(e) =>
                  updateAudience({
                    positioning: { ...a.positioning, category: e.target.value },
                  })
                }
                placeholder="e.g. brand identity platform"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                That (key benefit)
              </label>
              <input
                type="text"
                value={a.positioning.keyBenefit}
                onChange={(e) =>
                  updateAudience({
                    positioning: { ...a.positioning, keyBenefit: e.target.value },
                  })
                }
                placeholder="e.g. unifies strategy and visuals in one place"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Because (your reason to believe)
            </label>
            <input
              type="text"
              value={a.positioning.reasonToBelieve}
              onChange={(e) =>
                updateAudience({
                  positioning: { ...a.positioning, reasonToBelieve: e.target.value },
                })
              }
              placeholder="Concrete proof behind your promise..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-5 space-y-1.5">
            <div className="text-xs font-medium text-emerald-700">Live positioning statement</div>
            <p className="text-sm sm:text-[15px] leading-relaxed text-slate-900">{liveStatement}</p>
          </div>
        </div>
      </QuestionBlock>
    </div>
  );
};
