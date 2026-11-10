import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/bootstrap';

export const DEMO_PASSWORD = 'S7etna-Demo-2026';

export async function bootApp(): Promise<INestApplication> {
  const app = await createApp({ logger: false });
  await app.init();
  return app;
}

export async function demoLogin(app: INestApplication, username: string) {
  const res = await request(app.getHttpServer()).post('/api/v1/auth/demo-login').send({ username }).expect(200);
  return res.body as { accessToken: string; refreshToken: string; user: { id: string; patientId?: string; membership?: { hospitalId: string } } };
}

export function api(app: INestApplication, token?: string) {
  const s = request(app.getHttpServer());
  const auth = (r: request.Test) => (token ? r.set('Authorization', `Bearer ${token}`) : r);
  return {
    get: (p: string) => auth(s.get(`/api/v1${p}`)),
    post: (p: string, body?: object) => auth(s.post(`/api/v1${p}`)).send(body ?? {}),
    patch: (p: string, body?: object) => auth(s.patch(`/api/v1${p}`)).send(body ?? {}),
    put: (p: string, body?: object) => auth(s.put(`/api/v1${p}`)).send(body ?? {}),
    del: (p: string) => auth(s.delete(`/api/v1${p}`)),
  };
}

let counter = 0;
const FIRST = ['Amine', 'Soufiane', 'Rania', 'Ilyas', 'Meryem', 'Othmane', 'Kenza', 'Hamza', 'Salma', 'Adil', 'Zineb', 'Ayoub', 'Houda', 'Reda', 'Ghita', 'Nabil'];
function randomWord(len: number) {
  const a = 'bcdfghjklmnprstvz', v = 'aeiou';
  let w = '';
  for (let i = 0; i < len; i++) w += (i % 2 ? v : a)[Math.floor(Math.random() * (i % 2 ? v.length : a.length))];
  return w[0].toUpperCase() + w.slice(1);
}
/** Unique, clearly distinct synthetic identity per call (no database resets needed between tests). */
export function syntheticPatient(overrides: Record<string, unknown> = {}) {
  counter++;
  const day = String(1 + Math.floor(Math.random() * 28)).padStart(2, '0');
  const month = String(1 + Math.floor(Math.random() * 12)).padStart(2, '0');
  return {
    firstName: FIRST[counter % FIRST.length] + ' ' + randomWord(5),
    lastName: randomWord(9),
    dateOfBirth: `${1940 + Math.floor(Math.random() * 70)}-${month}-${day}`,
    sex: 'MALE',
    city: 'Oujda',
    networkConsent: true,
    ...overrides,
  };
}
