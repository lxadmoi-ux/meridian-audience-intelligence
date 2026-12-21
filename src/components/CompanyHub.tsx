import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Copy,
  Trash2,
  ArrowRight,
  Layers,
  FileText,
  Sparkles,
  Building2,
  Edit3,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  BrandCompany,
  BrandRelationship,
  CompanyEntity,
  SectionId,
} from '../types/brand';
import type { PlatformWhiteLabelConfig } from '../types/platform';
import { getChangeImpactAlerts, getOverallBrandProgress } from '../data/brandCatalog';
import { normalizeHex } from '../utils/color';
import { LogoPreview } from './LogoPreview';

interface CompanyHubProps {
  companies: CompanyEntity[];
  brands: BrandCompany[];
  activeBrandId: string | null;
  platformConfig: PlatformWhiteLabelConfig;
  isAdminAuthenticated: boolean;
  onOpenBrand: (brandId: string, section?: SectionId) => void;
  onCreateCompany: (payload: {
    name: string;
    industry: string;
    businessModel: string;
    location: string;
    offerings: string;
    objectives: string;
  }) => Promise<CompanyEntity>;
  onUpdateCompany: (company: CompanyEntity) => Promise<void>;
  onDeleteCompany: (companyId: string) => Promise<void>;
  onCreateBrand: (payload: {
    name: string;
    industry: string;
    stage: BrandCompany['stage'];
    template: 'blank' | 'sample';
    companyId: string;
    relationship: BrandRelationship;
  }) => Promise<void>;
  onDuplicateBrand: (brandId: string) => Promise<void>;
  onDeleteBrand: (brandId: string) => Promise<void>;
}

const RELATIONSHIPS: BrandRelationship[] = [
  'Primary brand',
  'Sub-brand',
  'Product line',
  'Venture',
];

