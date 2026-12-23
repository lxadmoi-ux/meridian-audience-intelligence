import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedCsv } from '../../utils/meridianApi';

interface BackupCounts {
  organizations: number;
  workspaces: number;
  adminUsers: number;
  users: number;
  campaigns: number;
  entries: number;
  winners: number;
  drawRuns: number;
  segments: number;
  events: number;
  payouts: number;
  apiKeys: number;
  webhooks: number;
  auditLogs: number;
  customGeoEntities: number;
}

interface BackupSummary {
  schemaVersion: string;
  brandName: string;
  updatedAt: string | null;
  file: { path: string; sizeBytes: number; updatedAt: string | null };
  counts: BackupCounts;
  safetyBackups: { filename: string; sizeBytes: number; createdAt: string }[];
}

interface ValidationPreview {
  valid: boolean;
  sourceFormat: 'envelope' | 'raw_db' | 'unknown';
  checksumVerified: boolean | null;
  exportedAt: string | null;
  schemaVersion: string | null;
  brandName: string | null;
  counts: BackupCounts | null;
  currentCounts: BackupCounts;
  warnings: string[];
  errors: string[];
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const COUNT_LABELS: { key: keyof BackupCounts; label: string }[] = [
  { key: 'organizations', label: 'Organizations' },
  { key: 'workspaces', label: 'Workspaces' },
  { key: 'adminUsers', label: 'Admin Accounts' },
  { key: 'users', label: 'Audience Users' },
  { key: 'campaigns', label: 'Campaigns / Pools' },
  { key: 'entries', label: 'Pool Entries' },
  { key: 'winners', label: 'Winners' },
  { key: 'drawRuns', label: 'Draw Proofs' },
  { key: 'segments', label: 'Segments' },
  { key: 'events', label: 'Telemetry Events' },
  { key: 'payouts', label: 'Payout Ledger' },
  { key: 'apiKeys', label: 'API Keys (Hashed)' },
  { key: 'webhooks', label: 'Webhooks' },
  { key: 'auditLogs', label: 'Audit Logs' },
  { key: 'customGeoEntities', label: 'Custom Regions' },
];

interface BackupRestorePanelProps {
  onNotice: (msg: string) => void;
  onRestored: () => void;
}

export const BackupRestorePanel: React.FC<BackupRestorePanelProps> = ({
  onNotice,
  onRestored,
}) => {
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'envelope' | 'raw' | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedBackup, setParsedBackup] = useState<unknown | null>(null);
  const [validation, setValidation] = useState<ValidationPreview | null>(null);
  const [validating, setValidating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preserveCurrentAdmin, setPreserveCurrentAdmin] = useState(true);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadSummary = async () => {
    try {
      setError(null);
      const res = await apiRequest<BackupSummary>('/api/admin/backup/summary');
      setSummary(res);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadSummary();
  }, []);

