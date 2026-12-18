#!/usr/bin/env node

import {
  lintEntries,
  lintFiles,
  formatTextReport,
  formatMarkdownReport,
} from '../src/linter.mjs';

const HELP = `pidstack-isa-lint — Validate P&ID instrument tags against ANSI/ISA-5.1 (JSON, CSV, SVG, TXT).

Usage:
  pidstack-isa-lint <file1> [file2 ...] [options]
  pidstack-isa-lint --tag <TAG> [--tag <TAG2> ...] [options]

Options:
  --tag <TAG>               Validate one or more inline instrument tags
  --format <text|md|json>   Output format (default: text)
  --json                    Shorthand for --format json
  --strict                  Also fail (exit 1) on warnings (e.g. mixed hyphenation)
  -h, --help                Show this help message
  -v, --version             Show version

Examples:
  pidstack-isa-lint ./pump-station.json
  pidstack-isa-lint ./instrument-list.csv ./flowsheet.svg --format md
  pidstack-isa-lint --tag PT-101 --tag PDIT-204A --tag LSHH-105 --json

Interactive P&ID symbols & studio: https://pidstack.com`;

function parseArgs(argv) {
  const opts = {
    files: [],
    tags: [],
    format: 'text',
    strict: false,
    help: false,
    version: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      opts.help = true;
    } else if (arg === '-v' || arg === '--version') {
      opts.version = true;
    } else if (arg === '--json') {
      opts.format = 'json';
    } else if (arg === '--strict') {
      opts.strict = true;
    } else if (arg === '--format') {
      const val = argv[++i];
      if (!val || !['text', 'md', 'json'].includes(val)) {
        throw new Error(`Invalid --format value: ${val || '(missing)'}. Use text, md, or json.`);
      }
      opts.format = val;
    } else if (arg === '--tag') {
      const val = argv[++i];
      if (!val) throw new Error('Missing value for --tag');
      opts.tags.push(val);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      opts.files.push(arg);
    }
  }

  return opts;
}

function main() {
  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      console.log(HELP);
      process.exit(0);
    }
    if (opts.version) {
      console.log('1.0.0');
      process.exit(0);
    }

    if (opts.files.length === 0 && opts.tags.length === 0) {
      console.error('Error: Provide at least one input file or --tag value. Run with --help for usage.');
      process.exit(2);
    }

    let report;
    if (opts.files.length > 0 && opts.tags.length === 0) {
      report = lintFiles(opts.files);
    } else if (opts.tags.length > 0 && opts.files.length === 0) {
      const entries = opts.tags.map((tag, idx) => ({
        tag,
        source: 'cli',
        location: `arg#${idx + 1}`,
      }));
      report = lintEntries(entries);
    } else {
      const fileReport = lintFiles(opts.files);
      const inlineEntries = opts.tags.map((tag, idx) => ({
        tag,
        source: 'cli',
        location: `arg#${idx + 1}`,
      }));
      const mergedEntries = [
        ...fileReport.results.map((r) => ({
          tag: r.tag,
          source: r.source,
          location: r.location,
        })),
        ...inlineEntries,
      ];
      report = lintEntries(mergedEntries);
    }

    if (opts.format === 'json') {
      console.log(JSON.stringify(report, null, 2));
    } else if (opts.format === 'md') {
      console.log(formatMarkdownReport(report));
    } else {
      console.log(formatTextReport(report));
    }

    const failed =
      report.summary.errors > 0 || (opts.strict && report.summary.warnings > 0);
    process.exit(failed ? 1 : 0);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(2);
  }
}

main();
