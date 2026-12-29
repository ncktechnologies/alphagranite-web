import { configureStore } from '@reduxjs/toolkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const requests = vi.hoisted(() => [] as { url: string; params?: Record<string, unknown> }[]);
vi.mock('@/services/axiosBaseQuery', () => ({
  axiosBaseQuery: () => async (request: { url: string; params?: Record<string, unknown> }) => {
    requests.push(request);
    return { data: { data: {} } };
  },
}));

import { installerTimerApi, templaterTimerApi } from '@/store/api/jobTimers';
import { quietTimerError, timerPagePath, toFabId } from './timer-page';

describe('timer page links', () => {
  it('carry the FAB, so the page opens that FAB’s timer', () => {
    expect(timerPagePath('installer', 5609, 16295)).toBe('/jobs/5609/installer/timer?fab_id=16295');
    expect(timerPagePath('templater', '5609', '16295')).toBe('/jobs/5609/templater/timer?fab_id=16295');
  });

  it('leave out a missing or malformed FAB', () => {
    for (const value of [undefined, null, '', 'undefined', 'NaN', 0, -1]) {
      expect(toFabId(value)).toBeUndefined();
      expect(timerPagePath('installer', 1, value)).toBe('/jobs/1/installer/timer');
    }
    expect(toFabId('16295   ')).toBe(16295); // old bookmarks from the installer dashboard
  });
});

describe('timer errors', () => {
  it('reports only the 404s the API client keeps quiet', () => {
    expect(quietTimerError({ status: 404, data: { detail: { message: 'Not scheduled' } } }, 'Failed')).toBe('Not scheduled');
    expect(quietTimerError({ status: 404 }, 'Failed')).toBe('Failed');
    expect(quietTimerError({ status: 409, data: { detail: 'Already running' } }, 'Failed')).toBeNull();
    expect(quietTimerError(undefined, 'Failed')).toBeNull();
  });
});

describe('timer requests', () => {
  beforeEach(() => { requests.length = 0; });

  it.each([
    ['installer', installerTimerApi, 'InstallerTimer', { job_id: 5609, installer_id: 34, fab_id: 16295 }],
    ['templater', templaterTimerApi, 'TemplaterTimer', { job_id: 5609, templater_id: 34, fab_id: 16295 }],
  ])('send the FAB for every %s action', async (kind, api: any, name, args) => {
    const store = configureStore({
      reducer: { [api.reducerPath]: api.reducer },
      middleware: (defaults) => defaults().concat(api.middleware),
    });
    const endpoints = ['start', 'pause', 'resume', 'stop'].map((action) => `${action}${name}`);
    for (const endpoint of [...endpoints, `get${name}State`, `get${name}History`]) {
      await store.dispatch(api.endpoints[endpoint].initiate(args));
    }
    const base = `/api/v1/job-timers/${kind}/jobs/5609/timer`;
    expect(requests.map((request) => request.url)).toEqual(
      ['/start', '/pause', '/resume', '/stop', '', '/history'].map((path) => base + path),
    );
    for (const request of requests) expect(request.params).toMatchObject({ fab_id: 16295 });
  });
});
