/**
 * Matriks Cek RBAC Backend (Route × Role) — mengacu implementation_plan.md §7.3
 *
 * | Route                               | Guest | MEMBER | STAFF | ADMIN |
 * | ----------------------------------- | :---: | :----: | :---: | :---: |
 * | GET  /api/health                    |  200  |  200   |  200  |  200  |
 * | GET  /api/books                     |  200  |  200   |  200  |  200  |
 * | GET  /api/categories                |  200  |  200   |  200  |  200  |
 * | GET  /api/racks                     |  200  |  200   |  200  |  200  |
 * | GET  /api/operating-hours           |  200  |  200   |  200  |  200  |
 * | GET  /api/holidays                  |  200  |  200   |  200  |  200  |
 * | GET  /api/settings                  |  200* |  200*  |  200  |  200  |
 * | GET  /api/recommendations           |  200  |  200   |  200  |  200  |
 * | GET  /api/auth/me                   |  401  |  200   |  200  |  200  |
 * | GET  /api/notifications             |  401  |  200   |  200  |  200  |
 * | GET  /api/loans                     |  401  |  200   |  200  |  200  |
 * | GET  /api/fines                     |  401  |  200   |  200  |  200  |
 * | GET  /api/qr/:code (valid/notfound) |  401  |  403   |  404  |  404  |
 * | GET  /api/users                     |  401  |  403   |  200  |  200  |
 * | POST /api/books (empty body -> 400) |  401  |  403   |  400  |  400  |
 * | GET  /api/reviews                   |  401  |  403   |  200  |  200  |
 * | GET  /api/reports/dashboard         |  401  |  403   |  200* |  200  |
 * | GET  /api/reports/loans             |  401  |  403   |  200  |  200  |
 * | GET  /api/reports/fines             |  401  |  403   |  200  |  200  |
 * | PUT  /api/settings                  |  401  |  403   |  403  |  400  |
 * | PUT  /api/operating-hours           |  401  |  403   |  403  |  400  |
 * | POST /api/holidays                  |  401  |  403   |  403  |  400  |
 * | DELETE /api/users/:id               |  401  |  403   |  403  |  404  |
 * | POST /api/fines/:id/waive           |  401  |  403   |  403  |  400  |
 * | GET  /api/audit-logs                |  401  |  403   |  403  |  200  |
 * (* = subset/filtered sesuai aturan role)
 */

import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { authHeader, loginAs, type TestAuthSession } from '../helpers/auth.js';

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';
type ActorKind = 'guest' | 'MEMBER' | 'STAFF' | 'ADMIN';

const DUMMY_UUID = '99999999-9999-4999-8999-999999999999';

interface RbacCase {
  label: string;
  method: HttpMethod;
  path: string;
  body?: Record<string, unknown>;
  expected: Record<ActorKind, number>;
}