export const CompanyHub: React.FC<CompanyHubProps> = ({
  companies,
  brands,
  activeBrandId,
  platformConfig,
  isAdminAuthenticated,
  onOpenBrand,
  onCreateCompany,
  onUpdateCompany,
  onDeleteCompany,
  onCreateBrand,
  onDuplicateBrand,
  onDeleteBrand,
}) => {
  const canManageCompanies = platformConfig.allowUserCompanyCreation || isAdminAuthenticated;
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'All' | BrandCompany['stage']>('All');
  const [layoutMode, setLayoutMode] = useState<'companies' | 'brands'>('companies');
  const [showInsights, setShowInsights] = useState(false);

  // Brand modal state
  const [showCreateBrandModal, setShowCreateBrandModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIndustry, setNewIndustry] = useState('');
  const [newStage, setNewStage] = useState<BrandCompany['stage']>(
    platformConfig.defaultBrandStage || 'Concept'
  );
  const [newTemplate, setNewTemplate] = useState<'blank' | 'sample'>('blank');
  const [newCompanyId, setNewCompanyId] = useState<string>(companies[0]?.id || '');
  const [newRelationship, setNewRelationship] = useState<BrandRelationship>('Primary brand');
  const [creatingBrand, setCreatingBrand] = useState(false);

  // Company modal state
  const [editingCompany, setEditingCompany] = useState<CompanyEntity | null>(null);
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [compName, setCompName] = useState('');
  const [compIndustry, setCompIndustry] = useState('');
  const [compModel, setCompModel] = useState('');
  const [compLocation, setCompLocation] = useState('');
  const [compOfferings, setCompOfferings] = useState('');
  const [compObjectives, setCompObjectives] = useState('');
  const [savingCompany, setSavingCompany] = useState(false);

  const [confirmDeleteBrandId, setConfirmDeleteBrandId] = useState<string | null>(null);
  const [confirmDeleteCompanyId, setConfirmDeleteCompanyId] = useState<string | null>(null);

  const filteredBrands = brands.filter((b) => {
    const parent = companies.find((c) => c.id === b.companyId);
    const matchesSearch =
      !search.trim() ||
      b.name.toLowerCase().includes(search.toLowerCase()) ||
      b.industry.toLowerCase().includes(search.toLowerCase()) ||
      (parent?.name.toLowerCase().includes(search.toLowerCase()) ?? false);
    const matchesStage = stageFilter === 'All' || b.stage === stageFilter;
    return matchesSearch && matchesStage;
  });

  const portfolioInsights = useMemo(() => {
    if (brands.length < 2) return null;

    const colorConflicts: { hex: string; brands: string[] }[] = [];
    const hexMap = new Map<string, string[]>();
    for (const b of brands) {
      const pri = normalizeHex(b.color.palette.primary.hex);
      const acc = normalizeHex(b.color.palette.accent.hex);
      for (const hex of [pri, acc]) {
        const list = hexMap.get(hex) || [];
        if (!list.includes(b.name)) list.push(b.name);
        hexMap.set(hex, list);
      }
    }
    hexMap.forEach((names, hex) => {
      if (names.length > 1) colorConflicts.push({ hex, brands: names });
    });

    const fontMap = new Map<string, string[]>();
    for (const b of brands) {
      const hf = b.typography.headingFont.trim();
      if (!hf) continue;
      const list = fontMap.get(hf) || [];
      list.push(b.name);
      fontMap.set(hf, list);
    }
    const fontOverlaps: { font: string; brands: string[] }[] = [];
    fontMap.forEach((names, font) => {
      if (names.length > 1) fontOverlaps.push({ font, brands: names });
    });

    const impactCount = brands.reduce((sum, b) => sum + getChangeImpactAlerts(b).length, 0);

    return {
      colorConflicts,
      fontOverlaps,
      impactCount,
    };
  }, [brands]);

  const openNewBrandModal = (presetCompanyId?: string) => {
    setNewCompanyId(presetCompanyId || companies[0]?.id || '');
    const company = companies.find((c) => c.id === (presetCompanyId || companies[0]?.id));
    setNewIndustry(company?.industry || '');
    setNewRelationship(
      brands.some((b) => b.companyId === (presetCompanyId || companies[0]?.id))
        ? 'Sub-brand'
        : 'Primary brand'
    );
    setShowCreateBrandModal(true);
  };

  const openCompanyModal = (company?: CompanyEntity) => {
    if (company) {
      setEditingCompany(company);
      setCompName(company.name);
      setCompIndustry(company.industry);
      setCompModel(company.businessModel);
      setCompLocation(company.location);
      setCompOfferings(company.offerings);
      setCompObjectives(company.objectives);
    } else {
      setEditingCompany(null);
      setCompName('');
      setCompIndustry('');
      setCompModel('');
      setCompLocation('');
      setCompOfferings('');
      setCompObjectives('');
    }
    setShowCompanyModal(true);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim() || savingCompany) return;
    setSavingCompany(true);
    try {
      if (editingCompany) {
        await onUpdateCompany({
          ...editingCompany,
          name: compName.trim(),
          industry: compIndustry.trim() || 'General',
          businessModel: compModel.trim(),
          location: compLocation.trim(),
          offerings: compOfferings.trim(),
          objectives: compObjectives.trim(),
        });
      } else {
        await onCreateCompany({
          name: compName.trim(),
          industry: compIndustry.trim() || 'General',
          businessModel: compModel.trim(),
          location: compLocation.trim(),
          offerings: compOfferings.trim(),
          objectives: compObjectives.trim(),
        });
      }
      setShowCompanyModal(false);
    } finally {
      setSavingCompany(false);
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || creatingBrand) return;
    setCreatingBrand(true);
    try {
      let targetCompanyId = newCompanyId;
      if (!targetCompanyId) {
        const createdComp = await onCreateCompany({
          name: newName.trim(),
          industry: newIndustry.trim() || 'General',
          businessModel: '',
          location: '',
          offerings: '',
          objectives: '',
        });
        targetCompanyId = createdComp.id;
      }
      await onCreateBrand({
        name: newName.trim(),
        industry: newIndustry.trim() || 'General',
        stage: newStage,
        template: newTemplate,
        companyId: targetCompanyId,
        relationship: newRelationship,
      });
      setNewName('');
      setNewIndustry('');
      setNewStage(platformConfig.defaultBrandStage || 'Concept');
      setNewTemplate('blank');
      setShowCreateBrandModal(false);
    } finally {
      setCreatingBrand(false);
    }
  };

  const renderBrandCard = (brand: BrandCompany, showParentName = true) => {
    const progress = getOverallBrandProgress(brand);
    const parent = companies.find((c) => c.id === brand.companyId);
    const alerts = getChangeImpactAlerts(brand);
    const approvals = brand.governance?.approvals;
    const approvedCount = approvals
      ? Object.values(approvals).filter((a) => a.status === 'approved').length
      : 0;
    const tagline =
      brand.voice.taglineIdeas[brand.voice.selectedTaglineIndex] ||
      brand.foundation.purpose ||
      'No tagline defined yet.';
    const isSelected = brand.id === activeBrandId;

    return (
      <article
        key={brand.id}
        className={`bg-white rounded-2xl border transition-colors flex flex-col justify-between overflow-hidden ${
          isSelected
            ? 'border-slate-900/70'
            : 'border-slate-200/80 hover:border-slate-300'
        }`}
      >
        <div>
          <div
            className="h-24 sm:h-28 border-b border-slate-100 p-5 flex items-center justify-center"
            style={{ backgroundColor: brand.color.palette.lightNeutral.hex || '#F8FAFC' }}
          >
            <LogoPreview brand={brand} variant="color" className="max-h-12 sm:max-h-14 w-auto" />
          </div>

          {/* 5-color strip */}
          <div className="grid grid-cols-5 h-1">
            <div style={{ backgroundColor: brand.color.palette.primary.hex }} />
            <div style={{ backgroundColor: brand.color.palette.secondary.hex }} />
            <div style={{ backgroundColor: brand.color.palette.accent.hex }} />
            <div style={{ backgroundColor: brand.color.palette.lightNeutral.hex }} />
            <div style={{ backgroundColor: brand.color.palette.darkNeutral.hex }} />
          </div>

          <div className="p-5 sm:p-6 space-y-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                {showParentName && parent && (
                  <>
                    <span className="font-medium text-slate-600 truncate max-w-[140px]">
                      {parent.name}
                    </span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>{brand.relationship}</span>
                <span aria-hidden="true">·</span>
                <span>{brand.stage}</span>
              </div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                {brand.name}
              </h3>
              <p className="text-sm text-slate-500 line-clamp-2 min-h-[2.5rem]">{tagline}</p>
            </div>

            {alerts.length > 0 && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  {alerts.length} approved pillar{alerts.length > 1 ? 's' : ''} edited
                </span>
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  {approvedCount}/4 approved
                </span>
                <span className="font-mono tabular-nums text-slate-800 font-medium">
                  {progress.percent}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#10B981] transition-all duration-300"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onOpenBrand(
                  brand.id,
                  platformConfig.enabledModules.commandCenter ? '00-command' : '01-foundation'
                )
              }
              style={{ backgroundColor: platformConfig.primaryColor }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 rounded-xl transition-opacity whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
            >
              Open
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenBrand(brand.id, '10-snapshot')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
            >
              <FileText className="w-3.5 h-3.5" />
              Snapshot
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Duplicate brand"
              onClick={() => onDuplicateBrand(brand.id)}
              className="p-2 text-slate-400 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <Copy className="w-4 h-4" />
            </button>
            {confirmDeleteBrandId === brand.id ? (
              <button
                type="button"
                onClick={() => {
                  onDeleteBrand(brand.id);
                  setConfirmDeleteBrandId(null);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Confirm
              </button>
            ) : (
              <button
                type="button"
                title="Delete brand"
                onClick={() => setConfirmDeleteBrandId(brand.id)}
                className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  };

  const hasOverlapIssues =
    portfolioInsights &&
    (portfolioInsights.colorConflicts.length > 0 ||
      portfolioInsights.fontOverlaps.length > 0 ||
      portfolioInsights.impactCount > 0);

  return (
    <div className="max-w-[1180px] mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Spacious Minimalist Hero */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-slate-200/80">
        <div className="space-y-2.5 max-w-2xl">
          <p
            className="text-xs font-medium tracking-wide"
            style={{ color: platformConfig.accentColor }}
          >
            {platformConfig.portalEyebrow}
          </p>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-slate-900 tracking-tight text-balance">
            {platformConfig.portalHeadline}
          </h1>
          <p className="text-sm sm:text-[15px] text-slate-500 leading-relaxed">
            {platformConfig.portalDescription}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          {canManageCompanies && (
            <button
              type="button"
              onClick={() => openCompanyModal()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
            >
              <Building2 className="w-4 h-4" />
              New company
            </button>
          )}
          <button
            type="button"
            onClick={() => openNewBrandModal()}
            style={{ backgroundColor: platformConfig.primaryColor }}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 rounded-xl transition-opacity whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
          >
            <Plus className="w-4 h-4" />
            New brand
          </button>
        </div>
      </div>

      {/* Quiet Single-Line Portfolio Check (expandable on demand) */}
      {portfolioInsights && (
        <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hasOverlapIssues ? 'bg-amber-500' : 'bg-emerald-600'
                }`}
              />
              <span>
                {hasOverlapIssues
                  ? 'Some brands share colors, fonts, or unreviewed pillar changes.'
                  : `${companies.length} companies · ${brands.length} distinct brands aligned`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowInsights((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              {showInsights ? 'Hide check' : 'Inspect overlap'}
              {showInsights ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {showInsights && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-xs">
              <div className="space-y-1">
                <div className="font-semibold text-slate-900">Color differentiation</div>
                {portfolioInsights.colorConflicts.length === 0 ? (
                  <p className="text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Distinct primary &amp; accent colors.
                  </p>
                ) : (
                  <div className="space-y-1 text-amber-800">
                    {portfolioInsights.colorConflicts.map((c) => (
                      <div key={c.hex} className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-sm border border-slate-300 shrink-0"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>
                          <span className="font-mono">{c.hex}</span> shared by{' '}
                          {c.brands.join(' & ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-900">Typography separation</div>
                {portfolioInsights.fontOverlaps.length === 0 ? (
                  <p className="text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Distinct heading typefaces.
                  </p>
                ) : (
                  <div className="space-y-1 text-slate-700">
                    {portfolioInsights.fontOverlaps.map((f) => (
                      <div key={f.font}>
                        <span className="font-semibold">{f.font}</span> used by {f.brands.join(', ')}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-slate-900">Governance &amp; drift</div>
                {portfolioInsights.impactCount === 0 ? (
                  <p className="text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    Zero unreviewed approved pillar changes.
                  </p>
                ) : (
                  <p className="text-amber-800">
                    {portfolioInsights.impactCount} approved pillar edit
                    {portfolioInsights.impactCount > 1 ? 's' : ''} awaiting review.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search companies or brands..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto scrollbar-none">
            {(['All', 'Concept', 'Launch', 'Growth', 'Rebrand'] as const).map((stage) => (
              <button
                key={stage}
                type="button"
                onClick={() => setStageFilter(stage)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageFilter === stage
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {stage}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setLayoutMode('companies')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              layoutMode === 'companies'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            By company ({companies.length})
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('brands')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              layoutMode === 'brands'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All brands ({brands.length})
          </button>
        </div>
      </div>

      {/* Main Portfolio Listing */}
      {companies.length === 0 && brands.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-10 sm:p-14 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Layers className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-slate-900">No companies or brands yet</h2>
            <p className="text-sm text-slate-500">
              Create your first company entity, then attach one or more brand workspaces under it.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCompanyModal()}
            style={{ backgroundColor: platformConfig.primaryColor }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 rounded-xl transition-opacity cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create first company
          </button>
        </div>
      ) : layoutMode === 'companies' ? (
        <div className="space-y-8">
          {companies.map((company) => {
            const companyBrands = filteredBrands.filter((b) => b.companyId === company.id);
            const matchesCompanySearch =
              !search.trim() ||
              company.name.toLowerCase().includes(search.toLowerCase()) ||
              company.industry.toLowerCase().includes(search.toLowerCase());
            if (!matchesCompanySearch && companyBrands.length === 0) return null;

            return (
              <section
                key={company.id}
                className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden"
              >
                <div className="px-5 sm:px-6 py-5 bg-slate-50/50 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                        <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                        {company.industry}
                      </span>
                      {company.businessModel && (
                        <>
                          <span>·</span>
                          <span>{company.businessModel}</span>
                        </>
                      )}
                      {company.location && (
                        <>
                          <span>·</span>
                          <span>{company.location}</span>
                        </>
                      )}
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                      {company.name}
                    </h2>
                    {company.offerings && (
                      <p className="text-xs text-slate-500 max-w-2xl">{company.offerings}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openNewBrandModal(company.id)}
                      style={{ backgroundColor: platformConfig.primaryColor }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 rounded-xl cursor-pointer whitespace-nowrap min-h-[38px]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add brand
                    </button>
                    <button
                      type="button"
                      onClick={() => openCompanyModal(company)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl cursor-pointer min-h-[38px]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    {canManageCompanies &&
                      (confirmDeleteCompanyId === company.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCompany(company.id);
                            setConfirmDeleteCompanyId(null);
                          }}
                          className="px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl cursor-pointer whitespace-nowrap min-h-[38px]"
                        >
                          Confirm delete
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Delete company and its brands"
                          onClick={() => setConfirmDeleteCompanyId(company.id)}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ))}
                  </div>
                </div>

                <div className="p-5 sm:p-6">
                  {companyBrands.length === 0 ? (
                    <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl space-y-2">
                      <p className="text-sm text-slate-500">
                        No brands match the current filter under {company.name}.
                      </p>
                      <button
                        type="button"
                        onClick={() => openNewBrandModal(company.id)}
                        className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        + Create a brand workspace for {company.name}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                      {companyBrands.map((brand) => renderBrandCard(brand, false))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : filteredBrands.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center text-sm text-slate-500">
          No brands match your current search or stage filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredBrands.map((brand) => renderBrandCard(brand, true))}
        </div>
      )}

      {/* Create / Edit Company Modal */}
      {showCompanyModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-5 shadow-xl">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900">
                {editingCompany ? 'Edit company profile' : 'Create parent company'}
              </h2>
              <p className="text-sm text-slate-500">
                Store business context once so each brand workspace shares clear strategy context.
              </p>
            </div>

            <form onSubmit={handleSaveCompany} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Company name</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="e.g. Northstar Objects Group"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Industry</label>
                  <input
                    type="text"
                    value={compIndustry}
                    onChange={(e) => setCompIndustry(e.target.value)}
                    placeholder="e.g. Architectural Goods"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Location</label>
                  <input
                    type="text"
                    value={compLocation}
                    onChange={(e) => setCompLocation(e.target.value)}
                    placeholder="e.g. Portland, OR"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Business model</label>
                <input
                  type="text"
                  value={compModel}
                  onChange={(e) => setCompModel(e.target.value)}
                  placeholder="e.g. Direct-to-consumer + B2B wholesale"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Core offerings</label>
                <textarea
                  rows={2}
                  value={compOfferings}
                  onChange={(e) => setCompOfferings(e.target.value)}
                  placeholder="What products or services does this company deliver?"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Strategic objectives
                </label>
                <textarea
                  rows={2}
                  value={compObjectives}
                  onChange={(e) => setCompObjectives(e.target.value)}
                  placeholder="Key business goals over the next 12–24 months"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCompanyModal(false)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!compName.trim() || savingCompany}
                  style={{ backgroundColor: platformConfig.primaryColor }}
                  className="px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 rounded-xl cursor-pointer"
                >
                  {savingCompany ? 'Saving...' : editingCompany ? 'Save company' : 'Create company'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create New Brand Modal */}
      {showCreateBrandModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-brand-title"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-7 space-y-5 shadow-xl">
            <div className="space-y-1">
              <h2 id="create-brand-title" className="text-xl font-bold text-slate-900">
                Create brand workspace
              </h2>
              <p className="text-sm text-slate-500">
                Attach a primary brand, sub-brand, or product line with its own workbook and tools.
              </p>
            </div>

            <form onSubmit={handleCreateBrand} className="space-y-4">
              {companies.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Parent company
                    </label>
                    <select
                      value={newCompanyId}
                      onChange={(e) => setNewCompanyId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                    >
                      {companies.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Brand relationship
                    </label>
                    <select
                      value={newRelationship}
                      onChange={(e) => setNewRelationship(e.target.value as BrandRelationship)}
                      className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                    >
                      {RELATIONSHIPS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">Brand name</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Kestrel Studio, Solis Botanicals"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Industry</label>
                  <input
                    type="text"
                    value={newIndustry}
                    onChange={(e) => setNewIndustry(e.target.value)}
                    placeholder="e.g. SaaS, Retail, Hospitality"
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-600"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">Brand stage</label>
                  <select
                    value={newStage}
                    onChange={(e) => setNewStage(e.target.value as BrandCompany['stage'])}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-emerald-600"
                  >
                    <option value="Concept">Concept</option>
                    <option value="Launch">Launch</option>
                    <option value="Growth">Growth</option>
                    <option value="Rebrand">Rebrand</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <span className="block text-xs font-semibold text-slate-700">Starting setup</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setNewTemplate('blank')}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      newTemplate === 'blank'
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900">Blank guided workbook</div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Start fresh with step-by-step prompts.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewTemplate('sample')}
                    className={`text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                      newTemplate === 'sample'
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                      Prefilled reference
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Clone a completed example to edit quickly.
                    </p>
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateBrandModal(false)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newName.trim() || creatingBrand}
                  style={{ backgroundColor: platformConfig.primaryColor }}
                  className="px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 rounded-xl transition-opacity cursor-pointer"
                >
                  {creatingBrand ? 'Creating...' : 'Create brand'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
