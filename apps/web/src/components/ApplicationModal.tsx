'use client';

import { FormEvent, useState } from 'react';
import { apiFetch } from '@/lib/api';
import {
  ALL_DOCUMENT_KINDS,
  ALL_STAGES,
  ApplicationRecord,
  ApplicationStage,
  Contact,
  DOCUMENT_KIND_LABELS,
  DocumentKind,
  STAGE_LABELS,
} from '@/lib/types';

interface Props {
  initial?: ApplicationRecord | null;
  contacts: Contact[];
  onClose: () => void;
  onSaved: (message: string) => void;
}

export function ApplicationModal({ initial, contacts, onClose, onSaved }: Props) {
  const [companyName, setCompanyName] = useState(initial?.company.name ?? '');
  const [role, setRole] = useState(initial?.role ?? '');
  const [stage, setStage] = useState<ApplicationStage>(initial?.stage ?? 'APPLIED');
  const [statusNote, setStatusNote] = useState(initial?.statusNote ?? '');
  const [contactId, setContactId] = useState(initial?.contact?.id ?? '');
  const [location, setLocation] = useState(initial?.location ?? '');
  const [source, setSource] = useState(initial?.source ?? '');
  const [url, setUrl] = useState(initial?.url ?? '');
  const [salaryNotes, setSalaryNotes] = useState(initial?.salaryNotes ?? '');
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [appliedAt, setAppliedAt] = useState(
    initial?.appliedAt ? initial.appliedAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
  );
  const [followUpAt, setFollowUpAt] = useState(
    initial?.followUpAt ? initial.followUpAt.slice(0, 10) : '',
  );
  const [jobDescription, setJobDescription] = useState(initial?.jobDescription ?? '');
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [docKind, setDocKind] = useState<DocumentKind>('RESUME');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        companyName: companyName.trim(),
        role: role.trim(),
        stage,
        statusNote: statusNote.trim() || undefined,
        contactId: contactId || (initial ? null : undefined),
        location: location.trim() || undefined,
        source: source.trim() || undefined,
        url: url.trim() || undefined,
        salaryNotes: salaryNotes.trim() || undefined,
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        appliedAt: appliedAt ? new Date(`${appliedAt}T12:00:00Z`).toISOString() : undefined,
        followUpAt: followUpAt ? new Date(`${followUpAt}T12:00:00Z`).toISOString() : undefined,
        jobDescription: jobDescription.trim() || undefined,
      };

      const saved = initial
        ? await apiFetch<ApplicationRecord>(`/applications/${initial.id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiFetch<ApplicationRecord>('/applications', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      if (resumeFile) {
        const fd = new FormData();
        fd.append('file', resumeFile);
        fd.append('applicationId', saved.id);
        fd.append('kind', docKind);
        await apiFetch('/docs/upload', { method: 'POST', body: fd });
      }

      onSaved(initial ? 'Application updated' : 'Application created');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save application.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted">
              {initial ? 'Edit opportunity' : 'New opportunity'}
            </p>
            <h2 className="text-xl font-bold text-ink">
              {initial ? `${initial.company.name} — ${initial.role}` : 'Add an application'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-lg text-slate-600 hover:bg-slate-200"
          >
            ×
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-slate-600">
            Company *
            <input
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="e.g. Linear"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Role *
            <input
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Full-Stack Engineer"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Stage
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as ApplicationStage)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            >
              {ALL_STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Status note
            <input
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="e.g. Recruiter screen scheduled"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Applied date
            <input
              type="date"
              value={appliedAt}
              onChange={(e) => setAppliedAt(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Follow-up date
            <input
              type="date"
              value={followUpAt}
              onChange={(e) => setFollowUpAt(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Location
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Remote, NYC, Hybrid"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Source
            <input
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="LinkedIn, Referral, Careers page"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Job URL
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Salary notes
            <input
              value={salaryNotes}
              onChange={(e) => setSalaryNotes(e.target.value)}
              placeholder="$150k–$180k + equity"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Linked contact
            <select
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            >
              <option value="">None</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.company ? ` (${c.company.name})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Tags (comma-separated)
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="priority, referral, backend"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Document kind
            <select
              value={docKind}
              onChange={(e) => setDocKind(e.target.value as DocumentKind)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            >
              {ALL_DOCUMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {DOCUMENT_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Upload document (PDF, DOC, DOCX, TXT, MD — max 5 MB)
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.md"
              onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
              className="mt-1 block w-full text-xs font-normal text-slate-600"
            />
          </label>
          <label className="text-xs font-semibold text-slate-600 sm:col-span-2">
            Job description
            <textarea
              rows={4}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Paste the job description for keyword matching and reference..."
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-brand-500"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 sm:col-span-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
            >
              {saving ? 'Saving…' : initial ? 'Save changes' : 'Save application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
