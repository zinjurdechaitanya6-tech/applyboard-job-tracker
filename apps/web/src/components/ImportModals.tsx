'use client';

import { FormEvent, useState } from 'react';
import { apiFetch } from '@/lib/api';

export function CsvImportModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (msg: string) => void;
}) {
  const [csv, setCsv] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    imported: number;
    rejected: number;
    errors: { row: number; reason: string }[];
  } | null>(null);

  async function handleFile(file: File) {
    setCsv(await file.text());
  }

  async function submitCsv(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        imported: number;
        rejected: number;
        errors: { row: number; reason: string }[];
      }>('/import/csv', {
        method: 'POST',
        body: JSON.stringify({ csv }),
      });
      setResult(res);
      if (res.imported > 0) {
        onImported(`Imported ${res.imported} application(s)`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">Import applications from CSV</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-lg text-slate-600"
          >
            ×
          </button>
        </div>
        <p className="mb-3 text-xs text-muted">
          Expected headers: <code>company,role,stage,url,location,source,appliedDate</code>
        </p>

        {error && (
          <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={submitCsv} className="space-y-3">
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            className="block w-full text-xs text-slate-600"
          />
          <textarea
            rows={6}
            required
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            placeholder="Or paste CSV rows here..."
            className="w-full rounded-lg border border-slate-200 p-2.5 font-mono text-xs"
          />
          {result && (
            <div className="rounded-lg bg-slate-50 p-3 text-xs">
              <p className="font-semibold text-ink">
                Imported: {result.imported} • Rejected: {result.rejected}
              </p>
              {result.errors.length > 0 && (
                <ul className="mt-1 list-disc pl-4 text-rose-700">
                  {result.errors.slice(0, 6).map((err) => (
                    <li key={err.row}>
                      Row {err.row}: {err.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
            >
              {loading ? 'Importing…' : 'Import CSV'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function QuickAddModal({
  onClose,
  onAdded,
}: {
  onClose: () => void;
  onAdded: (msg: string) => void;
}) {
  const [url, setUrl] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [role, setRole] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitQuick(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await apiFetch('/import/quick-add', {
        method: 'POST',
        body: JSON.stringify({
          url: url.trim(),
          companyName: companyName.trim() || undefined,
          role: role.trim() || undefined,
          jobDescription: jobDescription.trim() || undefined,
        }),
      });
      onAdded('Saved via Quick Add');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Quick add failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-ink">Quick add from job URL</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-lg text-slate-600"
          >
            ×
          </button>
        </div>
        {error && (
          <div className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
        <form onSubmit={submitQuick} className="space-y-3">
          <label className="block text-xs font-semibold text-slate-600">
            Job posting URL *
            <input
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://jobs.ashbyhq.com/company/role"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-600">
              Company (optional)
              <input
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Auto-derived from URL"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Role (optional)
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="e.g. Product Engineer"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
              />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-600">
            Pasted job description (optional)
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste JD text here (we never scrape third-party sites server-side)"
              className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 text-xs font-normal"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
            >
              {loading ? 'Saving…' : 'Quick add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
