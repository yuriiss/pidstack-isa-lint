import fs from 'node:fs';
import path from 'node:path';

/**
 * Extract instrument tag entries ({ tag, source, location }) from JSON, CSV, SVG, or TXT files.
 */

export function parseJsonContent(text, sourceLabel = 'input.json') {
  const data = JSON.parse(text);
  const entries = [];

  function pushIfTag(val, loc) {
    if (typeof val === 'string' && val.trim()) {
      entries.push({ tag: val.trim(), source: sourceLabel, location: loc });
    }
  }

  function inspectNode(item, loc) {
    if (typeof item === 'string') {
      pushIfTag(item, loc);
      return;
    }
    if (!item || typeof item !== 'object') return;

    const tagValue =
      item.isaTag ?? item.isa_tag ?? item.tag ?? item.instrumentTag ?? item.label;
    if (typeof tagValue === 'string' && tagValue.trim()) {
      pushIfTag(tagValue, loc);
    }
  }

  if (Array.isArray(data)) {
    data.forEach((item, idx) => inspectNode(item, `[${idx}]`));
  } else if (data && typeof data === 'object') {
    const arrayKeys = ['tags', 'instruments', 'nodes', 'components', 'symbols', 'items'];
    let foundArray = false;
    for (const key of arrayKeys) {
      if (Array.isArray(data[key])) {
        foundArray = true;
        data[key].forEach((item, idx) => inspectNode(item, `${key}[${idx}]`));
      }
    }
    if (!foundArray) {
      inspectNode(data, 'root');
    }
  }

  return entries;
}

/**
 * Minimal RFC-4180-compatible CSV row splitter (handles quoted fields).
 */
function splitCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parseCsvContent(text, sourceLabel = 'input.csv') {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const headerCols = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const preferredHeaders = ['tag', 'isa_tag', 'isatag', 'instrument_tag', 'instrument', 'id'];
  let tagColIdx = -1;
  let startRow = 0;

  for (const name of preferredHeaders) {
    const idx = headerCols.indexOf(name);
    if (idx !== -1) {
      tagColIdx = idx;
      startRow = 1;
      break;
    }
  }

  if (tagColIdx === -1) {
    tagColIdx = 0;
    // If first row looks like a non-tag header (e.g. "name,description"), skip it
    if (/^[a-z_\s]+$/i.test(headerCols[0]) && !/^[A-Z]{2,5}-?\d+$/i.test(headerCols[0])) {
      startRow = 1;
    }
  }

  const entries = [];
  for (let r = startRow; r < lines.length; r++) {
    const cols = splitCsvLine(lines[r]);
    const val = cols[tagColIdx];
    if (val) {
      entries.push({ tag: val, source: sourceLabel, location: `row:${r + 1}` });
    }
  }
  return entries;
}

// Heuristic for candidate instrument tags inside SVG <text> nodes
const SVG_TAG_CANDIDATE = /^(?:[A-Z0-9]{1,4}-)?[A-Z]{1,7}-?\d{1,6}[A-Z]{0,2}(?:-\d{1,2})?$/;

export function parseSvgContent(text, sourceLabel = 'input.svg') {
  const entries = [];
  const seenLocations = new Set();

  // 1. Explicit data-tag="..." or data-isa-tag="..." attributes
  const attrRegex = /data-(?:isa-)?tag\s*=\s*["']([^"']+)["']/gi;
  let m;
  let attrIdx = 0;
  while ((m = attrRegex.exec(text)) !== null) {
    attrIdx++;
    const tag = m[1].trim();
    if (tag) {
      entries.push({ tag, source: sourceLabel, location: `data-tag#${attrIdx}` });
      seenLocations.add(tag.toUpperCase());
    }
  }

  // 2. <text ...>...</text> nodes (joining inner <tspan> fragments)
  const textNodeRegex = /<text\b[^>]*>([\s\S]*?)<\/text>/gi;
  let textIdx = 0;
  while ((m = textNodeRegex.exec(text)) !== null) {
    textIdx++;
    const inner = m[1];
    // Handle multi-line P&ID bubbles like <tspan>PT</tspan><tspan>101</tspan>
    const tspans = [...inner.matchAll(/<tspan\b[^>]*>([\s\S]*?)<\/tspan>/gi)]
      .map((t) => t[1].replace(/<[^>]+>/g, '').trim())
      .filter(Boolean);

    let candidate = '';
    if (tspans.length === 2 && /^[A-Z]{1,7}$/i.test(tspans[0]) && /^\d{1,6}[A-Z]{0,2}$/i.test(tspans[1])) {
      candidate = `${tspans[0]}-${tspans[1]}`;
    } else {
      candidate = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }

    const upper = candidate.toUpperCase();
    if (SVG_TAG_CANDIDATE.test(upper)) {
      entries.push({ tag: candidate, source: sourceLabel, location: `svg:text#${textIdx}` });
    }
  }

  return entries;
}

export function parseTextContent(text, sourceLabel = 'input.txt') {
  const entries = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, idx) => {
    const clean = line.replace(/#.*$/, '').trim();
    if (clean) {
      entries.push({ tag: clean, source: sourceLabel, location: `line:${idx + 1}` });
    }
  });
  return entries;
}

export function extractTagsFromFile(filePath) {
  const abs = path.resolve(filePath);
  if (!fs.existsSync(abs)) {
    throw new Error(`File not found: ${abs}`);
  }
  const ext = path.extname(abs).toLowerCase();
  const content = fs.readFileSync(abs, 'utf8');
  const label = path.basename(abs);

  if (ext === '.json') return parseJsonContent(content, label);
  if (ext === '.csv') return parseCsvContent(content, label);
  if (ext === '.svg') return parseSvgContent(content, label);
  return parseTextContent(content, label);
}