  const handleExport = async (mode: 'envelope' | 'raw') => {
    setExporting(mode);
    setError(null);
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const filename =
        mode === 'raw'
          ? `argxi-audience-db-${stamp}.json`
          : `argxi-platform-backup-${stamp}.json`;
      await downloadAuthenticatedCsv(`/api/admin/backup/export?format=${mode}`, filename);
      onNotice(
        mode === 'raw'
          ? `Downloaded raw database snapshot (${filename}).`
          : `Downloaded verified platform backup (${filename}).`
      );
      await loadSummary();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setExporting(null);
    }
  };

  const handleFileChange = async (file: File | null) => {
    setValidation(null);
    setParsedBackup(null);
    setConfirmReplace(false);
    setError(null);
    if (!file) {
      setSelectedFileName(null);
      return;
    }
    setSelectedFileName(`${file.name} (${formatBytes(file.size)})`);
    setValidating(true);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      setParsedBackup(json);
      const preview = await apiRequest<ValidationPreview>('/api/admin/backup/validate', {
        method: 'POST',
        body: JSON.stringify({ backup: json }),
      });
      setValidation(preview);
    } catch (err) {
      setError(`Could not read or validate backup file: ${(err as Error).message}`);
    } finally {
      setValidating(false);
    }
  };

  const handleImport = async () => {
    if (!parsedBackup || !validation?.valid || !confirmReplace) return;
    setImporting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        safetySnapshotFile: string | null;
        preservedAdminInjected: boolean;
        counts: BackupCounts;
      }>('/api/admin/backup/import', {
        method: 'POST',
        body: JSON.stringify({
          backup: parsedBackup,
          confirmReplace: true,
          preserveCurrentAdmin,
        }),
      });
      onNotice(
        `Platform restored (${res.counts.users} users, ${res.counts.campaigns} campaigns). Safety snapshot saved as ${res.safetySnapshotFile || 'n/a'}.`
      );
      setParsedBackup(null);
      setValidation(null);
      setSelectedFileName(null);
      setConfirmReplace(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadSummary();
      onRestored();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Current Live State & Export */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
              <h2 className="text-sm font-semibold">Export Full Platform Snapshot</h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
              Download the complete platform state — organizations, admins (hashed), users, campaigns, pools, winners, draw proofs, payouts, segments, whitelabel branding, webhooks, and audit logs. Environment secrets and plaintext API keys are never exported.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting !== null || !summary}
              onClick={() => handleExport('envelope')}
              className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting === 'envelope' ? 'Exporting…' : 'Export Verified Backup (.json)'}
            </button>
            <button
              type="button"
              disabled={exporting !== null || !summary}
              onClick={() => handleExport('raw')}
              className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <FileJson className="w-3.5 h-3.5" />
              {exporting === 'raw' ? 'Exporting…' : 'Export Raw DB'}
            </button>
            <button
              type="button"
              onClick={loadSummary}
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center"
              title="Refresh summary"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
            </button>
          </div>
        </div>

        {summary && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {COUNT_LABELS.slice(0, 10).map((item) => (
                <div
                  key={item.key}
                  className="rounded-lg bg-slate-50 dark:bg-[#0B1120] border border-slate-200/70 dark:border-slate-800 p-3"
                >
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
                  <div className="text-lg font-semibold tabular-nums mt-0.5">
                    {(summary.counts[item.key] ?? 0).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5" />
                On disk: <strong className="text-slate-700 dark:text-slate-300">{formatBytes(summary.file.sizeBytes)}</strong>
              </span>
              <span>Schema v{summary.schemaVersion}</span>
              <span>Brand: <strong className="text-slate-700 dark:text-slate-300">{summary.brandName}</strong></span>
              {summary.updatedAt && (
                <span>Last saved: {new Date(summary.updatedAt).toLocaleString()}</span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Import / Restore */}
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#2563EB] dark:text-blue-400" />
            <h2 className="text-sm font-semibold">Import / Restore Platform Data</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload a verified <code className="font-mono">argxi-platform-backup-*.json</code> file (or a raw <code className="font-mono">argxi-audience-db.json</code>). The server verifies structure and SHA-256 checksum before showing a preview, and automatically saves a safety snapshot before replacing live state.
          </p>
        </div>

        <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#0B1120]/60 px-4 py-7 text-center cursor-pointer hover:border-[#2563EB] transition-colors">
          <Upload className="w-5 h-5 text-slate-400 mb-2" />
          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
            {selectedFileName || 'Choose a backup JSON file to validate'}
          </span>
          <span className="text-[11px] text-slate-500 mt-0.5">
            Max 50 MB · Accepts verified backup envelopes and raw DB files
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
          />
        </label>

        {validating && (
          <div className="text-xs text-slate-500">Validating backup file and SHA-256 checksum…</div>
        )}

        {validation && (
          <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50/60 dark:bg-[#0B1120]/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                {validation.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span className="text-emerald-700 dark:text-emerald-400">Backup Validated — Ready to Restore</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    <span className="text-red-700 dark:text-red-400">Backup Failed Validation</span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                <span>Format: <strong className="uppercase">{validation.sourceFormat}</strong></span>
                {validation.checksumVerified === true && (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" /> Checksum OK
                  </span>
                )}
                {validation.checksumVerified === false && (
                  <span className="text-red-600 font-medium">Checksum Mismatch</span>
                )}
                {validation.exportedAt && (
                  <span>Exported: {new Date(validation.exportedAt).toLocaleString()}</span>
                )}
              </div>
            </div>

            {validation.errors.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-red-600 dark:text-red-400 space-y-0.5">
                {validation.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}

            {validation.warnings.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-amber-700 dark:text-amber-300 space-y-0.5">
                {validation.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}

            {validation.valid && validation.counts && (
              <>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-[#111827]">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2 px-3 font-medium">Collection</th>
                        <th className="py-2 px-3 font-medium text-right">Current Live</th>
                        <th className="py-2 px-3 font-medium text-right">In Backup</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {COUNT_LABELS.map((item) => (
                        <tr key={item.key}>
                          <td className="py-1.5 px-3 text-slate-600 dark:text-slate-300">{item.label}</td>
                          <td className="py-1.5 px-3 text-right text-slate-500">
                            {(validation.currentCounts[item.key] ?? 0).toLocaleString()}
                          </td>
                          <td className="py-1.5 px-3 text-right font-medium">
                            {(validation.counts![item.key] ?? 0).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-2 pt-1 text-xs">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={preserveCurrentAdmin}
                      onChange={(e) => setPreserveCurrentAdmin(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      Keep my current Super Admin login active if it is not inside the backup (prevents lockout on a new host).
                    </span>
                  </label>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmReplace}
                      onChange={(e) => setConfirmReplace(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="font-medium text-amber-800 dark:text-amber-300">
                      Replace the current live platform database with this backup (an automatic pre-import safety snapshot will be saved first).
                    </span>
                  </label>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={!confirmReplace || importing}
                    onClick={handleImport}
                    className="h-9 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium disabled:opacity-50"
                  >
                    {importing ? 'Restoring Platform Data…' : 'Restore Platform Data'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Safety Backups & New Host Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5 text-xs">
          <h3 className="font-semibold text-sm">Moving to a New Host?</h3>
          <ol className="list-decimal pl-5 space-y-1.5 text-slate-600 dark:text-slate-400">
            <li>Click <strong>Export Verified Backup (.json)</strong> above and store the file safely.</li>
            <li>Start the server on your new host with matching <code className="font-mono">.env</code> keys (<code className="font-mono">SESSION_SECRET</code>, <code className="font-mono">TRUEMOI_*</code>, <code className="font-mono">OPENPAY_*</code>, <code className="font-mono">AUDIENCE_CONTEXT_SECRET</code>).</li>
            <li>Sign in as Super Admin on the new host, open <strong>Admin → Backup &amp; Restore</strong>, upload the file, verify the checksum, and click <strong>Restore Platform Data</strong>.</li>
          </ol>
        </div>

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5 text-xs">
          <h3 className="font-semibold text-sm">Pre-Import Safety Snapshots</h3>
          {!summary || summary.safetyBackups.length === 0 ? (
            <p className="text-slate-500">No safety snapshots yet. One is saved automatically before every restore.</p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {summary.safetyBackups.map((b) => (
                <li key={b.filename} className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] truncate">{b.filename}</span>
                  <span className="text-slate-500 shrink-0 tabular-nums">{formatBytes(b.sizeBytes)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
