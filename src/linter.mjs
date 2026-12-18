import { validateIsaTag } from './isa51.mjs';
import { extractTagsFromFile } from './parsers.mjs';

/**
 * Lint a list of extracted tag entries for ANSI/ISA-5.1 compliance, duplicates, and style consistency.
 */
export function lintEntries(entries) {
  const results = [];
  const seenNormalized = new Map();
  const separatorStyles = new Set();

  for (const entry of entries) {
    const validation = validateIsaTag(entry.tag);
    const issues = [...validation.issues];

    if (validation.parsed) {
      separatorStyles.add(validation.separator === '-' ? 'hyphenated' : 'compact');
    }

    if (validation.normalized) {
      const prev = seenNormalized.get(validation.normalized);
      if (prev) {
        issues.push({
          code: 'ISA010',
          severity: 'error',
          message: `Duplicate instrument tag "${validation.normalized}" (first seen at ${prev.source}:${prev.location}).`,
        });
      } else {
        seenNormalized.set(validation.normalized, {
          source: entry.source,
          location: entry.location,
        });
      }
    }

    const hasErrors = issues.some((i) => i.severity === 'error');
    const hasWarnings = issues.some((i) => i.severity === 'warning');

    results.push({
      tag: entry.tag,
      normalized: validation.normalized,
      source: entry.source,
      location: entry.location,
      valid: !hasErrors,
      hasWarnings,
      parsed: validation.parsed,
      issues,
    });
  }

  const globalIssues = [];
  if (separatorStyles.size > 1) {
    globalIssues.push({
      code: 'ISA201',
      severity: 'warning',
      message:
        'Mixed tag separator styles detected (both hyphenated e.g. "PT-101" and compact e.g. "PT101"). Standardize on hyphenated tags across the drawing.',
    });
  }

  const total = results.length;
  const validCount = results.filter((r) => r.valid).length;
  const errorCount = results.reduce(
    (acc, r) => acc + r.issues.filter((i) => i.severity === 'error').length,
    0
  );
  const warningCount =
    results.reduce(
      (acc, r) => acc + r.issues.filter((i) => i.severity === 'warning').length,
      0
    ) + globalIssues.filter((i) => i.severity === 'warning').length;
  const duplicateCount = results.reduce(
    (acc, r) => acc + r.issues.filter((i) => i.code === 'ISA010').length,
    0
  );

  return {
    tool: 'pidstack-isa-lint',
    version: '1.0.0',
    standard: 'ANSI/ISA-5.1',
    summary: {
      total,
      valid: validCount,
      invalid: total - validCount,
      errors: errorCount,
      warnings: warningCount,
      duplicates: duplicateCount,
      ok: errorCount === 0,
    },
    globalIssues,
    results,
    resources: {
      studio: 'https://pidstack.com',
      simulator: 'https://pidstack.com/simulator',
      mcpEndpoint: 'https://pidstack.com/mcp',
    },
  };
}

/**
 * Lint one or more files (JSON, CSV, SVG, TXT).
 */
export function lintFiles(filePaths) {
  const allEntries = [];
  for (const fp of filePaths) {
    allEntries.push(...extractTagsFromFile(fp));
  }
  return lintEntries(allEntries);
}

/**
 * Format report for terminal output.
 */
export function formatTextReport(report) {
  const lines = [];
  lines.push(`pidstack-isa-lint v${report.version} (${report.standard})`);
  lines.push(
    `Tags checked: ${report.summary.total} | Valid: ${report.summary.valid} | Invalid: ${report.summary.invalid} | Errors: ${report.summary.errors} | Warnings: ${report.summary.warnings} | Duplicates: ${report.summary.duplicates}`
  );
  lines.push('');

  for (const r of report.results) {
    const status = r.valid ? '[PASS]' : '[FAIL]';
    const desc = r.parsed
      ? `${r.parsed.firstLetterMeaning}${r.parsed.firstModifier ? ` (${r.parsed.firstModifier.meaning})` : ''} — ${r.parsed.functions.map((f) => f.meaning).join(' + ')}${r.parsed.functionModifier ? ` [${r.parsed.functionModifier.meaning}]` : ''} (Loop ${r.parsed.loopNumber}${r.parsed.suffix || ''})`
      : 'Unparseable tag';
    lines.push(`${status} ${r.tag.padEnd(14)} ${r.source}:${r.location} — ${desc}`);
    for (const issue of r.issues) {
      lines.push(`       [${issue.severity.toUpperCase()} ${issue.code}] ${issue.message}`);
    }
  }

  if (report.globalIssues.length > 0) {
    lines.push('');
    for (const gi of report.globalIssues) {
      lines.push(`[${gi.severity.toUpperCase()} ${gi.code}] ${gi.message}`);
    }
  }

  lines.push('');
  lines.push(
    `Interactive P&ID diagrams, ANSI/ISA-5.1 symbol packs, and circuit simulation: ${report.resources.studio}`
  );
  return lines.join('\n');
}

/**
 * Format report as Markdown.
 */
export function formatMarkdownReport(report) {
  const lines = [];
  lines.push(`# ANSI/ISA-5.1 P&ID Tag Lint Report`);
  lines.push('');
  lines.push(
    `**Checked:** ${report.summary.total} | **Valid:** ${report.summary.valid} | **Errors:** ${report.summary.errors} | **Warnings:** ${report.summary.warnings} | **Duplicates:** ${report.summary.duplicates}`
  );
  lines.push('');
  lines.push('| Status | Tag | Location | Details |');
  lines.push('|---|---|---|---|');

  for (const r of report.results) {
    const status = r.valid ? 'PASS' : 'FAIL';
    const detail =
      r.issues.length > 0
        ? r.issues.map((i) => `**${i.code}** (${i.severity}): ${i.message}`).join('; ')
        : `${r.parsed.firstLetterMeaning} — ${r.parsed.functions.map((f) => f.meaning).join(' + ')}`;
    lines.push(`| ${status} | \`${r.tag}\` | \`${r.source}:${r.location}\` | ${detail} |`);
  }

  if (report.globalIssues.length > 0) {
    lines.push('');
    for (const gi of report.globalIssues) {
      lines.push(`- **${gi.code}** (${gi.severity}): ${gi.message}`);
    }
  }

  lines.push('');
  lines.push(
    `> Build interactive P&ID schematics and verify loops visually in [Pidstack](${report.resources.studio}).`
  );
  return lines.join('\n');
}
