import React, { useState } from 'react';
import { Check, Plus, Trash2, Upload, X } from 'lucide-react';
import {
  GRAPHIC_ELEMENTS,
  ILLUSTRATION_STYLES,
  PHOTOGRAPHY_STYLES,
} from '../../data/brandCatalog';
import type { BrandCompany, MoodboardSlot } from '../../types/brand';
import { GuidedStepBar, QuestionBlock } from '../QuestionBlock';

interface Props {
  brand: BrandCompany;
  onChange: (updated: BrandCompany) => void;
  onNextSection: () => void;
}

export const Section08Imagery: React.FC<Props> = ({ brand, onChange, onNextSection }) => {
  const [mode, setMode] = useState<'guided' | 'sheet'>('guided');
  const [activeIndex, setActiveIndex] = useState(0);
  const [newLink, setNewLink] = useState('');

  const im = brand.imagery;

  const updateImagery = (patch: Partial<BrandCompany['imagery']>) => {
    onChange({
      ...brand,
      imagery: { ...im, ...patch },
    });
  };

  const toggleItem = (
    key: 'photographyStyles' | 'illustrationStyles' | 'graphicElements',
    val: string
  ) => {
    const list = im[key];
    updateImagery({
      [key]: list.includes(val) ? list.filter((i) => i !== val) : [...list, val],
    });
  };

  const updateSlot = (idx: number, patch: Partial<MoodboardSlot>) => {
    const next = [...im.moodboard];
    next[idx] = { ...next[idx], ...patch };
    updateImagery({ moodboard: next });
  };

  const handleUploadImage = (idx: number, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          updateSlot(idx, { imageUrl: dataUrl });
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const steps = [
    {
      title: 'Visual styles',
      isComplete: im.photographyStyles.length >= 1 || im.illustrationStyles.length >= 1,
    },
    { title: 'Subjects & links', isComplete: Boolean(im.subjectsWeShow.trim()) },
    {
      title: 'Moodboard',
      isComplete: im.moodboard.some((m) => m.imageUrl || m.swatchHex || m.note.trim()),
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
        title="Photography, illustration & graphic elements"
        prompt="Select the visual styles that belong in your brand world."
        hint={{
          necessity: 'Essential',
          whyItMatters:
            'Picking one clear photography and graphic lane keeps social posts, slides, and web pages unified.',
          example: 'Photography: Studio + Product close-up · Illustration: Line art.',
        }}
        isComplete={steps[0].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
      >
        <div className="space-y-6">
          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-700">Photography style</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PHOTOGRAPHY_STYLES.map((s) => {
                const checked = im.photographyStyles.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleItem('photographyStyles', s)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${
                      checked
                        ? 'bg-[#111827] border-[#111827] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span className="truncate">{s}</span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-700">Illustration style</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {ILLUSTRATION_STYLES.map((s) => {
                const checked = im.illustrationStyles.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleItem('illustrationStyles', s)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${
                      checked
                        ? 'bg-[#111827] border-[#111827] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span className="truncate">{s}</span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-700">Graphic elements</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {GRAPHIC_ELEMENTS.map((s) => {
                const checked = im.graphicElements.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => toggleItem('graphicElements', s)}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between cursor-pointer ${
                      checked
                        ? 'bg-[#111827] border-[#111827] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <span className="truncate">{s}</span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={1}
        total={3}
        title="Subjects, guardrails & reference links"
        prompt="Define what scenes belong in your visuals, what you reject, and save inspiration links."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'Listing what you never show stops off-brand stock clichés from sneaking into pitch decks.',
          example: 'Show: Real craftspeople & natural window shadows. Never show: Staged handshakes.',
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
                Subjects and scenes we show
              </label>
              <textarea
                rows={3}
                value={im.subjectsWeShow}
                onChange={(e) => updateImagery({ subjectsWeShow: e.target.value })}
                placeholder="Real moments, environments, materials..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                What we never show
              </label>
              <textarea
                rows={3}
                value={im.whatWeNeverShow}
                onChange={(e) => updateImagery({ whatWeNeverShow: e.target.value })}
                placeholder="Stock clichés, lighting styles, or motifs to ban..."
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <span className="block text-xs font-medium text-slate-700">
              Reference links (optional)
            </span>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={newLink}
                onChange={(e) => setNewLink(e.target.value)}
                placeholder="https://..."
                className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50/60 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-600"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newLink.trim()) return;
                  updateImagery({ referenceLinks: [...im.referenceLinks, newLink.trim()] });
                  setNewLink('');
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#111827] hover:bg-slate-800 rounded-xl cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add link
              </button>
            </div>
            {im.referenceLinks.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {im.referenceLinks.map((link, idx) => (
                  <li
                    key={`${link}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs"
                  >
                    <a
                      href={link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-700 hover:underline truncate"
                    >
                      {link}
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        updateImagery({
                          referenceLinks: im.referenceLinks.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </QuestionBlock>

      <QuestionBlock
        index={2}
        total={3}
        title="Digital 6-frame moodboard"
        prompt="Upload reference images or pair palette swatches with short art-direction notes."
        hint={{
          necessity: 'Recommended',
          whyItMatters:
            'A 6-frame moodboard turns abstract adjectives into a clear visual brief.',
          example: 'Frame 1: Bead-blasted charcoal texture · Frame 2: Morning window shadow.',
        }}
        isComplete={steps[2].isComplete}
        mode={mode}
        activeIndex={activeIndex}
        onStepChange={setActiveIndex}
        onNextSection={onNextSection}
        nextSectionLabel="Continue to Touchpoints"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {im.moodboard.map((slot, idx) => (
            <div
              key={slot.id}
              className="border border-slate-200/80 rounded-xl overflow-hidden bg-white flex flex-col"
            >
              <div
                className="h-32 relative flex items-center justify-center border-b border-slate-100 overflow-hidden"
                style={{
                  backgroundColor: slot.swatchHex || brand.color.palette.lightNeutral.hex,
                }}
              >
                {slot.imageUrl ? (
                  <>
                    <img
                      src={slot.imageUrl}
                      alt={slot.title}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => updateSlot(idx, { imageUrl: undefined })}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 text-white hover:bg-slate-900 cursor-pointer"
                      title="Remove image"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <label className="flex flex-col items-center gap-1 text-xs text-slate-600 cursor-pointer px-4 py-2.5 rounded-xl bg-white/90 hover:bg-white border border-slate-200/80 transition-colors">
                    <Upload className="w-4 h-4 text-slate-500" />
                    <span className="font-medium">Upload image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadImage(idx, file);
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="p-3.5 space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={slot.title}
                    onChange={(e) => updateSlot(idx, { title: e.target.value })}
                    placeholder={`Frame ${idx + 1} title`}
                    className="flex-1 text-xs font-semibold text-slate-900 bg-transparent border-b border-transparent focus:border-slate-300 focus:outline-none py-0.5"
                  />
                  <input
                    type="color"
                    value={slot.swatchHex || brand.color.palette.primary.hex}
                    onChange={(e) => updateSlot(idx, { swatchHex: e.target.value.toUpperCase() })}
                    title="Frame swatch color"
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer shrink-0 p-0.5"
                  />
                </div>
                <input
                  type="text"
                  value={slot.note}
                  onChange={(e) => updateSlot(idx, { note: e.target.value })}
                  placeholder="Art direction note..."
                  className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          ))}
        </div>
      </QuestionBlock>
    </div>
  );
};
