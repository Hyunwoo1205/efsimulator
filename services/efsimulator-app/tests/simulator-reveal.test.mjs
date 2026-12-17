import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { drawFromPool } from '../lib/simulator/engine.mjs';
import { createOpeningInput } from '../lib/simulator/opening.mjs';
import { orderSimulatorResults } from '../lib/simulator/result-order.mjs';

const players = [
  { id: '9007199254740992', name: 'A', playerType: 5, overallRating: 99 },
  { id: '9007199254740993', name: 'B', playerType: 7, overallRating: 84 },
];

test('an all-Standard ten and a mixed ten reveal the first 2D result without a second draw', () => {
  for (const allStandard of [true, false]) {
    let rolls = 0;
    const pool = { remainingSpecialIds: players.map(p => p.id), remainingStandardCount: 10 };
    const draw = drawFromPool(pool, 10, { randomInt: size => {
      rolls++;
      return allStandard || rolls <= 8 ? size - 1 : 0;
    } });
    const batch = { count: 10, results: draw.results };
    const before = structuredClone(batch);
    const grid = orderSimulatorResults(batch.results, players);
    assert.deepEqual(grid.map(row => row.acquisitionIndex),
      allStandard ? [0,1,2,3,4,5,6,7,8,9] : [9,8,0,1,2,3,4,5,6,7]);
    for (const saved of [batch, structuredClone(batch)]) {
      const input = createOpeningInput(saved, players);
      assert.equal(input.leaderId, grid[0].player?.id ?? null);
      assert.equal(grid[0].result.kind, allStandard ? 'standard' : 'special');
      assert.deepEqual(orderSimulatorResults(input.results, players), grid);
      assert.deepEqual(saved, before);
    }
    assert.equal(rolls, 10);
  }
});

test('the scene and the results grid share the app’s original Standard artwork', () => {
  const component = name => readFileSync(new URL('../app/components/' + name + '.tsx', import.meta.url), 'utf8');
  const dialog = component('simulator-results');
  assert.match(dialog, /const leader = orderedResults\[0\]/);
  assert.match(dialog, /sim-scene-card[^]*?resultArtwork\(leader\)/);
  assert.match(dialog, /batch\.count === 10 && leader\?\.result\.kind === "standard"[^]*?sim-standard-reveal">\{resultArtwork\(leader\)\}/);
  assert.match(dialog, /sim-results-grid[^]*?resultArtwork\(row\)/);
  assert.match(dialog, /result\.kind === "standard" \? <StandardCard \/>/);
  assert.ok(component('standard-card').includes('src="/images/simulator/standard-card-170588-cdf8117dae82.png"'));
});

test('Trend clues use the catalogue coordinates within a single Standard face until results', () => {
  const read = path => readFileSync(new URL('../app/' + path, import.meta.url), 'utf8');
  const dialog = read('components/simulator-results.tsx');
  const catalog = read('components/catalog-ui.tsx');
  const trend = dialog.split('function TrendCard(')[1].split('export function SimulatorResults')[0];
  assert.ok(dialog.includes('leader?.player?.playerType === 3'));
  assert.ok(dialog.includes('trend ? <TrendCard player={trend} />'));
  assert.ok(trend.includes('<StandardCard />'));
  assert.ok(trend.includes('viewBox="0 0 240 340"'));
  for (const [label, y, field] of [['overall',50,'overallRating'],['position',76,'position']]) {
    const tag = '<text className="card-' + label + '" x="43" y="' + y + '" textAnchor="middle">';
    assert.ok(catalog.includes(tag) && trend.includes(tag + '{player.' + field + '}'));
  }
  assert.ok(trend.includes('<canvas data-trend-crest='));
  assert.doesNotMatch(trend, /player\.name|Portrait|resultArtwork/);
  const css = read('globals.css');
  assert.match(css, /\[data-trend-crest\]\{[^}]*left:25px;top:87px;width:36px;height:36px/);
  for (const clue of ['rating','position','team']) assert.ok(css.includes('var(--trend-' + clue + ',0)'));
});

test('only the opening takes over the viewport and results keep their own header', () => {
  const dialog = readFileSync(new URL('../app/components/simulator-results.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
  const [beforeResults, results] = dialog.split('</div> : <>');
  assert.match(beforeResults, /data-phase=\{phase\}/);
  assert.doesNotMatch(beforeResults, /className="sim-result-header"|coinCost\.toLocaleString/);
  assert.match(beforeResults, /"sim-preparing" : "visually-hidden"/);
  assert.match(beforeResults, /onClick=\{reveal\}>건너뛰기/);
  assert.match(results, /className="sim-result-header"[^]*획득한 선수[^]*coinCost\.toLocaleString/);
  const opening = css.match(/\.sim-result-dialog\[data-phase="opening"\]\s*\{([^}]+)\}/)?.[1] ?? '';
  for (const rule of ['inset:0', 'height:100dvh', 'max-width:none', 'max-height:none', 'border:0', 'padding:0', 'margin:0']) {
    assert.ok(opening.includes(rule), rule);
  }
  assert.match(css, /\.sim-scene\{[^}]*inset:0/);
  assert.match(css, /html:has\(\.sim-result-dialog\[open\]\[data-phase="opening"\]\)\s*\{[^}]*overflow:hidden/);
  assert.doesNotMatch(css, /\.sim-scene\{[^}]*aspect-ratio:/);
});
