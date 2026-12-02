import assert from 'node:assert/strict';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';

const API_URL = process.env.E2E_API_URL || 'http://localhost:4000';
const ALLOWED_ORIGIN = process.env.E2E_ORIGIN || 'http://localhost:3000';

class CookieJar {
  constructor() {
    this.cookies = new Map();
  }

  applySetCookie(headerValue) {
    if (!headerValue) return;
    const parts = headerValue.split(';').map((p) => p.trim());
    const [name, ...rest] = parts[0].split('=');
    const value = rest.join('=');
    const lowerAttrs = parts.slice(1).map((p) => p.toLowerCase());
    const expired =
      !value ||
      lowerAttrs.some((a) => a === 'max-age=0' || a.startsWith('expires=thu, 01 jan 1970'));
    if (expired) {
      this.cookies.delete(name);
    } else {
      this.cookies.set(name, value);
    }
  }

  header() {
    if (this.cookies.size === 0) return '';
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  has(name) {
    return this.cookies.has(name);
  }
}

async function req(path, options = {}, jar = null, origin = ALLOWED_ORIGIN) {
  const headers = new Headers(options.headers || {});
  const cookieHeader = jar?.header();
  if (cookieHeader) headers.set('Cookie', cookieHeader);
  if (
    origin &&
    ['POST', 'PUT', 'PATCH', 'DELETE'].includes((options.method || 'GET').toUpperCase())
  ) {
    if (!headers.has('Origin')) headers.set('Origin', origin);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  const setCookie = res.headers.get('set-cookie');
  if (jar && setCookie) {
    jar.applySetCookie(setCookie);
  }

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, data: json, raw: text };
}

test('Applyboard live E2E flow with cookie jar, logout, and BullMQ/file cleanup', async () => {
  const prisma = new PrismaClient();
  const stamp = Date.now();
  const email1 = `e2e-user1-${stamp}@applyboard.local`;
  const email2 = `e2e-user2-${stamp}@applyboard.local`;
  const password = 'StrongE2EPassword123!';

  const jar1 = new CookieJar();
  const jar2 = new CookieJar();
  let cleanupCookieHeader = '';
  const createdDocIds = [];
  const createdTaskIds = [];

  try {
    // 1. Register & Login via CookieJar
    const reg1 = await req(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ email: email1, name: 'E2E User 1', password }),
      },
      jar1,
    );
    assert.equal(reg1.status, 201);
    assert.match(reg1.headers.get('set-cookie') || '', /applyboard_token=.*HttpOnly/i);
    assert.ok(reg1.headers.get('x-ratelimit-limit'));

