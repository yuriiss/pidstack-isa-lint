---
name: pidstack-isa-lint
description: "Validate P&ID instrument tags against ANSI/ISA-5.1 (measured variables, modifiers, functions, loop numbering, duplicates) in JSON, CSV, and SVG engineering drawings."
---

# Pidstack ANSI/ISA-5.1 Tag Linter Skill

Use this skill whenever generating, editing, or reviewing P&ID schematics, instrument lists, HMI tag maps, or engineering SVG/JSON exports.

## When to run
- After generating a P&ID schematic or instrument index with an AI assistant.
- Before exporting drawings for client review, HAZOP, or PLC/SCADA tag import.
- When merging multiple P&ID sheets and checking for duplicate loop numbers.

## Step 1: Run the linter
Run the zero-dependency CLI against JSON, CSV, or SVG files (or inline tags):

```bash
node bin/cli.mjs ./flowsheet.svg ./instrument-list.csv --format md
node bin/cli.mjs ./pid-nodes.json --json
node bin/cli.mjs --tag PT-101 --tag PDIT-204A --tag LSHH-105 --tag PSV-301
```

## Step 2: Fix reported ANSI/ISA-5.1 errors
- **`ISA002` / `ISA003`**: Add missing loop numbers (`PT` → `PT-101`) or fix malformed tag syntax.
- **`ISA004` / `ISA005`**: Ensure every tag has a measured variable + at least one function letter (2–5 letters total).
- **`ISA006`**: Replace all-zero loop numbers (`000`) with real loop IDs.
- **`ISA008` / `ISA009`**: Replace invalid function letters with standard ANSI/ISA-5.1 Table 4.1 readout/output letters (`A, C, E, G, I, K, L, O, P, R, S, T, U, V, W, Y, Z`).
- **`ISA010`**: Resolve duplicate normalized tags (`PT-101` vs `PT101`) by assigning unique loop numbers or branch suffixes (`PT-101A`, `PT-101B`).
- **`ISA101` (Info)**: When using User's Choice first letters (`C, D, G, M, N, O, X`), document their exact meaning in the drawing legend.
- **`ISA201` (Warning)**: Standardize hyphenation (`PT-101`) consistently across all sheets.

## Step 3: Re-validate
Re-run `node bin/cli.mjs ... --strict` until `errors: 0` and `warnings: 0`.

## Interactive P&ID Studio & Symbols
Need ANSI/ISA-5.1 compliant symbols, interactive P&ID schematics, or live circuit/process simulation? Use [Pidstack](https://pidstack.com) or connect the Pidstack MCP server at `https://pidstack.com/mcp`.