const RBAC_MATRIX: readonly RbacCase[] = [
  {
    label: 'GET /api/health',
    method: 'get',
    path: '/api/health',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/books',
    method: 'get',
    path: '/api/books',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/categories',
    method: 'get',
    path: '/api/categories',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/racks',
    method: 'get',
    path: '/api/racks',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/operating-hours',
    method: 'get',
    path: '/api/operating-hours',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/holidays',
    method: 'get',
    path: '/api/holidays',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/settings',
    method: 'get',
    path: '/api/settings',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/recommendations',
    method: 'get',
    path: '/api/recommendations',
    expected: { guest: 200, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/auth/me',
    method: 'get',
    path: '/api/auth/me',
    expected: { guest: 401, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/notifications',
    method: 'get',
    path: '/api/notifications',
    expected: { guest: 401, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/loans',
    method: 'get',
    path: '/api/loans',
    expected: { guest: 401, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/fines',
    method: 'get',
    path: '/api/fines',
    expected: { guest: 401, MEMBER: 200, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/qr/:code',
    method: 'get',
    path: '/api/qr/Zz99X',
    expected: { guest: 401, MEMBER: 403, STAFF: 404, ADMIN: 404 },
  },
  {
    label: 'GET /api/users',
    method: 'get',
    path: '/api/users',
    expected: { guest: 401, MEMBER: 403, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'POST /api/books',
    method: 'post',
    path: '/api/books',
    body: {},
    expected: { guest: 401, MEMBER: 403, STAFF: 400, ADMIN: 400 },
  },
  {
    label: 'GET /api/reviews',
    method: 'get',
    path: '/api/reviews',
    expected: { guest: 401, MEMBER: 403, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/reports/dashboard',
    method: 'get',
    path: '/api/reports/dashboard',
    expected: { guest: 401, MEMBER: 403, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/reports/loans',
    method: 'get',
    path: '/api/reports/loans?from=2026-12-01&to=2026-12-31',
    expected: { guest: 401, MEMBER: 403, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'GET /api/reports/fines',
    method: 'get',
    path: '/api/reports/fines?from=2026-12-01&to=2026-12-31',
    expected: { guest: 401, MEMBER: 403, STAFF: 200, ADMIN: 200 },
  },
  {
    label: 'PUT /api/settings',
    method: 'put',
    path: '/api/settings',
    body: {},
    expected: { guest: 401, MEMBER: 403, STAFF: 403, ADMIN: 400 },
  },
  {
    label: 'PUT /api/operating-hours',
    method: 'put',
    path: '/api/operating-hours',
    body: {},
    expected: { guest: 401, MEMBER: 403, STAFF: 403, ADMIN: 400 },
  },
  {
    label: 'POST /api/holidays',
    method: 'post',
    path: '/api/holidays',
    body: {},
    expected: { guest: 401, MEMBER: 403, STAFF: 403, ADMIN: 400 },
  },
  {
    label: 'DELETE /api/users/:id',
    method: 'delete',
    path: `/api/users/${DUMMY_UUID}`,
    expected: { guest: 401, MEMBER: 403, STAFF: 403, ADMIN: 404 },
  },
  {
    label: 'POST /api/fines/:id/waive',
    method: 'post',
    path: `/api/fines/${DUMMY_UUID}/waive`,
    body: {},
    expected: { guest: 401, MEMBER: 403, STAFF: 403, ADMIN: 400 },
  },
  {
    label: 'GET /api/audit-logs',
    method: 'get',
    path: '/api/audit-logs',
    expected: { guest: 401, MEMBER: 403, STAFF: 403, ADMIN: 200 },
  },
];

describe('RBAC Matrix verification across guest, MEMBER, STAFF, and ADMIN', () => {
  const app = createApp();
  let memberSession: TestAuthSession;
  let staffSession: TestAuthSession;
  let adminSession: TestAuthSession;

  beforeAll(async () => {
    [memberSession, staffSession, adminSession] = await Promise.all([
      loginAs('MEMBER'),
      loginAs('STAFF'),
      loginAs('ADMIN'),
    ]);
  });

  function headersFor(actor: ActorKind): Record<string, string> {
    if (actor === 'MEMBER') return authHeader(memberSession.accessToken);
    if (actor === 'STAFF') return authHeader(staffSession.accessToken);
    if (actor === 'ADMIN') return authHeader(adminSession.accessToken);
    return {};
  }

  it.each(RBAC_MATRIX)('$label enforces role matrix', async (testCase) => {
    const actors: readonly ActorKind[] = ['guest', 'MEMBER', 'STAFF', 'ADMIN'];

    for (const actor of actors) {
      let req = request(app)[testCase.method](testCase.path).set(headersFor(actor));
      if (testCase.body !== undefined) {
        req = req.send(testCase.body);
      }
      const res = await req;
      expect(res.status, `${testCase.label} as ${actor}`).toBe(testCase.expected[actor]);
    }
  });
});
