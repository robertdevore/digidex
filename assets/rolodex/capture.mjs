import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const output = new URL('./plates/', import.meta.url);
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'digidex-rolodex-'));
const requestFile = path.join(profile, 'request.json');
const cli = process.env.DIGIDEX_CLI || 'digidex';
const appUrl = process.env.DIGIDEX_CAPTURE_URL || 'http://127.0.0.1:1431';

function command(request) {
  fs.writeFileSync(requestFile, JSON.stringify(request));
  const result = JSON.parse(execFileSync(cli, ['--profile', profile, 'command', '--input', requestFile], { encoding: 'utf8' }));
  if (result.error) throw new Error(JSON.stringify(result.error));
  return result.data;
}

function add(kind, name, notes, fields = {}) {
  return command({ action: 'mutate', args: { record: { kind, name, notes, fields, classification: 'reported_claim', confidence: 90 } } });
}

let browser;
try {
  const studio = add('organization', 'Alder Studio', 'Design and fabrication studio.');
  const collective = add('organization', 'Harbor Workshop', 'Community woodshop and repair events.');
  const kit = add('product', 'Field Kit', 'Sample kit for the spring workshop.');
  const mara = add('person', 'Mara Chen', 'Design lead at Alder Studio. Coordinate the spring workshop and sample kit.', {
    role: 'Design lead',
    contact_status: 'communicated',
    next_action: 'Send updated sample kit',
    follow_up: '2027-01-12',
    contact_channels: [{ kind: 'email', label: 'Work', value: 'mara@alder.example' }],
    interactions: [
      { date: '2026-12-18', channel: 'Email', direction: 'outbound', subject: 'Workshop outline', summary: 'Shared the outline and the first sample list.' },
      { date: '2026-12-23', channel: 'Video call', direction: 'two_way', subject: 'Spring workshop', summary: 'Agreed to send the updated sample kit before the next call.' },
    ],
  });
  const noah = add('person', 'Noah Bell', 'Works with Harbor Workshop. Introduced Mara.');
  const lina = add('person', 'Lina Reyes', 'Coordinates workshop dates.');
  add('person', 'Eli Park', 'Runs the neighborhood repair group.');
  add('person', 'Inez Cole', 'Production coordinator.');
  add('person', 'Sam Ortiz', 'Volunteer coordinator.');
  const edges = [[mara, studio, 'works_for'], [noah, mara, 'introduced'], [noah, collective, 'works_with'], [lina, collective, 'coordinates'], [mara, kit, 'designs'], [mara, lina, 'works_with']];
  for (const [source, target, relationship] of edges) {
    command({ action: 'mutate', args: { edge: { source: source.id, target: target.id, relationship, confidence: 90, status: 'active' } } });
  }

  fs.mkdirSync(output, { recursive: true });
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1420, height: 880 }, deviceScaleFactor: 2, colorScheme: 'dark' });
  page.on('pageerror', error => console.error(error.message));
  await page.exposeFunction('digidexCaptureRequest', request => {
    switch (request.action) {
      case 'frontend_ready': return {};
      case 'runtime_status': return { warnings: [] };
      case 'graph_benchmark': return { enabled: false };
      default: return command(request);
    }
  });
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'dark');
    window.__TAURI_INTERNALS__ = { invoke: (_command, { request }) => window.digidexCaptureRequest(request) };
  });
  await page.goto(appUrl);
  await page.addStyleTag({ content: 'html { filter: grayscale(1); }' });
  const button = label => page.getByRole('button', { name: label, exact: true }).first();
  const capture = async (name, locator) => {
    if (locator) await locator.waitFor({ state: 'visible' });
    await page.waitForTimeout(420);
    await page.screenshot({ path: new URL(name + '.png', output).pathname });
  };
  await page.locator('nav button').filter({ hasText: 'People' }).click();
  const search = page.getByPlaceholder('Search names and notes…');
  await capture('people', search);
  await search.fill('Mara');
  const entry = page.locator('.entity-list button').filter({ hasText: 'Mara Chen' }).first();
  await capture('search', entry);
  await entry.click();
  await capture('dossier', button('Explore network'));
  await page.setViewportSize({ width: 1420, height: 1110 });
  await button('Communication history').scrollIntoViewIfNeeded();
  const history = page.getByText('Spring workshop', { exact: true }).first();
  if (!(await history.isVisible())) await button('Communication history').click();
  await history.scrollIntoViewIfNeeded();
  await capture('history', history);
  await page.setViewportSize({ width: 1420, height: 880 });
  await button('Explore network').click();
  const graph = page.locator('.react-flow__node').filter({ hasText: 'Alder Studio' }).first();
  await capture('network', graph);
  const route = await page.locator('.react-flow__edge-path').evaluateAll(paths => paths.map(edge => ({
    label: edge.closest('.react-flow__edge').getAttribute('aria-label'),
    points: Array.from({ length: 26 }, (_, index) => {
      const point = edge.getPointAtLength(edge.getTotalLength() * index / 25).matrixTransform(edge.getScreenCTM());
      return [point.x, point.y];
    }),
  })));
  fs.writeFileSync(new URL('edges.json', output), JSON.stringify(route, null, 2) + '\n');
  console.log('Captured five views from the isolated Digidex profile.');
} finally {
  if (browser) await browser.close();
  fs.rmSync(profile, { recursive: true });
}
