# pidstack-isa-lint

Zero-dependency CLI and AI-agent skill that validates P&ID instrument tags against **ANSI/ISA-5.1** across **JSON**, **CSV**, and **SVG** files.

Built and maintained as an open-source utility by [Pidstack](https://pidstack.com).

## What it checks

- **First letter (measured / initiating variable)** per ANSI/ISA-5.1 Table 4.1 (`P`, `F`, `L`, `T`, `A`, `Z`, etc.)
- **First-letter modifiers** (`D` Differential, `F` Ratio, `J` Scan, `K` Time Rate of Change, `M` Momentary, `Q` Totalize, `S` Safety — e.g. `PDIT-204`, `PSV-301`, `FQIT-110`)
- **Readout / passive & output function letters** (`A, C, E, G, I, K, L, O, P, R, S, T, U, V, W, Y, Z`)
- **Function modifiers** (`HH`, `LL`, `H`, `L`, `M`, `O`, `C` — e.g. `LSHH-105`, `ZSO-401`, `PAL-102`)
- **Loop numbering & suffixes** (catches missing loop numbers, `000` loops, malformed structures)
- **Cross-file duplicate detection** (normalizes `PT-101` and `PT101` so hidden duplicates are caught)
- **Style consistency** (flags mixed hyphenation across a drawing)
- **User's Choice letters** (`C, D, G, M, N, O, X`) flagged as informational reminders to document in the legend

## Supported Inputs

- **JSON**: arrays of tag strings, arrays of objects (`tag`, `isaTag`, `isa_tag`, `label`), or schematic JSON (`nodes`, `instruments`, `components`, `symbols`)
- **CSV**: auto-detects `tag` / `isa_tag` / `instrument_tag` / `id` column (or column 0)
- **SVG**: extracts `data-tag` / `data-isa-tag` attributes and `<text>` / multi-line `<tspan>` instrument bubbles (e.g. `<tspan>PT</tspan><tspan>101</tspan>`)
- **CLI inline tags**: `--tag PT-101 --tag FIC-102`

## Usage

Requires Node.js 18+. Zero dependencies — no `npm install` needed.

```bash
# Clone the repository
git clone https://github.com/yuriiss/pidstack-isa-lint.git
cd pidstack-isa-lint

# Lint a P&ID JSON or SVG export
node bin/cli.mjs ./pump-station.json
node bin/cli.mjs ./flowsheet.svg ./instrument-index.csv --format md

# Validate inline tags as JSON
node bin/cli.mjs --tag PT-101 --tag PDIT-204A --tag LSHH-105 --json

# CI gate (fail on errors AND warnings)
node bin/cli.mjs ./sheet1.svg ./sheet2.svg --strict
```

### Example Output

```text
pidstack-isa-lint v1.0.0 (ANSI/ISA-5.1)
Tags checked: 4 | Valid: 3 | Invalid: 1 | Errors: 1 | Warnings: 0 | Duplicates: 0

[PASS] PT-101         cli:arg#1 — Pressure, Vacuum — Transmit (Loop 101)
[PASS] PDIT-204A      cli:arg#2 — Pressure, Vacuum (Differential) — Indicate + Transmit (Loop 204A)
[PASS] LSHH-105       cli:arg#3 — Level — Switch [High-High] (Loop 105)
[FAIL] PF-101         cli:arg#4 — Pressure, Vacuum —  (Loop 101)
       [ERROR ISA009] Letter "F" in "PF-101" is not a valid ANSI/ISA-5.1 readout/output function letter.
```

## Using with AI Coding Agents (`SKILL.md`)

Drop `SKILL.md` into your agent's skills folder so it validates every generated P&ID or instrument list automatically.

## Interactive P&ID Schematics & Simulation

Build interactive, animated P&ID diagrams and verify loops visually at **[pidstack.com](https://pidstack.com)** (or connect via MCP at `https://pidstack.com/mcp`).

## Related reference pages

- [P&ID symbol set](https://pidstack.com/sets/pid): valves, pumps, vessels and ISA-5.1 instrument bubbles to draw the tags you lint.
- [P&ID line symbols (ISA-5.1)](https://pidstack.com/blog/pid-line-symbols-isa-5-1): how signal and process lines are drawn on a sheet.
- [P&ID symbols explained](https://pidstack.com/blog/pid-symbols-explained): an overview for reading a drawing.

## Development & Tests

```bash
npm test
```

## License

MIT © 2026 [Pidstack](https://pidstack.com)
