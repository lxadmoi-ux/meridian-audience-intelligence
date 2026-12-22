import React, { useEffect, useState } from 'react';
import { BookmarkPlus, Download, Printer } from 'lucide-react';
import { apiRequest, downloadAuthenticatedCsv } from '../../utils/meridianApi';

interface ReportsViewProps {
  orgId: string;
  rangeDays: number;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ orgId, rangeDays }) => {
  const [catalog, setCatalog] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [activeKey, setActiveKey] = useState('executive_summary');
  const [report, setReport] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [templateTitle, setTemplateTitle] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const loadCatalog = () => {
    apiRequest(`/api/reports/catalog?orgId=${encodeURIComponent(orgId)}`)
      .then((res) => {
        setCatalog(res.catalog || []);
        setTemplates(res.templates || []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadCatalog();
  }, [orgId]);

  useEffect(() => {
    setLoading(true);
    apiRequest(`/api/reports/${activeKey}?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}`)
      .then(setReport)
      .catch(() => setReport(null))
      .finally(() => setLoading(false));
  }, [activeKey, orgId, rangeDays]);

  const saveTemplate = async () => {
    const title = templateTitle.trim() || `${report?.title || activeKey} (${rangeDays}d)`;
    try {
      await apiRequest('/api/reports/templates', {
        method: 'POST',
        body: JSON.stringify({ reportType: activeKey, title, dateRangeDays: rangeDays }),
      });
      setTemplateTitle('');
      setNotice(`Saved report template "${title}".`);
      loadCatalog();
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Enterprise Reporting</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            13 export-ready operational reports with saved templates and custom date ranges.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={templateTitle}
            onChange={(e) => setTemplateTitle(e.target.value)}
            placeholder="Template name…"
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs w-44"
          />
          <button
            type="button"
            onClick={saveTemplate}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Template</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadAuthenticatedCsv(
                `/api/reports/${activeKey}?orgId=${encodeURIComponent(orgId)}&rangeDays=${rangeDays}&format=csv`,
                `argxi-audience-${activeKey}.csv`
              )
            }
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 print:hidden">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 space-y-4 print:hidden">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-2 space-y-0.5">
            {catalog.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveKey(item.key)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
                  activeKey === item.key
                    ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400 font-medium'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="truncate">{item.title}</span>
                <span className="text-[11px] text-slate-400 shrink-0">{item.category}</span>
              </button>
            ))}
          </div>

          {templates.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1.5">
              <div className="text-[11px] uppercase tracking-wider text-slate-500 px-1 font-medium">Saved Templates</div>
              {templates.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveKey(t.reportType)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800/70 flex items-center justify-between gap-2"
                >
                  <span className="truncate font-medium">{t.title}</span>
                  <span className="text-[11px] text-slate-400 shrink-0">{t.dateRangeDays}d</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          {loading || !report ? (
            <div className="p-8 text-xs text-slate-500">Generating report…</div>
          ) : (
            <>
              <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] uppercase tracking-wider text-slate-500">{report.category} Report · Last {report.dateRangeDays} days</div>
                <h2 className="text-lg font-semibold">{report.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{report.dataDisclosure}</p>
                <p className="text-[11px] text-amber-700 dark:text-amber-400">{report.suppressedNote}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-[#0F172A] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      {report.columns.map((col: string) => (
                        <th key={col} className="py-2.5 px-4 font-medium">{col.replace(/_/g, ' ')}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 tabular-nums">
                    {report.rows.map((r: any, idx: number) => (
                      <tr key={idx}>
                        {report.columns.map((col: string) => (
                          <td key={col} className="py-2.5 px-4 whitespace-nowrap">{r[col]}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
