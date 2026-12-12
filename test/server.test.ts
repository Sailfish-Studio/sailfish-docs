import {beforeAll, describe, expect, test} from 'vitest';
import request from 'supertest';
import {build} from '../builder/builder.ts';
import {createApp} from '../builder/server.ts';
import type {Files} from '../builder/types.ts';

let files: Files | null = null;
const app = createApp(() => files);

beforeAll(() => {
  files = build('development');
});

describe('documentation site', () => {
  test('serves the home page', async () => {
    const res = await request(app).get('/').expect(200).expect('Content-Type', /html/);
    expect(res.text).toContain('Sailfish Documentation');
    expect(res.text).toContain('/assets/site.js');
    expect(res.text).toContain('/assets/search.js');
  });

  test('serves a documentation page', async () => {
    const res = await request(app).get('/development/getting-started').expect(200).expect('Content-Type', /html/);
    expect(res.text).toContain('<h1');
  });

  test('serves the search page and index', async () => {
    await request(app).get('/search').expect(200);
    const res = await request(app).get('/search-index.json').expect(200).expect('Content-Type', /json/);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(5);
  });

  test('serves the 404 page for unknown routes', async () => {
    const res = await request(app).get('/does-not-exist').expect(404);
    expect(res.headers['content-type']).toContain('html');
    expect(res.text).toContain('404');
  });

  test('does not leak upstream branding', async () => {
    const res = await request(app).get('/').expect(200);
    const upstreamBrand = ['turbo', 'warp'].join('');
    const upstreamDomain = ['scratch', 'mit', 'edu'].join('.');
    expect(res.text.toLowerCase()).not.toContain(upstreamBrand);
    expect(res.text).not.toContain(upstreamDomain);
  });

  test('sets no-store so development changes show up', async () => {
    const res = await request(app).get('/');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
