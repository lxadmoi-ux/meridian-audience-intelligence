import React, { useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { PERSUASION_LEVERS, TONE_WORDS } from '../../data/brandCatalog';
import type { BrandCompany } from '../../types/brand';
import { analyzeProseClarity } from '../../utils/clarity';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section04Voice: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);
  const [showLevers, setShowLevers] = useState(
    Boolean((brand.voice.persuasionLevers || []).length > 0)
  );

  const v = brand.voice;

  const updateVoice = (patch: Partial<BrandCompany['voice']>) => {
    onChange({
      ...brand,
      voice: { ...v, ...patch },
    });
  };

  const toggleTone = (word: string) => {
    const exists = v.toneWords.includes(word);
    if (exists) {
      updateVoice({ toneWords: v.toneWords.filter((w) => w !== word) });
    } else if (v.toneWords.length < 5) {
      updateVoice({ toneWords: [...v.toneWords, word] });
    }
  };

  const toggleLever = (id: string) => {
    const current = v.persuasionLevers || [];
    const exists = current.includes(id);
    if (exists) {
      updateVoice({ persuasionLevers: current.filter((x) => x !== id) });
    } else if (current.length < 3) {
      updateVoice({ persuasionLevers: [...current, id] });
    }
  };

  const pitchClarity = analyzeProseClarity(v.thirtySecondPitch);

  const steps = [
    { title: 'Tone & vocabulary', isComplete: v.toneWords.length >= 2 },
    { title: 'Brand sentence', isComplete: Boolean(v.brandSentence.trim()) },
    { title: 'Taglines & proof', isComplete: v.taglineIdeas.some((t) => t.trim()) },
    { title: '30-second pitch', isComplete: Boolean(v.thirtySecondPitch.trim()) },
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
        title="Tone words & vocabulary"
        prompt="Select 3 to 5 tone words that fit, plus words you deliberately embrace or avoid."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'A clear vocabulary guardrail saves hours when writing headlines, onboarding emails, or briefs.',
          example: 'Tone: Calm, Direct, Honest · Avoid: Revolutionary, game-changing, disrupt.',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {TONE_WORDS.map((word) => {
              const selected = v.toneWords.includes(word);
              return (
                <button
                  key={word}
                  type="button"
                  onClick={() => toggleTone(word)}
                  className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between transition-colors cursor-pointer min-h-[42px] ${
                    selected
                      ? 'bg-[#111827] border-[#111827] text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className="truncate">{word}</span>
                  {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Words and phrases we use
              </label>
              <textarea
                rows={3}
                value={v.wordsToUse}
                onChange={(e) => updateVoice({ wordsToUse: e.target.value })}
                placeholder="Natural phrases that reinforce your tone..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Words and phrases we avoid
              </label>
              <textarea
                rows={3}
                value={v.wordsToAvoid}
                onChange={(e) => updateVoice({ wordsToAvoid: e.target.value })}
                placeholder="Clichés, hype, or jargon that break character..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={4}
        title="One sentence that sounds like your brand"
        prompt="Write a welcome line, greeting, or hero micro-copy that captures your voice instantly."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Testing your tone in a single real sentence exposes robotic wording right away.',
          example: 'Good light disappears into your work — you only notice how clear the page feels.',
        }}
        isComplete={steps[1].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <textarea
          rows={4}
          value={v.brandSentence}
          onChange={(e) => updateVoice({ brandSentence: e.target.value })}
          placeholder="e.g. Welcome in. Tell us what you are building and we will handle the rest."
          className="w-full px-4 py-3.5 text-sm sm:text-[15px] bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
        />
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={4}
        title="Tagline ideas & key messages"
        prompt="Draft up to 3 tagline options (mark one Primary), plus 3 core claims backed by proof."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Your primary tagline appears across your Logo Lockup, Collateral, and Brand Snapshot.',
          example: 'Tagline: Precision light for quiet work · Proof: Lab-tested 97+ CRI spectrum.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-7">
          <div className="space-y-3">
            <span className="block text-xs font-medium text-slate-700">
              Tagline candidates
            </span>
            {[0, 1, 2].map((idx) => {
              const isSelected = v.selectedTaglineIndex === idx;
              return (
                <div key={idx} className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateVoice({ selectedTaglineIndex: idx })}
                    className={`self-start sm:self-auto px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isSelected
                        ? 'bg-[#059669] border-[#059669] text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {isSelected ? 'Primary' : `Option ${idx + 1}`}
                  </button>
                  <input
                    type="text"
                    value={v.taglineIdeas[idx]}
                    onChange={(e) => {
                      const next: [string, string, string] = [...v.taglineIdeas] as [
                        string,
                        string,
                        string,
                      ];
                      next[idx] = e.target.value;
                      updateVoice({ taglineIdeas: next });
                    }}
                    placeholder={`Tagline idea ${idx + 1}`}
                    className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              );
            })}
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <span className="block text-xs font-medium text-slate-700">
              Three key messages (each with proof)
            </span>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {v.keyMessages.map((km, idx) => (
                <div key={km.id} className="space-y-2">
                  <input
                    type="text"
                    value={km.message}
                    onChange={(e) => {
                      const next = [...v.keyMessages];
                      next[idx] = { ...km, message: e.target.value };
                      updateVoice({ keyMessages: next });
                    }}
                    placeholder={`Key message ${idx + 1}`}
                    className="w-full px-3.5 py-2.5 text-sm font-medium bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                  <textarea
                    rows={2}
                    value={km.proof}
                    onChange={(e) => {
                      const next = [...v.keyMessages];
                      next[idx] = { ...km, proof: e.target.value };
                      updateVoice({ keyMessages: next });
                    }}
                    placeholder="Proof or evidence..."
                    className="w-full px-3.5 py-2 text-xs bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Progressive Disclosure: Optional Persuasion Levers */}
          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowLevers((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showLevers ? 'rotate-180' : ''}`}
              />
              {showLevers
                ? 'Hide persuasion & trust levers'
                : 'Optional: choose up to 3 trust & persuasion levers'}
            </button>

            {showLevers && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {PERSUASION_LEVERS.map((lever) => {
                  const selected = (v.persuasionLevers || []).includes(lever.id);
                  return (
                    <button
                      key={lever.id}
                      type="button"
                      onClick={() => toggleLever(lever.id)}
                      className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                        selected
                          ? 'border-slate-900 bg-slate-50'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">{lever.label}</span>
                        {selected && <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">{lever.principle}</p>
                      {selected && (
                        <p className="text-[11px] text-emerald-800 pt-1">
                          Copy cue: {lever.copyCue}
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={3}
        total={4}
        title="Your 30-second pitch"
        prompt="Combine who you help, what you make, and why it matters into one natural paragraph."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Every founder, sales call, and About page needs a crisp 50–75 word explanation.',
          example:
            'We make architectural desk lighting for people who spend eight hours a day thinking at a desk...',
          tip: 'Sentences averaging 12–16 words are understood effortlessly on a first listen.',
        }}
        isComplete={steps[3].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Logo"
      >
        <div className="space-y-3">
          <textarea
            rows={4}
            value={v.thirtySecondPitch}
            onChange={(e) => updateVoice({ thirtySecondPitch: e.target.value })}
            placeholder="Write how you introduce the company in 30 seconds..."
            className="w-full px-4 py-3.5 text-sm sm:text-[15px] bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
            <span>
              Reading ease: <strong className="text-slate-800">{pitchClarity.readabilityLabel}</strong>
              {pitchClarity.words > 0 && ` · avg ${pitchClarity.avgWordsPerSentence} words/sentence`}
            </span>
            <span>
              {pitchClarity.words} words (target: 45–80)
            </span>
          </div>
        </div>
      </QuestionBlock>
    </div>
  );
};
