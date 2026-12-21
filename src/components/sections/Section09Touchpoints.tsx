import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { TOOLKIT_CHECKLIST, TOUCHPOINT_LIST } from '../../data/brandCatalog';
import type { BrandCompany, TouchpointPriority } from '../../types/brand';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section09Touchpoints: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);
  const [showPeakEnd, setShowPeakEnd] = useState(
    Boolean(brand.touchpoints.peakMoment?.trim() || brand.touchpoints.endMoment?.trim())
  );

  const tp = brand.touchpoints;

  const updateTouchpoints = (patch: Partial<BrandCompany['touchpoints']>) => {
    onChange({
      ...brand,
      touchpoints: { ...tp, ...patch },
    });
  };

  const setPriority = (item: string, priority: TouchpointPriority) => {
    updateTouchpoints({
      items: { ...tp.items, [item]: priority },
    });
  };

  const toggleToolkit = (item: string) => {
    const exists = tp.toolkitChecklist.includes(item);
    updateTouchpoints({
      toolkitChecklist: exists
        ? tp.toolkitChecklist.filter((i) => i !== item)
        : [...tp.toolkitChecklist, item],
    });
  };

  const steps = [
    {
      title: 'Touchpoints',
      isComplete: Object.values(tp.items).some((v) => v === 'now' || v === 'later'),
    },
    {
      title: 'Rules & owner',
      isComplete: Boolean(tp.brandOwner.trim() && tp.simpleRules.trim()),
    },
    {
      title: 'Toolkit',
      isComplete: tp.toolkitChecklist.length >= 2,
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
        title="Prioritize where your identity shows up"
        prompt="Mark what you need NOW versus LATER so your rollout stays realistic."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Ship your 3–5 highest-traffic touchpoints first rather than trying to redo everything at once.',
          example: 'Now: Website, Social profiles, Email signature · Later: Signage, Merchandise.',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
          {TOUCHPOINT_LIST.map((item) => {
            const current = tp.items[item] || 'none';
            return (
              <div
                key={item}
                className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100"
              >
                <span className="text-sm font-medium text-slate-800 truncate">{item}</span>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg shrink-0">
                  {(['now', 'later', 'none'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(item, p)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                        current === p
                          ? p === 'now'
                            ? 'bg-[#059669] text-white'
                            : p === 'later'
                            ? 'bg-[#111827] text-white'
                            : 'bg-white text-slate-700 shadow-xs'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {p === 'none' ? 'Skip' : p}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={3}
        title="Stewardship & golden rules"
        prompt="Assign who approves brand work, where master files live, and 2–3 simple rules."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Clear ownership and 3 plain rules prevent brand drift without heavy bureaucracy.',
          example: 'Never stretch the logo. Always use our two fonts. Keep photos bright and natural.',
        }}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Who owns and approves the brand?
              </label>
              <input
                type="text"
                value={tp.brandOwner}
                onChange={(e) => updateTouchpoints({ brandOwner: e.target.value })}
                placeholder="Name and role of approver"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Where will brand files live?
              </label>
              <input
                type="text"
                value={tp.filesLocation}
                onChange={(e) => updateTouchpoints({ filesLocation: e.target.value })}
                placeholder="Shared drive or folder URL"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-700">
              Simple rules everyone should follow
            </label>
            <textarea
              rows={3}
              value={tp.simpleRules}
              onChange={(e) => updateTouchpoints({ simpleRules: e.target.value })}
              placeholder="e.g. Never stretch the logo. Always use our two fonts. Keep photos bright and natural."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowPeakEnd((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showPeakEnd ? 'rotate-180' : ''}`}
              />
              {showPeakEnd
                ? 'Hide signature Peak-End moments'
                : 'Optional: design signature Peak & Ending customer moments'}
            </button>

            {showPeakEnd && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Signature peak moment
                  </label>
                  <input
                    type="text"
                    value={tp.peakMoment || ''}
                    onChange={(e) => updateTouchpoints({ peakMoment: e.target.value })}
                    placeholder="e.g. Unboxing card or welcome surprise"
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Signature ending moment
                  </label>
                  <input
                    type="text"
                    value={tp.endMoment || ''}
                    onChange={(e) => updateTouchpoints({ endMoment: e.target.value })}
                    placeholder="e.g. Thoughtful 30-day check-in"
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
        total={3}
        title="Brand toolkit checklist"
        prompt="Track which core brand assets are packaged and ready for your team."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'You can export your SVG/PNG logos, color codes, and Brand Snapshot directly from this workspace.',
          example: 'Check off Logo files, Color codes, and Short brand guidelines doc once exported.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="View Brand Snapshot"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {TOOLKIT_CHECKLIST.map((item) => {
            const checked = tp.toolkitChecklist.includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleToolkit(item)}
                className={`px-4 py-3 rounded-xl border text-sm font-medium text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                  checked
                    ? 'bg-emerald-50 border-emerald-600/60 text-emerald-950'
                    : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                }`}
              >
                <span>{item}</span>
                <div
                  className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                    checked
                      ? 'bg-[#059669] border-[#059669] text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                </div>
              </button>
            );
          })}
        </div>
      </QuestionBlock>
    </div>
  );
};