    const login1 = await req(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email: email1, password }),
      },
      jar1,
    );
    assert.equal(login1.status, 201);
    assert.equal(jar1.has('applyboard_token'), true);
    cleanupCookieHeader = jar1.header();

    const me1 = await req('/auth/me', { method: 'GET' }, jar1);
    assert.equal(me1.status, 200);
    assert.equal(me1.data.email, email1);

    const reg2 = await req(
      '/auth/register',
      {
        method: 'POST',
        body: JSON.stringify({ email: email2, name: 'E2E User 2', password }),
      },
      jar2,
    );
    assert.equal(reg2.status, 201);
    assert.equal(jar2.has('applyboard_token'), true);

    // 2. CSRF Origin validation on cookie-authenticated state-changing request
    const csrfBad = await req(
      '/contacts',
      {
        method: 'POST',
        body: JSON.stringify({ name: 'Evil CSRF' }),
      },
      jar1,
      'https://evil.example',
    );
    assert.equal(csrfBad.status, 403);

    // 3. Contact CRUD + Application linked to contact
    const contactRes = await req(
      '/contacts',
      {
        method: 'POST',
        body: JSON.stringify({
          name: 'Jordan Recruiter',
          email: 'jordan@linear.app',
          companyName: 'Linear',
          roleTitle: 'Recruiter',
        }),
      },
      jar1,
    );
    assert.equal(contactRes.status, 201);
    const contactId = contactRes.data.id;

    const contactPatch = await req(
      `/contacts/${contactId}`,
      { method: 'PATCH', body: JSON.stringify({ roleTitle: 'Lead Recruiter' }) },
      jar1,
    );
    assert.equal(contactPatch.status, 200);
    assert.equal(contactPatch.data.roleTitle, 'Lead Recruiter');

    const appRes = await req(
      '/applications',
      {
        method: 'POST',
        body: JSON.stringify({
          companyName: 'Linear',
          role: 'Senior Engineer',
          stage: 'APPLIED',
          contactId,
          appliedAt: new Date().toISOString(),
        }),
      },
      jar1,
    );
    assert.equal(appRes.status, 201);
    assert.equal(appRes.data.contactId, contactId);
    const appId = appRes.data.id;

    const stageRes = await req(
      `/applications/${appId}/stage`,
      {
        method: 'PATCH',
        body: JSON.stringify({ stage: 'SCREEN', statusNote: 'Recruiter call booked' }),
      },
      jar1,
    );
    assert.equal(stageRes.status, 200);
    assert.equal(stageRes.data.stage, 'SCREEN');

    const clearContact = await req(
      `/applications/${appId}`,
      { method: 'PATCH', body: JSON.stringify({ contactId: null }) },
      jar1,
    );
    assert.equal(clearContact.status, 200);
    assert.equal(clearContact.data.contactId, null);

    // 4. Cross-user authorization isolation
    const crossGet = await req(`/applications/${appId}`, { method: 'GET' }, jar2);
    assert.equal(crossGet.status, 404);
    const crossContactDel = await req(`/contacts/${contactId}`, { method: 'DELETE' }, jar2);
    assert.equal(crossContactDel.status, 404);

    // 5. Document upload (valid PDF + spoofed MIME rejection) & download
    const validPdf = new FormData();
    validPdf.append(
      'file',
      new Blob(['%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'], { type: 'application/pdf' }),
      'cover.pdf',
    );
    validPdf.append('applicationId', appId);
    validPdf.append('kind', 'COVER_LETTER');
    const uploadOk = await req('/docs/upload', { method: 'POST', body: validPdf }, jar1);
    assert.equal(uploadOk.status, 201);
    assert.equal(uploadOk.data.kind, 'COVER_LETTER');
    createdDocIds.push(uploadOk.data.id);

    const dlRes = await req(`/docs/${uploadOk.data.id}/download`, { method: 'GET' }, jar1);
    assert.equal(dlRes.status, 200);
    assert.match(dlRes.raw, /^%PDF-1\.4/);

    const spoofedPdf = new FormData();
    spoofedPdf.append(
      'file',
      new Blob(['MZ\x90\x00not-a-pdf'], { type: 'application/pdf' }),
      'spoof.pdf',
    );
    const uploadBad = await req('/docs/upload', { method: 'POST', body: spoofedPdf }, jar1);
    assert.equal(uploadBad.status, 400);

    // 6. Task reminder + ICS export
    const dueAt = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const taskRes = await req(
      '/tasks',
      {
        method: 'POST',
        body: JSON.stringify({ title: 'Follow up with Linear', applicationId: appId, dueAt }),
      },
      jar1,
    );
    assert.equal(taskRes.status, 201);
    assert.ok(taskRes.data.reminderJobId);
    createdTaskIds.push(taskRes.data.id);

    const icsRes = await req('/tasks/calendar.ics', { method: 'GET' }, jar1);
    assert.equal(icsRes.status, 200);
    assert.match(icsRes.raw, /BEGIN:VCALENDAR/);
    assert.match(icsRes.raw, /TRIGGER:-PT30M/);

    // 7. CSV Import, Reports, and NLP fallback
    const csvRes = await req(
      '/import/csv',
      {
        method: 'POST',
        body: JSON.stringify({
          csv: 'company,role,stage\nVercel,Frontend Engineer,APPLIED\nBroken,,APPLIED',
        }),
      },
      jar1,
    );
    assert.equal(csvRes.status, 201);
    assert.equal(csvRes.data.imported, 1);
    assert.equal(csvRes.data.rejected, 1);

    const reportRes = await req('/reports/summary', { method: 'GET' }, jar1);
    assert.equal(reportRes.status, 200);
    assert.ok(reportRes.data.total >= 2);

    const nlpRes = await req(
      '/nlp/keywords',
      {
        method: 'POST',
        body: JSON.stringify({
          text: 'Seeking TypeScript, React, PostgreSQL, and Docker experience for backend and frontend systems.',
          resumeText: 'Experienced with TypeScript and PostgreSQL.',
        }),
      },
      jar1,
    );
    assert.equal(nlpRes.status, 201);
    assert.ok(nlpRes.data.keywords.some((k) => k.toLowerCase() === 'typescript'));
    assert.equal(typeof nlpRes.data.matchScore, 'number');

    // 8. Logout verification via CookieJar
    const logoutRes = await req('/auth/logout', { method: 'POST' }, jar1);
    assert.equal(logoutRes.status, 201);
    const clearHeader = logoutRes.headers.get('set-cookie') || '';
    assert.match(clearHeader, /applyboard_token=;/);
    assert.match(clearHeader, /Path=\//i);
    assert.match(clearHeader, /Expires=Thu, 01 Jan 1970/i);
    assert.equal(jar1.has('applyboard_token'), false);
    assert.equal(jar1.header(), '');

    const afterLogout = await req('/auth/me', { method: 'GET' }, jar1);
    assert.equal(afterLogout.status, 401);
  } finally {
    // Cancel any created BullMQ reminders and delete uploaded files via API before deleting users
    if (cleanupCookieHeader) {
      const cleanupJar = new CookieJar();
      cleanupJar.cookies.set(
        'applyboard_token',
        cleanupCookieHeader.replace(/^applyboard_token=/, ''),
      );
      for (const taskId of createdTaskIds) {
        await req(`/tasks/${taskId}`, { method: 'DELETE' }, cleanupJar).catch(() => undefined);
      }
      for (const docId of createdDocIds) {
        await req(`/docs/${docId}`, { method: 'DELETE' }, cleanupJar).catch(() => undefined);
      }
    }

    await prisma.user.deleteMany({
      where: { email: { in: [email1, email2] } },
    });
    await prisma.$disconnect();
  }
});
