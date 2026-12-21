import React, { useState } from 'react';
import { Check, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { HEALTH_CHECKS, ROLLOUT_WEEKS } from '../../data/brandCatalog';
import type { BrandCompany } from '../../types/brand';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
}

export const Section11Rollout: React.FC<Props> = ({ brand, onChange }) => {
  const r = brand.rollout;
  const [showHabitTrigger, setShowHabitTrigger] = useState(
    Boolean(r.implementationIntention?.trim())
  );

  const updateRollout = (patch: Partial<BrandCompany['rollout']>) => {
    onChange({
      ...brand,
      rollout: { ...r, ...patch },
    });
  };

  const toggleTask = (id: string) => {
    const exists = r.completedTasks.includes(id);
    updateRollout({
      completedTasks: exists
        ? r.completedTasks.filter((t) => t !== id)
        : [...r.completedTasks, id],
    });
  };

  const toggleHealth = (id: string) => {
    const exists = r.healthChecks.includes(id);
    updateRollout({
      healthChecks: exists
        ? r.healthChecks.filter((h) => h !== id)
        : [...r.healthChecks, id],
    });
  };

  const untickedHealth = HEALTH_CHECKS.filter((hc) => !r.healthChecks.includes(hc.id));

  return (
    <div className="space-y-8">
      {/* Four-Week Rollout Plan */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Four-week rollout plan</h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Launch steadily across four focused sprints without stalling on perfection.
            </p>
          </div>
          <div className="text-xs font-mono font-medium text-slate-600 tabular-nums">
            {r.completedTasks.length} / 16 tasks done
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {ROLLOUT_WEEKS.map((weekBlock) => {
            const doneCount = weekBlock.tasks.filter((t) =>
              r.completedTasks.includes(t.id)
            ).length;
            return (
              <div
                key={weekBlock.week}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                  <h4 className="text-sm font-semibold text-slate-900">{weekBlock.week}</h4>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {doneCount}/4
                  </span>
                </div>

                <div className="space-y-1.5">
                  {weekBlock.tasks.map((task) => {
                    const checked = r.completedTasks.includes(task.id);
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => toggleTask(task.id)}
                        className="w-full flex items-center gap-3 text-left py-2 group cursor-pointer min-h-[40px]"
                      >
                        <span
                          className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                            checked
                              ? 'bg-[#059669] border-[#059669] text-white'
                              : 'border-slate-300 bg-white group-hover:border-slate-500'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span
                          className={`text-sm ${
                            checked ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {task.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Optional Recurring Team Habit */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-3">
        <button
          type="button"
          onClick={() => setShowHabitTrigger((v) => !v)}
          className="w-full flex items-center justify-between text-left text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <span>Optional: set a recurring team brand check habit</span>
          {showHabitTrigger ? (
            <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>

        {showHabitTrigger && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500">
              Define a simple When, Where, and Who trigger so consistency becomes automatic.
            </p>
            <input
              type="text"
              value={r.implementationIntention || ''}
              onChange={(e) => updateRollout({ implementationIntention: e.target.value })}
              placeholder="e.g. Every Tuesday at 10:00 AM, [Owner] checks new assets against the Snapshot."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50/70 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
            />
          </div>
        )}
      </div>

      {/* Quarterly Brand Health Check */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">Quarterly brand health check</h3>
            <p className="text-sm text-slate-500 mt-0.5">
              Review every quarter. Anything unticked becomes your next priority.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Calendar className="w-4 h-4 text-slate-400" />
            <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
              Next review:
            </label>
            <input
              type="date"
              value={r.nextQuarterlyReview}
              onChange={(e) => updateRollout({ nextQuarterlyReview: e.target.value })}
              className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {HEALTH_CHECKS.map((hc) => {
            const checked = r.healthChecks.includes(hc.id);
            return (
              <button
                key={hc.id}
                type="button"
                onClick={() => toggleHealth(hc.id)}
                className={`p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer min-h-[48px] ${
                  checked
                    ? 'bg-emerald-50/60 border-emerald-500/60'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 mt-0.5 ${
                    checked
                      ? 'bg-[#059669] border-[#059669] text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                </span>
                <span className="text-sm text-slate-800">{hc.label}</span>
              </button>
            );
          })}
        </div>

        {untickedHealth.length > 0 && (
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-5 space-y-2">
            <div className="text-xs font-semibold text-emerald-700">
              Next priorities ({untickedHealth.length} remaining)
            </div>
            <ul className="space-y-1.5 text-xs text-slate-600">
              {untickedHealth.map((item) => (
                <li key={item.id}>
                  <span className="font-medium text-slate-900">{item.label}</span> — {item.priority}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
