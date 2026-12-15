import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const report = JSON.parse(read('data/research/opening-reference-T059.json'));
const plan = read('docs/OPENING_3D.md');
const sources = new Map(report.sources.map(item => [item.id, item]));

test('T059 observations have distinct, linked public sources and ordered player times', () => {
  assert.equal(report.taskId, 'T059');
  assert.equal(sources.size, report.sources.length);
  assert.equal(new Set(report.sources.map(item => item.videoId)).size, sources.size);
  assert.ok(sources.size >= 4);
  for (const s of sources.values()) {
    assert.match(s.videoId, /^[a-zA-Z0-9_-]{11}$/);
    assert.equal(s.url, 'https://www.youtube.com/watch?v=' + s.videoId);
    assert.ok(plan.includes(s.url), s.id);
    assert.ok(!report.excluded.some(item => item.videoId === s.videoId));
    assert.ok(s.scope.trim() && s.samples.length && Number.isSafeInteger(s.durationMs));
    let last = -1;
    for (const sample of s.samples) {
      assert.ok(Number.isSafeInteger(sample.ms) && sample.ms > last && sample.ms < s.durationMs, s.id);
      assert.ok(sample.note.trim() && sample.subject.trim());
      assert.deepEqual(Object.keys(sample).sort(), ['ms', 'note', 'subject']);
      last = sample.ms;
    }
  }
  const total = report.sources.reduce((sum, s) => sum + s.samples.length, 0);
  assert.ok(plan.includes('영상 관측 ' + total + '개'));
});

test('T059 transition markers refer to observed samples of one video in time order', () => {
  assert.deepEqual(new Set(report.transitions.map(t => t.source)), new Set(sources.keys()));
  for (const { source, positionsMs } of report.transitions) {
    assert.ok(positionsMs.length >= 2);
    const seen = new Set(sources.get(source).samples.map(s => s.ms));
    positionsMs.forEach((at, i) => {
      assert.ok(seen.has(at) && (!i || positionsMs[i - 1] < at), source + ' @ ' + at);
    });
  }
});
