'use client';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch, downloadProtectedFile, isSafeHttpUrl } from '@/lib/api';
import {
  ALL_DOCUMENT_KINDS,
  ALL_STAGES,
  ApplicationRecord,
  ApplicationStage,
  Contact,
  DOCUMENT_KIND_LABELS,
  DocumentKind,
  STAGE_BADGE_CLASSES,
  STAGE_LABELS,
} from '@/lib/types';

interface Props {
  applicationId: string;
  contacts: Contact[];
  onClose: () => void;
  onEdit: (app: ApplicationRecord) => void;
  onChanged: (message: string) => void;
}

export function ApplicationDetailModal({
  applicationId,
  contacts,
  onClose,
  onEdit,
  onChanged,
}: Props) {
  const [app, setApp] = useState<ApplicationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [docKind, setDocKind] = useState<DocumentKind>('RESUME');

  async function loadDetail() {
    setLoading(true);
    setError(null);
    try {
      const detail = await apiFetch<ApplicationRecord>(`/applications/${applicationId}`);
      setApp(detail);
      setStatusNote(detail.statusNote ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load details.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId]);

  async function handleStageChange(nextStage: ApplicationStage) {
    if (!app) return;
    try {
      await apiFetch(`/applications/${app.id}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage, statusNote: statusNote.trim() || undefined }),
      });
      await loadDetail();
      onChanged(`Moved to ${STAGE_LABELS[nextStage]}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stage.');
    }
  }

  async function handleAddNote(e: FormEvent) {
    e.preventDefault();
    if (!app || !noteText.trim()) return;
    try {
      await apiFetch(`/applications/${app.id}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content: noteText.trim() }),
      });
      setNoteText('');
      await loadDetail();
      onChanged('Note added');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add note.');
    }
  }

  async function handleAddTask(e: FormEvent) {
    e.preventDefault();
    if (!app || !taskTitle.trim()) return;
    try {
      await apiFetch('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          applicationId: app.id,
          title: taskTitle.trim(),
          kind: 'Follow-up',
          dueAt: taskDue ? new Date(taskDue).toISOString() : undefined,
        }),
      });
      setTaskTitle('');
      setTaskDue('');
      await loadDetail();
      onChanged('Reminder task scheduled');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create task.');
    }
  }

  async function handleContactChange(nextContactId: string) {
    if (!app) return;
    try {
      await apiFetch(`/applications/${app.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ contactId: nextContactId || null }),
      });
      await loadDetail();
      onChanged(nextContactId ? 'Contact linked' : 'Contact cleared');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update contact.');
    }
  }

  async function handleFileUpload(file: File) {
    if (!app) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('applicationId', app.id);
    fd.append('kind', docKind);
    try {
      await apiFetch('/docs/upload', { method: 'POST', body: fd });
      await loadDetail();
      onChanged('Document uploaded');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    }
  }

  async function handleDelete() {
    if (!app || !confirm(`Delete ${app.company.name} — ${app.role}?`)) return;
    try {
      await apiFetch(`/applications/${app.id}`, { method: 'DELETE' });
      onChanged('Application deleted');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
            Application details
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-2.5 py-1 text-lg text-slate-600 hover:bg-slate-200"
          >
            ×
          </button>
        </div>

        {loading && <p className="py-8 text-center text-sm text-muted">Loading details…</p>}
        {error && (
          <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}

        {app && !loading && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-ink">{app.company.name}</h2>
                <p className="text-sm text-slate-600">{app.role}</p>
                <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
                  {app.location && <span>📍 {app.location}</span>}
                  {app.source && <span>• Source: {app.source}</span>}
                  {app.salaryNotes && <span>• 💰 {app.salaryNotes}</span>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md px-2.5 py-1 text-xs font-bold ${STAGE_BADGE_CLASSES[app.stage]}`}
                >
                  {STAGE_LABELS[app.stage]}
                </span>
                <button
                  type="button"
                  onClick={() => onEdit(app)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  Delete
                </button>
              </div>
            </div>

            {/* Stage + Status Note */}
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-600">
                Move stage
                <select
                  value={app.stage}
                  onChange={(e) => handleStageChange(e.target.value as ApplicationStage)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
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
                  onBlur={() => handleStageChange(app.stage)}
                  placeholder="Add context for current stage"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                />
              </label>
            </div>

            {/* Linked Contact */}
            <section className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-ink">Linked contact</h3>
                  {app.contact ? (
                    <p className="mt-1 text-xs text-slate-700">
                      <span className="font-semibold">{app.contact.name}</span>
                      {app.contact.roleTitle ? ` • ${app.contact.roleTitle}` : ''}
                      {app.contact.email ? ` • ${app.contact.email}` : ''}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-muted">No contact linked.</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Linked contact"
                    value={app.contact?.id ?? ''}
                    onChange={(e) => handleContactChange(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">None</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.company ? ` (${c.company.name})` : ''}
                      </option>
                    ))}
                  </select>
                  {app.contact && (
                    <button
                      type="button"
                      onClick={() => handleContactChange('')}
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Tags & URL */}
            <div className="flex flex-wrap items-center gap-2">
              {app.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700"
                >
                  #{tag}
                </span>
              ))}
              {isSafeHttpUrl(app.url) && (
                <a
                  href={app.url!}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-brand-600 hover:underline"
                >
                  ↗ Open job listing
                </a>
              )}
            </div>

            {/* Tasks & Reminders */}
            <section className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-ink">Tasks & reminders</h3>
              <ul className="mt-2 space-y-2">
                {(app.tasks ?? []).map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                  >
                    <span className={t.completed ? 'line-through text-muted' : 'text-ink'}>
                      {t.title}
                    </span>
                    <span className="text-muted">
                      {t.dueAt ? new Date(t.dueAt).toLocaleString() : 'No due date'}
                    </span>
                  </li>
                ))}
                {(app.tasks ?? []).length === 0 && (
                  <li className="text-xs text-muted">No tasks linked yet.</li>
                )}
              </ul>
              <form onSubmit={handleAddTask} className="mt-3 flex flex-wrap gap-2">
                <input
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="New follow-up task…"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <input
                  type="datetime-local"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600"
                >
                  Add task
                </button>
              </form>
            </section>

            {/* Documents */}
            <section className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-ink">Documents</h3>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Document kind"
                    value={docKind}
                    onChange={(e) => setDocKind(e.target.value as DocumentKind)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    {ALL_DOCUMENT_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {DOCUMENT_KIND_LABELS[k]}
                      </option>
                    ))}
                  </select>
                  <label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    + Upload file
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.txt,.md"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(f);
                      }}
                    />
                  </label>
                </div>
              </div>
              <ul className="mt-2 space-y-2">
                {(app.documents ?? []).map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                        {DOCUMENT_KIND_LABELS[doc.kind] ?? doc.kind}
                      </span>
                      <span>
                        {doc.originalName}{' '}
                        <span className="text-muted">({Math.round(doc.sizeBytes / 1024)} KB)</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadProtectedFile(`/docs/${doc.id}/download`, doc.originalName)
                      }
                      className="font-semibold text-brand-600 hover:underline"
                    >
                      Download
                    </button>
                  </li>
                ))}
                {(app.documents ?? []).length === 0 && (
                  <li className="text-xs text-muted">No documents attached.</li>
                )}
              </ul>
            </section>

            {/* Notes */}
            <section className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-ink">Notes</h3>
              <ul className="mt-2 space-y-2">
                {(app.notes ?? []).map((note) => (
                  <li key={note.id} className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                    <p>{note.content}</p>
                    <span className="mt-1 block text-[10px] text-muted">
                      {new Date(note.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
                {(app.notes ?? []).length === 0 && (
                  <li className="text-xs text-muted">No notes yet.</li>
                )}
              </ul>
              <form onSubmit={handleAddNote} className="mt-3 flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Write an interview or recruiter note…"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-brand-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-600"
                >
                  Save note
                </button>
              </form>
            </section>

            {/* Job Description */}
            {app.jobDescription && (
              <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold text-ink">Job description</h3>
                <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                  {app.jobDescription}
                </p>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
