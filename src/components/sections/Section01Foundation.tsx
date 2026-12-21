import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { BrandCompany } from '../../types/brand';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section01Foundation: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);

  const f = brand.foundation;

  const updateFoundation = (patch: Partial<BrandCompany['foundation']>) => {
    onChange({
      ...brand,
      foundation: { ...f, ...patch },
    });
  };

  const steps = [
    { title: 'Purpose', isComplete: Boolean(f.purpose.trim()) },
    { title: 'Mission', isComplete: Boolean(f.mission.trim()) },
    { title: 'Vision', isComplete: Boolean(f.vision.trim()) },
    {
      title: 'Core values',
      isComplete: f.coreValues.filter((v) => v.value.trim()).length >= 3,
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
        total={4}
        title="Purpose"
        prompt="Why does your company exist beyond making money?"
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Every visual and verbal choice later in this workbook anchors back to why you exist.',
          example: 'To make healthy, whole-ingredient food effortless for busy families.',
          tip: 'Ask: what meaningful loss would customers feel if we vanished tomorrow?',
        }}
        starterTemplates={[
          {
            label: 'Eliminate friction',
            value: `Exist to make [everyday frustration] effortless and calm for [who you serve].`,
          },
          {
            label: 'Raise the standard',
            value: `Replace disposable, confusing [category] with honest craft built to last.`,
          },
        ]}
        onApplyStarter={(val) => updateFoundation({ purpose: val })}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <textarea
          rows={4}
          value={f.purpose}
          onChange={(e) => updateFoundation({ purpose: e.target.value })}
          placeholder="Write your company’s underlying purpose..."
          className="w-full px-4 py-3.5 text-sm sm:text-[15px] bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
        />
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={4}
        title="Mission"
        prompt="What do you do, for whom, and how?"
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Mission turns your purpose into concrete action so designers and writers know what you actually deliver.',
          example:
            'We craft modular brass and anodized aluminum desk lamps for architects, writers, and independent studios.',
        }}
        starterTemplates={[
          {
            label: 'We build [X] for [Y]',
            value: `We build [core product/service] for [specific audience] by [distinct method or principle].`,
          },
        ]}
        onApplyStarter={(val) => updateFoundation({ mission: val })}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <textarea
          rows={4}
          value={f.mission}
          onChange={(e) => updateFoundation({ mission: e.target.value })}
          placeholder="Describe what you make or deliver, who benefits, and your distinct approach..."
          className="w-full px-4 py-3.5 text-sm sm:text-[15px] bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
        />
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={4}
        title="Vision"
        prompt="What does the world look like if you succeed?"
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Vision sets your long-term horizon so your brand feels ambitious enough to grow into over 3–5 years.',
          example:
            'Workspaces free of harsh glare and disposable plastic, lit by objects repaired and kept for decades.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <textarea
          rows={4}
          value={f.vision}
          onChange={(e) => updateFoundation({ vision: e.target.value })}
          placeholder="Paint a crisp picture of the future you are helping create..."
          className="w-full px-4 py-3.5 text-sm sm:text-[15px] bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
        />
      </QuestionBlock>

      <QuestionBlock
        index={3}
        total={4}
        title="Core values"
        prompt="Pick 3 to 5 values and describe what each looks like in real behavior, not just a word."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Single words like “Quality” are vague. Observable behavior turns values into practical brand rules.',
          example:
            'Repairable longevity -> Zero glued enclosures; standard fasteners and replaceable modules.',
        }}
        isComplete={steps[3].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Audience"
      >
        <div className="space-y-4">
          {f.coreValues.map((cv, idx) => (
            <div
              key={cv.id}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center pb-4 border-b border-slate-100 last:border-b-0 last:pb-0"
            >
              <div className="md:col-span-4">
                <input
                  type="text"
                  value={cv.value}
                  onChange={(e) => {
                    const next = [...f.coreValues];
                    next[idx] = { ...cv, value: e.target.value };
                    updateFoundation({ coreValues: next });
                  }}
                  placeholder={`Value ${idx + 1} (e.g. Radical clarity)`}
                  className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div className="md:col-span-7 flex items-center gap-2">
                <input
                  type="text"
                  value={cv.behavior}
                  onChange={(e) => {
                    const next = [...f.coreValues];
                    next[idx] = { ...cv, behavior: e.target.value };
                    updateFoundation({ coreValues: next });
                  }}
                  placeholder="What this looks like in daily behavior..."
                  className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {f.coreValues.length > 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      updateFoundation({
                        coreValues: f.coreValues.filter((item) => item.id !== cv.id),
                      });
                    }}
                    className="md:hidden p-2.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer shrink-0"
                    aria-label="Remove value"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="hidden md:flex md:col-span-1 justify-end">
                {f.coreValues.length > 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      updateFoundation({
                        coreValues: f.coreValues.filter((item) => item.id !== cv.id),
                      });
                    }}
                    className="p-2.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                    title="Remove value"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}

          {f.coreValues.length < 5 && (
            <button
              type="button"
              onClick={() =>
                updateFoundation({
                  coreValues: [
                    ...f.coreValues,
                    { id: `v_${Date.now()}`, value: '', behavior: '' },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add 5th core value
            </button>
          )}
        </div>
      </QuestionBlock>
    </div>
  );
};
