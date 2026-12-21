import React, { useState } from 'react';
import { HelpCircle, ChevronRight, ChevronLeft, Check, Sparkles } from 'lucide-react';
import type { HintMetadata } from '../types/brand';

export interface StarterTemplate {
  label: string;
  value: string;
}

interface QuestionBlockProps {
  index: number;
  total: number;
  title: string;
  prompt: string;
  hint: HintMetadata;
  isComplete: boolean;
  mode: 'guided' | 'sheet';
  activeIndex: number;
  onStepChange: (nextIndex: number) => void;
  onNextSection?: () => void;
  nextSectionLabel?: string;
  anchorContext?: string;
  starterTemplates?: StarterTemplate[];
  onApplyStarter?: (value: string) => void;
  children: React.ReactNode;
}

export const QuestionBlock: React.FC<QuestionBlockProps> = ({
  index,
  total,
  title,
  prompt,
  hint,
  isComplete,
  mode,
  activeIndex,
  onStepChange,
  onNextSection,
  nextSectionLabel,
  anchorContext,
  starterTemplates,
  onApplyStarter,
  children,
}) => {
  // Default closed so users see the question & field directly without visual noise
  const [hintOpen, setHintOpen] = useState(false);

  if (mode === 'guided' && index !== activeIndex) {
    return null;
  }

  const isLastInSection = index === total - 1;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (mode !== 'guided') return;
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isLastInSection) {
        onStepChange(index + 1);
      } else if (onNextSection) {
        onNextSection();
      }
    }
  };

  return (
    <section
      onKeyDown={handleKeyDown}
      className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-8 md:p-10 transition-colors"
    >
      {anchorContext && (
        <div className="mb-4 text-xs text-slate-400 truncate">{anchorContext}</div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-slate-100">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
            <span>
              Step {index + 1} of {total}
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={
                hint.necessity === 'Essential'
                  ? 'text-emerald-700 font-medium'
                  : 'text-slate-500'
              }
            >
              {hint.necessity}
            </span>
            {isComplete && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <Check className="w-3.5 h-3.5" />
                  Done
                </span>
              </>
            )}
          </div>
          <h3 className="text-xl sm:text-2xl font-semibold text-slate-900 tracking-tight text-balance">
            {title}
          </h3>
          <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">{prompt}</p>
        </div>

        <button
          type="button"
          onClick={() => setHintOpen((prev) => !prev)}
          className="self-start inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 border border-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          aria-expanded={hintOpen}
        >
          <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
          {hintOpen ? 'Hide example' : 'Example & tips'}
        </button>
      </div>

      {hintOpen && (
        <div className="mt-6 rounded-xl bg-slate-50/80 p-5 text-sm space-y-3">
          <p className="text-slate-600 leading-relaxed text-[13px]">{hint.whyItMatters}</p>
          <p className="text-slate-800 text-[13px] pt-2 border-t border-slate-200/70">
            <span className="font-medium text-slate-900">Example: </span>
            {hint.example}
          </p>
          {hint.tip && (
            <p className="text-xs text-slate-500">
              <span className="font-medium text-slate-700">Tip: </span>
              {hint.tip}
            </p>
          )}
          {starterTemplates && starterTemplates.length > 0 && onApplyStarter && (
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Sparkles className="w-3 h-3 text-emerald-700" />
                Starters:
              </span>
              {starterTemplates.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => onApplyStarter(tpl.value)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-7">{children}</div>

      {mode === 'guided' && (
        <div className="mt-9 pt-6 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onStepChange(Math.max(0, index - 1))}
            disabled={index === 0}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          <div className="flex items-center justify-end gap-4 w-full sm:w-auto">
            <span className="hidden md:inline text-xs text-slate-400">
              Ctrl/Cmd + Enter
            </span>
            {!isLastInSection ? (
              <button
                type="button"
                onClick={() => onStepChange(index + 1)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-6 py-2.5 text-sm font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                Next step
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              onNextSection && (
                <button
                  type="button"
                  onClick={onNextSection}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-6 py-2.5 text-sm font-semibold text-white bg-[#059669] hover:bg-[#047857] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                >
                  {nextSectionLabel || 'Continue'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              )
            )}
          </div>
        </div>
      )}
    </section>
  );
};

interface GuidedStepBarProps {
  steps: { title: string; isComplete: boolean }[];
  activeIndex: number;
  mode: 'guided' | 'sheet';
  onModeChange: (mode: 'guided' | 'sheet') => void;
  onSelectStep: (idx: number) => void;
}

export const GuidedStepBar: React.FC<GuidedStepBarProps> = ({
  steps,
  activeIndex,
  mode,
  onModeChange,
  onSelectStep,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
      <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0">
        {steps.map((s, idx) => {
          const isCurrent = mode === 'guided' && idx === activeIndex;
          return (
            <button
              key={s.title}
              type="button"
              onClick={() => {
                if (mode !== 'guided') onModeChange('guided');
                onSelectStep(idx);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                isCurrent
                  ? 'bg-[#111827] text-white'
                  : s.isComplete
                  ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-white border border-slate-200/80 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="tabular-nums opacity-75">{idx + 1}.</span>
              <span className="truncate max-w-[140px]">{s.title}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg shrink-0 self-start sm:self-auto">
        <button
          type="button"
          onClick={() => onModeChange('guided')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            mode === 'guided'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Step-by-step
        </button>
        <button
          type="button"
          onClick={() => onModeChange('sheet')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            mode === 'sheet'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All steps
        </button>
      </div>
    </div>
  );
};
