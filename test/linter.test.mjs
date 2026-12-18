import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { validateIsaTag } from '../src/isa51.mjs';
import {
  parseJsonContent,
  parseCsvContent,
  parseSvgContent,
} from '../src/parsers.mjs';
import {
  lintEntries,
  lintFiles,
  formatTextReport,
  formatMarkdownReport,
} from '../src/linter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, '../bin/cli.mjs');

test('validates standard ANSI/ISA-5.1 tags accurately', () => {
  const validTags = [
    'PT-101',
    'PDIT-204A',
    'PSV-301',
    'LSHH-105',
    'PSLL-106',
    'FQIT-110',
    'FIC-102B',
    'ZSO-401',
    'ZSC-401',
    '10-TIC-2001',
    'AIT-501',
    'XV-101',
  ];

  for (const tag of validTags) {
    const res = validateIsaTag(tag);
    assert.equal(res.valid, true, `Expected ${tag} to be valid, got: ${JSON.stringify(res.issues)}`);
  }

  const pdit = validateIsaTag('PDIT-204A');
  assert.equal(pdit.parsed.firstLetter, 'P');
  assert.equal(pdit.parsed.firstModifier.letter, 'D');
  assert.deepEqual(
    pdit.parsed.functions.map((f) => f.letter),
    ['I', 'T']
  );
  assert.equal(pdit.parsed.loopNumber, '204');
  assert.equal(pdit.parsed.suffix, 'A');

  const lshh = validateIsaTag('LSHH-105');
  assert.equal(lshh.parsed.firstLetter, 'L');
  assert.deepEqual(
    lshh.parsed.functions.map((f) => f.letter),
    ['S']
  );
  assert.equal(lshh.parsed.functionModifier.code, 'HH');

  const xv = validateIsaTag('XV-101');
  assert.equal(xv.valid, true);
  assert.ok(xv.issues.some((i) => i.code === 'ISA101' && i.severity === 'info'));
});

test('catches invalid ANSI/ISA-5.1 tags', () => {
  const missingLoop = validateIsaTag('PT');
  assert.equal(missingLoop.valid, false);
  assert.ok(missingLoop.issues.some((i) => i.code === 'ISA002'));

  const singleLetter = validateIsaTag('P-101');
  assert.equal(singleLetter.valid, false);
  assert.ok(singleLetter.issues.some((i) => i.code === 'ISA004'));

  const tooManyLetters = validateIsaTag('PDITXY-101');
  assert.equal(tooManyLetters.valid, false);
  assert.ok(tooManyLetters.issues.some((i) => i.code === 'ISA005'));

  const zeroLoop = validateIsaTag('PT-000');
  assert.equal(zeroLoop.valid, false);
  assert.ok(zeroLoop.issues.some((i) => i.code === 'ISA006'));

  const badFunction = validateIsaTag('PF-101');
  assert.equal(badFunction.valid, false);
  assert.ok(badFunction.issues.some((i) => i.code === 'ISA009'));
});

test('parses JSON, CSV, and SVG P&ID inputs', () => {
  const jsonEntries = parseJsonContent(
    JSON.stringify({
      instruments: [
        { tag: 'PT-101', type: 'transmitter' },
        { isaTag: 'FV-101', type: 'valve' },
      ],
    }),
    'pump.json'
  );
  assert.deepEqual(
    jsonEntries.map((e) => e.tag),
    ['PT-101', 'FV-101']
  );

  const csvEntries = parseCsvContent(
    'isa_tag,service,range\nLIC-201,"Tank Level",0-100%\nLSHH-201,"High-High Trip",95%\n',
    'list.csv'
  );
  assert.deepEqual(
    csvEntries.map((e) => e.tag),
    ['LIC-201', 'LSHH-201']
  );

  const svgEntries = parseSvgContent(
    `<svg>
      <g data-tag="PSV-301"><circle cx="10" cy="10" r="8"/></g>
      <text x="50" y="50"><tspan>PT</tspan><tspan>302</tspan></text>
      <text x="100" y="50">Pump Station Main Header</text>
      <text x="150" y="50">TT-303</text>
    </svg>`,
    'sheet.svg'
  );
  assert.deepEqual(
    svgEntries.map((e) => e.tag),
    ['PSV-301', 'PT-302', 'TT-303']
  );
});

test('detects duplicate tags across formats and mixed hyphenation style', () => {
  const report = lintEntries([
    { tag: 'PT-101', source: 'sheet1.svg', location: 'svg:text#1' },
    { tag: 'PT101', source: 'list.csv', location: 'row:2' },
    { tag: 'FV-102', source: 'list.csv', location: 'row:3' },
  ]);

  assert.equal(report.summary.ok, false);
  assert.equal(report.summary.duplicates, 1);
  assert.equal(report.summary.errors, 1);
  assert.equal(report.summary.warnings, 1);
  assert.ok(report.globalIssues.some((i) => i.code === 'ISA201'));
});

test('formatters include pidstack.com links and readable details', () => {
  const report = lintEntries([
    { tag: 'PT-101', source: 'pump.json', location: 'nodes[0]' },
  ]);
  const text = formatTextReport(report);
  const md = formatMarkdownReport(report);

  assert.match(text, /\[PASS\] PT-101/);
  assert.match(text, /https:\/\/pidstack\.com/);
  assert.match(md, /\| PASS \| `PT-101`/);
  assert.match(md, /https:\/\/pidstack\.com/);
});

test('CLI validates files and enforces exit codes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pidstack-lint-test-'));
  const goodJson = path.join(dir, 'good.json');
  const badCsv = path.join(dir, 'bad.csv');

  fs.writeFileSync(goodJson, JSON.stringify(['PT-101', 'FIC-102', 'PSV-103']), 'utf8');
  fs.writeFileSync(badCsv, 'tag\nPT-101\nPF-202\n', 'utf8');

  try {
    const out = execFileSync(process.execPath, [CLI_PATH, goodJson, '--json'], {
      encoding: 'utf8',
    });
    const parsed = JSON.parse(out);
    assert.equal(parsed.summary.ok, true);
    assert.equal(parsed.summary.valid, 3);

    // Cross-file duplicate + invalid function should exit 1
    let failedCode = 0;
    try {
      execFileSync(process.execPath, [CLI_PATH, goodJson, badCsv], { stdio: 'pipe' });
    } catch (err) {
      failedCode = err.status;
    }
    assert.equal(failedCode, 1);

    // Inline --tag mode
    const inlineOut = execFileSync(
      process.execPath,
      [CLI_PATH, '--tag', 'PDIT-204A', '--tag', 'LSHH-105', '--json'],
      { encoding: 'utf8' }
    );
    const inlineParsed = JSON.parse(inlineOut);
    assert.equal(inlineParsed.summary.ok, true);
    assert.equal(inlineParsed.summary.valid, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('lintFiles throws on missing file', () => {
  assert.throws(() => lintFiles(['/nonexistent-pid-file-99999.json']), /File not found/);
});
