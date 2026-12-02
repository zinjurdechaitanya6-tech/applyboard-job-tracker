'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ApplicationDetailModal } from '@/components/ApplicationDetailModal';
import { ApplicationModal } from '@/components/ApplicationModal';
import { CsvImportModal, QuickAddModal } from '@/components/ImportModals';
import {
  apiFetch,
  downloadProtectedFile,
  isSafeHttpUrl,
  logoutSession,
} from '@/lib/api';
import {
  ALL_STAGES,
  ApplicationRecord,
  ApplicationStage,
  Contact,
  KeywordResult,
  ReportsSummary,
  STAGE_BADGE_CLASSES,
  STAGE_LABELS,
  TailorResult,
  TaskRecord,
  User,
} from '@/lib/types';

type Tab = 'overview' | 'applications' | 'tasks' | 'contacts' | 'insights' | 'tailor';

export default function DashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('overview');
  const [user, setUser] = useState<User | null>(null);
  const [apps, setApps] = useState<ApplicationRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [summary, setSummary] = useState<ReportsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Filters & view state
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<string>('');
  const [boardMode, setBoardMode] = useState(false);

  // Modals
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<ApplicationRecord | null>(null);
  const [detailAppId, setDetailAppId] = useState<string | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Task form
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');

  // Contact form
  const [editingContactId, setEditingContactId] = useState<string | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactCompany, setContactCompany] = useState('');
  const [contactRole, setContactRole] = useState('');

  // Resume Tailor
  const [jdInput, setJdInput] = useState('');
  const [resumeInput, setResumeInput] = useState('');
  const [resumeFileName, setResumeFileName] = useState<string | null>(null);
  const [extractingResume, setExtractingResume] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState('');
  const [nlpResult, setNlpResult] = useState<KeywordResult | null>(null);
  const [nlpLoading, setNlpLoading] = useState(false);
  const [tailorResult, setTailorResult] = useState<TailorResult | null>(null);
  const [tailorLoading, setTailorLoading] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 2600);
  }, []);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [me, appsData, tasksData, contactsData, reportData] = await Promise.all([
        apiFetch<User>('/auth/me'),
        apiFetch<ApplicationRecord[]>('/applications'),
        apiFetch<TaskRecord[]>('/tasks'),
        apiFetch<Contact[]>('/contacts'),
        apiFetch<ReportsSummary>('/reports/summary'),
      ]);
      setUser(me);
      setApps(appsData);
      setTasks(tasksData);
      setContacts(contactsData);
      setSummary(reportData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load workspace.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    return apps.filter((a) => {
      const matchesQuery =
        !q ||
        a.company.name.toLowerCase().includes(q) ||
        a.role.toLowerCase().includes(q) ||
        (a.location ?? '').toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q));
      const matchesStage = !stageFilter || a.stage === stageFilter;
      return matchesQuery && matchesStage;
    });
  }, [apps, search, stageFilter]);

  async function moveStage(appId: string, nextStage: ApplicationStage) {
    try {
      await apiFetch(`/applications/${appId}/stage`, {
        method: 'PATCH',
        body: JSON.stringify({ stage: nextStage }),
      });
      showToast(`Moved to ${STAGE_LABELS[nextStage]}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stage.');
    }
  }

  async function toggleTask(task: TaskRecord) {
    try {
      await apiFetch(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ completed: !task.completed }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update task.');
    }
  }

  async function deleteTask(id: string) {
    try {
      await apiFetch(`/tasks/${id}`, { method: 'DELETE' });
      showToast('Task deleted');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete task.');
    }
  }

  async function addTask(e: FormEvent) {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    try {
      await apiFetch('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          dueAt: newTaskDue ? new Date(newTaskDue).toISOString() : undefined,
        }),
      });
      setNewTaskTitle('');
      setNewTaskDue('');
      showToast('Task added');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create task.');
    }
  }

  function startEditContact(c: Contact) {
    setEditingContactId(c.id);
    setContactName(c.name);
    setContactEmail(c.email ?? '');
    setContactPhone(c.phone ?? '');
    setContactCompany(c.company?.name ?? '');
    setContactRole(c.roleTitle ?? '');
  }

  function resetContactForm() {
    setEditingContactId(null);
    setContactName('');
    setContactEmail('');
    setContactPhone('');
    setContactCompany('');
    setContactRole('');
  }

  async function saveContact(e: FormEvent) {
    e.preventDefault();
    if (!contactName.trim()) return;
    try {
      const payload = {
        name: contactName.trim(),
        email: contactEmail.trim() || undefined,
        phone: contactPhone.trim() || undefined,
        companyName: contactCompany.trim(),
        roleTitle: contactRole.trim() || undefined,
      };
      if (editingContactId) {
        await apiFetch(`/contacts/${editingContactId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('Contact updated');
      } else {
        await apiFetch('/contacts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Contact saved');
      }
      resetContactForm();
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save contact.');
    }
  }

  async function deleteContact(c: Contact) {
    if (!confirm(`Delete contact ${c.name}?`)) return;
    try {
      await apiFetch(`/contacts/${c.id}`, { method: 'DELETE' });
      if (editingContactId === c.id) resetContactForm();
      showToast('Contact deleted');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete contact.');
    }
  }

  async function handleResumeUpload(file: File) {
    setExtractingResume(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ filename: string; text: string }>('/nlp/extract-resume', {
        method: 'POST',
        body: fd,
      });
      setResumeInput(res.text);
      setResumeFileName(res.filename);
      showToast(`Extracted text from ${res.filename}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract resume text.');
    } finally {
      setExtractingResume(false);
    }
  }

  async function extractKeywords(e: FormEvent) {
    e.preventDefault();
    if (jdInput.trim().length < 20) {
      setError('Paste at least 20 characters of job description text.');
      return;
    }
    setNlpLoading(true);
    setError(null);
    try {
      const res = await apiFetch<KeywordResult>('/nlp/keywords', {
        method: 'POST',
        body: JSON.stringify({
          text: jdInput,
          resumeText: resumeInput || undefined,
        }),
      });
      setNlpResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Keyword extraction failed.');
    } finally {
      setNlpLoading(false);
    }
  }

  async function generateTailoredResume() {
    if (jdInput.trim().length < 20 || resumeInput.trim().length < 20) {
      setError('Provide at least 20 characters for both the job description and resume text.');
      return;
    }
    setTailorLoading(true);
    setError(null);
    try {
      const res = await apiFetch<TailorResult>('/nlp/tailor', {
        method: 'POST',
        body: JSON.stringify({
          text: jdInput,
          resumeText: resumeInput,
        }),
      });
      setTailorResult(res);
      showToast('Tailored resume generated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tailored resume generation failed.');
    } finally {
      setTailorLoading(false);
    }
  }

  async function logout() {
    await logoutSession();
    router.push('/login');
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted">
        Loading your Applyboard workspace…
      </div>
    );
  }

  const openTasks = tasks.filter((t) => !t.completed);
  const activeCount = apps.filter((a) =>
    ['APPLIED', 'OA', 'SCREEN', 'TECH', 'HM'].includes(a.stage),
  ).length;
  const interviewCount = apps.filter((a) =>
    ['SCREEN', 'TECH', 'HM'].includes(a.stage),
  ).length;
  const offerCount = apps.filter((a) =>
    ['OFFER', 'ACCEPTED'].includes(a.stage),
  ).length;
  const weeklyGoal = user?.weeklyGoal ?? 5;

  return (
    <div className="min-h-screen bg-surface lg:flex">
      {/* Sidebar */}
      <aside className="border-b border-slate-200 bg-white p-4 lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-60 lg:flex-col lg:border-b-0 lg:border-r lg:p-5">
        <div className="flex items-center justify-between lg:mb-6">
          <div className="flex items-center gap-2.5">
            <div className="grid h-7 w-7 place-items-center rounded-lg bg-brand-500 text-sm font-extrabold text-white">
              a
            </div>
            <span className="text-lg font-extrabold tracking-tight text-ink">applyboard</span>
          </div>
          <button
            type="button"
            onClick={logout}
            className="text-xs font-semibold text-muted hover:text-ink lg:hidden"
          >
            Sign out
          </button>
        </div>

        <nav className="mt-3 flex gap-1 overflow-x-auto lg:mt-0 lg:flex-col">
          {(
            [
              ['overview', 'Overview'],
              ['applications', `Applications (${apps.length})`],
              ['tasks', `Tasks (${openTasks.length})`],
              ['contacts', 'Contacts'],
              ['insights', 'Insights'],
              ['tailor', 'Resume tailor'],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                tab === key
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="mt-auto hidden space-y-3 lg:block">
          <div className="rounded-xl border border-brand-100 bg-brand-50/60 p-3.5">
            <p className="text-xs font-bold text-ink">Weekly momentum</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-brand-100">
              <div
                className="h-full rounded-full bg-brand-500"
                style={{ width: `${Math.min(100, (apps.length / weeklyGoal) * 100)}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-muted">
              {Math.min(weeklyGoal, apps.length)} of {weeklyGoal} weekly goal
            </p>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-ink">{user?.name}</p>
              <p className="truncate text-[11px] text-muted">{user?.email}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-md px-2 py-1 text-[11px] font-semibold text-muted hover:bg-slate-100 hover:text-ink"
            >
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-4 sm:p-6 lg:ml-60 lg:p-8">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Header Actions */}
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-muted">
                Workspace / {tab}
              </p>
              <h1 className="text-2xl font-bold text-ink">
                {tab === 'overview' && `Welcome back, ${user?.name ?? 'there'}`}
                {tab === 'applications' && 'Applications'}
                {tab === 'tasks' && 'Tasks & reminders'}
                {tab === 'contacts' && 'Contacts'}
                {tab === 'insights' && 'Search insights'}
                {tab === 'tailor' && 'Resume tailor'}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Quick add URL
              </button>
              <button
                type="button"
                onClick={() => setCsvOpen(true)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Import CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadProtectedFile('/tasks/calendar.ics', 'applyboard-reminders.ics')
                }
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Calendar .ics
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingApp(null);
                  setAppModalOpen(true);
                }}
                className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-600"
              >
                + Add application
              </button>
            </div>
          </header>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard label="Total applications" value={apps.length} />
                <StatCard label="In progress" value={activeCount} />
                <StatCard label="Interviews" value={interviewCount} />
                <StatCard label="Offers" value={offerCount} />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-ink">Recent applications</h2>
                    <button
                      type="button"
                      onClick={() => setTab('applications')}
                      className="text-xs font-semibold text-brand-600 hover:underline"
                    >
                      View all →
                    </button>
                  </div>
                  {apps.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-sm font-semibold text-ink">No applications yet</p>
                      <p className="mt-1 text-xs text-muted">
                        Add your first application or import a CSV to get started.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-100 text-[10px] uppercase text-muted">
                            <th className="py-2 pr-3">Company & Role</th>
                            <th className="py-2 pr-3">Stage</th>
                            <th className="py-2 pr-3">Applied</th>
                            <th className="py-2 text-right">Details</th>
                          </tr>
                        </thead>
                        <tbody>
                          {apps.slice(0, 5).map((a) => (
                            <tr key={a.id} className="border-b border-slate-50 last:border-0">
                              <td className="py-3 pr-3">
                                <p className="font-semibold text-ink">{a.company.name}</p>
                                <p className="text-muted">{a.role}</p>
                              </td>
                              <td className="py-3 pr-3">
                                <span
                                  className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${STAGE_BADGE_CLASSES[a.stage]}`}
                                >
                                  {STAGE_LABELS[a.stage]}
                                </span>
                              </td>
                              <td className="py-3 pr-3 text-muted">
                                {a.appliedAt ? a.appliedAt.slice(0, 10) : '—'}
                              </td>
                              <td className="py-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => setDetailAppId(a.id)}
                                  className="font-semibold text-brand-600 hover:underline"
                                >
                                  Open
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-ink">Up next</h2>
                    <button
                      type="button"
                      onClick={() => setTab('tasks')}
                      className="text-xs font-semibold text-brand-600 hover:underline"
                    >
                      All tasks →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {openTasks.slice(0, 4).map((t) => (
                      <label
                        key={t.id}
                        className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-100 p-2.5 text-xs hover:bg-slate-50"
                      >
                        <input
                          type="checkbox"
                          checked={t.completed}
                          onChange={() => toggleTask(t)}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-ink">{t.title}</p>
                          <p className="text-[11px] text-muted">
                            {t.dueAt ? new Date(t.dueAt).toLocaleDateString() : 'No due date'}
                          </p>
                        </div>
                      </label>
                    ))}
                    {openTasks.length === 0 && (
                      <p className="py-6 text-center text-xs text-muted">
                        No open tasks queued up.
                      </p>
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* APPLICATIONS (LIST + KANBAN) */}
          {tab === 'applications' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search company, role, location, tag…"
                    className="w-64 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
                  />
                  <select
                    value={stageFilter}
                    onChange={(e) => setStageFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">All stages</option>
                    {ALL_STAGES.map((s) => (
                      <option key={s} value={s}>
                        {STAGE_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => setBoardMode((v) => !v)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {boardMode ? 'List view' : 'Kanban board'}
                </button>
              </div>

              {!boardMode ? (
                <section className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 text-[10px] uppercase text-muted">
                        <th className="px-4 py-3">Company & Role</th>
                        <th className="px-4 py-3">Stage</th>
                        <th className="px-4 py-3">Location</th>
                        <th className="px-4 py-3">Applied</th>
                        <th className="px-4 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApps.map((a) => (
                        <tr key={a.id} className="border-b border-slate-50 last:border-0">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-ink">{a.company.name}</p>
                            <p className="text-muted">{a.role}</p>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={a.stage}
                              onChange={(e) =>
                                moveStage(a.id, e.target.value as ApplicationStage)
                              }
                              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                            >
                              {ALL_STAGES.map((s) => (
                                <option key={s} value={s}>
                                  {STAGE_LABELS[s]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-4 py-3 text-muted">{a.location || '—'}</td>
                          <td className="px-4 py-3 text-muted">
                            {a.appliedAt ? a.appliedAt.slice(0, 10) : '—'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setDetailAppId(a.id)}
                              className="font-semibold text-brand-600 hover:underline"
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      ))}
                      {filteredApps.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-xs text-muted">
                            No matching applications found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </section>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-4">
                  {ALL_STAGES.map((stage) => {
                    const columnApps = filteredApps.filter((a) => a.stage === stage);
                    return (
                      <div
                        key={stage}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const id = e.dataTransfer.getData('text/plain');
                          if (id) moveStage(id, stage);
                        }}
                        className="w-64 shrink-0 rounded-xl bg-slate-100/80 p-3"
                      >
                        <div className="mb-3 flex items-center justify-between text-xs font-bold text-ink">
                          <span>{STAGE_LABELS[stage]}</span>
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] text-muted">
                            {columnApps.length}
                          </span>
                        </div>
                        <div className="space-y-2">
                          {columnApps.map((a) => (
                            <article
                              key={a.id}
                              draggable
                              onDragStart={(e) => e.dataTransfer.setData('text/plain', a.id)}
                              onClick={() => setDetailAppId(a.id)}
                              className="cursor-pointer rounded-lg border border-slate-200 bg-white p-3 shadow-sm hover:border-brand-300"
                            >
                              <p className="text-xs font-bold text-ink">{a.role}</p>
                              <p className="text-[11px] text-slate-600">{a.company.name}</p>
                              {a.location && (
                                <p className="mt-1 text-[10px] text-muted">{a.location}</p>
                              )}
                              {isSafeHttpUrl(a.url) && (
                                <a
                                  href={a.url!}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-1 inline-block text-[10px] font-semibold text-brand-600 hover:underline"
                                >
                                  Open listing ↗
                                </a>
                              )}
                            </article>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TASKS */}
          {tab === 'tasks' && (
            <div className="space-y-4">
              <form
                onSubmit={addTask}
                className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4"
              >
                <input
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="Add a follow-up or prep task…"
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="datetime-local"
                  value={newTaskDue}
                  onChange={(e) => setNewTaskDue(e.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600"
                >
                  Add task
                </button>
              </form>

              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="mb-3 text-sm font-bold text-ink">
                  All tasks ({tasks.length}) — In-app / BullMQ reminder 30m before due time + .ics export (no email delivery configured)
                </h2>
                <div className="space-y-2">
                  {tasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 text-xs"
                    >
                      <label className="flex flex-1 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          checked={t.completed}
                          onChange={() => toggleTask(t)}
                        />
                        <div>
                          <p className={t.completed ? 'line-through text-muted' : 'font-semibold text-ink'}>
                            {t.title}
                          </p>
                          <p className="text-[11px] text-muted">
                            {t.application ? `${t.application.company.name} • ` : ''}
                            {t.dueAt ? new Date(t.dueAt).toLocaleString() : 'No due date'}
                          </p>
                        </div>
                      </label>
                      <button
                        type="button"
                        onClick={() => deleteTask(t.id)}
                        className="text-xs font-semibold text-rose-600 hover:underline"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                  {tasks.length === 0 && (
                    <p className="py-8 text-center text-xs text-muted">No tasks yet.</p>
                  )}
                </div>
              </section>
            </div>
          )}

          {/* CONTACTS */}
          {tab === 'contacts' && (
            <div className="space-y-4">
              <form
                onSubmit={saveContact}
                className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
              >
                <input
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Name *"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Email"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  value={contactCompany}
                  onChange={(e) => setContactCompany(e.target.value)}
                  placeholder="Company"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  value={contactRole}
                  onChange={(e) => setContactRole(e.target.value)}
                  placeholder="Title (e.g. Recruiter)"
                  className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
                />
                <div className="flex gap-1.5">
                  <button
                    type="submit"
                    className="flex-1 rounded-lg bg-brand-500 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-600"
                  >
                    {editingContactId ? 'Save' : 'Add contact'}
                  </button>
                  {editingContactId && (
                    <button
                      type="button"
                      onClick={resetContactForm}
                      className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {contacts.map((c) => (
                  <article
                    key={c.id}
                    className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-ink">{c.name}</p>
                      <p className="text-muted">
                        {c.roleTitle || 'Contact'} {c.company ? `• ${c.company.name}` : ''}
                      </p>
                      {c.email && (
                        <a
                          href={`mailto:${c.email}`}
                          className="mt-1 inline-block text-brand-600 hover:underline"
                        >
                          {c.email}
                        </a>
                      )}
                      {c.phone && <p className="mt-0.5 text-muted">{c.phone}</p>}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => startEditContact(c)}
                        className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteContact(c)}
                        className="rounded-md border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
                {contacts.length === 0 && (
                  <p className="col-span-full py-8 text-center text-xs text-muted">
                    No contacts saved yet.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* INSIGHTS */}
          {tab === 'insights' && summary && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatCard label="Total tracked" value={summary.total} />
                <StatCard label="Response rate" value={`${summary.responseRate}%`} />
                <StatCard label="Offer rate" value={`${summary.offerRate}%`} />
                <StatCard
                  label="Avg time to response"
                  value={
                    summary.avgTimeToResponseDays !== null
                      ? `${summary.avgTimeToResponseDays}d`
                      : 'N/A'
                  }
                />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-sm font-bold text-ink">Stage funnel</h2>
                  <div className="space-y-2.5">
                    {ALL_STAGES.map((s) => {
                      const count = summary.funnel[s] ?? 0;
                      const pct = summary.total ? (count / summary.total) * 100 : 0;
                      return (
                        <div key={s} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <span className="col-span-3 text-muted">{STAGE_LABELS[s]}</span>
                          <div className="col-span-8 h-2.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-brand-500"
                              style={{ width: `${Math.max(pct, count ? 4 : 0)}%` }}
                            />
                          </div>
                          <span className="col-span-1 text-right font-semibold text-ink">
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-4 text-sm font-bold text-ink">Applications per week</h2>
                  {summary.perWeek.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted">
                      Add applications to see weekly activity.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {summary.perWeek.map((w) => {
                        const max = Math.max(1, ...summary.perWeek.map((x) => x.count));
                        return (
                          <div
                            key={w.week}
                            className="grid grid-cols-12 items-center gap-2 text-xs"
                          >
                            <span className="col-span-3 text-muted">{w.week.slice(5)}</span>
                            <div className="col-span-8 h-2.5 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-emerald-500"
                                style={{ width: `${Math.max(5, (w.count / max) * 100)}%` }}
                              />
                            </div>
                            <span className="col-span-1 text-right font-semibold text-ink">
                              {w.count}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* RESUME TAILOR */}
          {tab === 'tailor' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <form
                  onSubmit={extractKeywords}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-ink">Job description & resume</h2>
                    <select
                      aria-label="Load JD from application"
                      value={selectedAppId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedAppId(id);
                        const found = apps.find((a) => a.id === id);
                        if (found?.jobDescription) setJdInput(found.jobDescription);
                      }}
                      className="max-w-[220px] rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    >
                      <option value="">Load JD from application…</option>
                      {apps.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.company.name} — {a.role}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    aria-label="Job description"
                    rows={6}
                    required
                    value={jdInput}
                    onChange={(e) => setJdInput(e.target.value)}
                    placeholder="Paste job description text here…"
                    className="w-full rounded-lg border border-slate-200 p-3 text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2">
                    <div className="text-xs text-slate-600">
                      {extractingResume
                        ? 'Extracting resume text…'
                        : resumeFileName
                          ? `Loaded: ${resumeFileName}`
                          : 'Upload resume (TXT, MD, DOCX, PDF) to extract text'}
                    </div>
                    <label className="cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                      Upload resume
                      <input
                        type="file"
                        accept=".txt,.md,.pdf,.docx"
                        className="hidden"
                        disabled={extractingResume}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleResumeUpload(f);
                        }}
                      />
                    </label>
                  </div>
                  <textarea
                    aria-label="Resume text"
                    rows={5}
                    value={resumeInput}
                    onChange={(e) => setResumeInput(e.target.value)}
                    placeholder="Extracted resume text appears here (or paste your resume text directly)…"
                    className="w-full rounded-lg border border-slate-200 p-3 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={nlpLoading || extractingResume}
                      className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-600 disabled:opacity-60"
                    >
                      {nlpLoading ? 'Analyzing…' : 'Extract keywords'}
                    </button>
                    <button
                      type="button"
                      onClick={generateTailoredResume}
                      disabled={tailorLoading || extractingResume}
                      className="rounded-lg border border-brand-200 bg-brand-50 px-4 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-100 disabled:opacity-60"
                    >
                      {tailorLoading ? 'Generating…' : 'Generate tailored resume'}
                    </button>
                  </div>
                </form>

                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <h2 className="text-sm font-bold text-ink">Keyword analysis & match score</h2>
                  {!nlpResult ? (
                    <p className="py-12 text-center text-xs text-muted">
                      Paste a job description, upload or paste your resume, and click Extract keywords.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-4">
                      {nlpResult.matchScore !== null && (
                        <div className="rounded-xl bg-brand-50 p-3 text-xs">
                          <p className="font-bold text-brand-700">
                            Heuristic resume-match score: {nlpResult.matchScore}% (
                            {nlpResult.matchedKeywords.length}/{nlpResult.keywords.length} keywords)
                          </p>
                          <p className="mt-1 text-[11px] text-brand-700/80">
                            {nlpResult.disclaimer}
                          </p>
                        </div>
                      )}
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                          Matched keywords ({nlpResult.matchedKeywords.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {nlpResult.matchedKeywords.length > 0 ? (
                            nlpResult.matchedKeywords.map((kw) => (
                              <button
                                key={`m-${kw}`}
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(kw);
                                  showToast(`Copied "${kw}"`);
                                }}
                                className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700"
                              >
                                ✓ {kw}
                              </button>
                            ))
                          ) : (
                            <span className="text-xs text-muted">No matched keywords yet.</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-amber-700">
                          Missing keywords ({nlpResult.missingKeywords.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {nlpResult.missingKeywords.length > 0 ? (
                            nlpResult.missingKeywords.map((kw) => (
                              <button
                                key={`miss-${kw}`}
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(kw);
                                  showToast(`Copied "${kw}"`);
                                }}
                                className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800"
                              >
                                + {kw}
                              </button>
                            ))
                          ) : (
                            <span className="text-xs text-muted">None — all extracted keywords matched.</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-[11px] text-muted">Source: {nlpResult.source}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(nlpResult.keywords.join(', '));
                            showToast('All keywords copied');
                          }}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Copy all
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {tailorResult && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-ink">Tailored resume draft</h2>
                      <p className="text-[11px] text-muted">
                        Source: {tailorResult.source} • {tailorResult.disclaimer}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(tailorResult.tailoredResume);
                        showToast('Tailored resume copied');
                      }}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Copy tailored resume
                    </button>
                  </div>
                  {tailorResult.suggestions.length > 0 && (
                    <ul className="mb-3 list-disc space-y-1 rounded-xl bg-slate-50 py-3 pl-7 pr-4 text-xs text-slate-700">
                      {tailorResult.suggestions.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  )}
                  <pre className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-100 bg-slate-50 p-4 font-mono text-xs text-slate-800">
                    {tailorResult.tailoredResume}
                  </pre>
                </section>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Modals */}
      {appModalOpen && (
        <ApplicationModal
          initial={editingApp}
          contacts={contacts}
          onClose={() => {
            setAppModalOpen(false);
            setEditingApp(null);
          }}
          onSaved={(msg) => {
            showToast(msg);
            loadAll();
          }}
        />
      )}

      {detailAppId && (
        <ApplicationDetailModal
          applicationId={detailAppId}
          contacts={contacts}
          onClose={() => setDetailAppId(null)}
          onEdit={(app) => {
            setDetailAppId(null);
            setEditingApp(app);
            setAppModalOpen(true);
          }}
          onChanged={(msg) => {
            showToast(msg);
            loadAll();
          }}
        />
      )}

      {csvOpen && (
        <CsvImportModal
          onClose={() => setCsvOpen(false)}
          onImported={(msg) => {
            showToast(msg);
            loadAll();
          }}
        />
      )}

      {quickAddOpen && (
        <QuickAddModal
          onClose={() => setQuickAddOpen(false)}
          onAdded={(msg) => {
            showToast(msg);
            loadAll();
          }}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-ink px-4 py-2 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number | string }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold text-ink">{value}</p>
    </article>
  );
}
