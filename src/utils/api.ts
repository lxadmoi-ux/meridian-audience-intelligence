import { normalizeBrand } from '../data/brandCatalog';
import type {
  BrandCompany,
  BrandRelationship,
  CompanyEntity,
  WorkspacePayload,
} from '../types/brand';
import type {
  AdminAuthStatus,
  PlatformWhiteLabelConfig,
  PublicPlatformResponse,
} from '../types/platform';

export type AdvisorMode = 'positioning' | 'messaging' | 'pitch' | 'audit';

export interface AdvisorProposal {
  id: string;
  title: string;
  targetField: 'tagline' | 'pitch' | 'positioningBenefit' | 'brandSentence' | 'headline';
  rationale: string;
  content: string;
  clarityNote: string;
}

export interface AdvisorResponse {
  summary: string;
  strengths: string[];
  gaps: string[];
  proposals: AdvisorProposal[];
  keySource?: 'byok' | 'server';
  modelUsed?: string;
}

// Platform & Admin APIs
export async function fetchPlatformConfig(adminToken?: string | null): Promise<PublicPlatformResponse> {
  const headers: Record<string, string> = {};
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch('/api/platform/config', { headers });
  if (!res.ok) throw new Error('Failed to load platform configuration');
  return res.json();
}

export async function bootstrapAdminApi(passcode: string): Promise<{
  token: string;
  admin: AdminAuthStatus;
}> {
  const res = await fetch('/api/admin/bootstrap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to claim admin access');
  return data;
}

export async function loginAdminApi(passcode: string): Promise<{
  token: string;
  admin: AdminAuthStatus;
}> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Invalid passcode');
  return data;
}

export async function updatePlatformConfigApi(
  config: Partial<PlatformWhiteLabelConfig>,
  adminToken: string
): Promise<PublicPlatformResponse> {
  const res = await fetch('/api/platform/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify(config),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to update platform configuration');
  return data;
}

export async function resetPlatformConfigApi(adminToken: string): Promise<PublicPlatformResponse> {
  const res = await fetch('/api/platform/reset', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to reset platform configuration');
  return data;
}

// Workspace & Company APIs
export async function fetchWorkspace(): Promise<WorkspacePayload> {
  const res = await fetch('/api/workspace');
  if (!res.ok) throw new Error('Failed to load workspace');
  const data = (await res.json()) as WorkspacePayload;
  return {
    companies: Array.isArray(data.companies) ? data.companies : [],
    brands: Array.isArray(data.brands) ? data.brands.map(normalizeBrand) : [],
  };
}

export async function createCompanyApi(
  payload: {
    name: string;
    industry: string;
    businessModel: string;
    location: string;
    offerings?: string;
    objectives?: string;
  },
  adminToken?: string | null
): Promise<CompanyEntity> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch('/api/companies', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to create company');
  return data;
}

export async function updateCompanyApi(company: CompanyEntity): Promise<CompanyEntity> {
  const res = await fetch(`/api/companies/${encodeURIComponent(company.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(company),
  });
  if (!res.ok) throw new Error('Failed to update company');
  return res.json();
}

export async function deleteCompanyApi(id: string, adminToken?: string | null): Promise<void> {
  const headers: Record<string, string> = {};
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  const res = await fetch(`/api/companies/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Failed to delete company');
}

export async function fetchBrands(): Promise<BrandCompany[]> {
  const res = await fetch('/api/brands');
  if (!res.ok) throw new Error('Failed to load brands');
  const data = (await res.json()) as BrandCompany[];
  return Array.isArray(data) ? data.map(normalizeBrand) : [];
}

export async function createBrand(payload: {
  name: string;
  industry: string;
  stage: BrandCompany['stage'];
  template?: 'blank' | 'sample';
  companyId?: string;
  relationship?: BrandRelationship;
}): Promise<BrandCompany> {
  const res = await fetch('/api/brands', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Failed to create brand');
  return normalizeBrand(await res.json());
}

export async function updateBrand(brand: BrandCompany): Promise<BrandCompany> {
  const res = await fetch(`/api/brands/${encodeURIComponent(brand.id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(brand),
  });
  if (!res.ok) throw new Error('Failed to save brand');
  return normalizeBrand(await res.json());
}

export async function duplicateBrand(id: string): Promise<BrandCompany> {
  const res = await fetch(`/api/brands/${encodeURIComponent(id)}/duplicate`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to duplicate brand');
  return normalizeBrand(await res.json());
}

export async function deleteBrand(id: string): Promise<void> {
  const res = await fetch(`/api/brands/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete brand');
}

// BYOK Verification & AI Advisor
export async function verifyUserGeminiKey(userKey: string): Promise<boolean> {
  const res = await fetch('/api/ai/verify-key', {
    method: 'POST',
    headers: { 'X-User-Gemini-Key': userKey },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Key verification failed.');
  return Boolean(data.valid);
}

export async function requestBrandAdvice(payload: {
  mode: AdvisorMode;
  brand: BrandCompany;
  company?: CompanyEntity | null;
  draftCopy?: string;
  userGeminiKey?: string;
}): Promise<AdvisorResponse> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (payload.userGeminiKey?.trim()) {
    headers['X-User-Gemini-Key'] = payload.userGeminiKey.trim();
  }
  const res = await fetch('/api/ai/advise', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      mode: payload.mode,
      brand: payload.brand,
      company: payload.company,
      draftCopy: payload.draftCopy,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Advisor request failed.');
  }
  return data as AdvisorResponse;
}
