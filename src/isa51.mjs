/**
 * ANSI/ISA-5.1 Instrument Tag Identification Tables & Validator.
 * Reference standard: ANSI/ISA-5.1-2009 (R2022) Instrumentation Symbols and Identification.
 * Interactive P&ID studio & symbol library: https://pidstack.com
 */

export const FIRST_LETTERS = {
  A: { meaning: 'Analysis', userChoice: false },
  B: { meaning: 'Burner, Combustion', userChoice: false },
  C: { meaning: "User's Choice (commonly Conductivity)", userChoice: true },
  D: { meaning: "User's Choice (commonly Density)", userChoice: true },
  E: { meaning: 'Voltage', userChoice: false },
  F: { meaning: 'Flow Rate', userChoice: false },
  G: { meaning: "User's Choice (commonly Gauging/Position)", userChoice: true },
  H: { meaning: 'Hand (Manual)', userChoice: false },
  I: { meaning: 'Current (Electrical)', userChoice: false },
  J: { meaning: 'Power', userChoice: false },
  K: { meaning: 'Time, Time Schedule', userChoice: false },
  L: { meaning: 'Level', userChoice: false },
  M: { meaning: "User's Choice (commonly Moisture/Humidity)", userChoice: true },
  N: { meaning: "User's Choice", userChoice: true },
  O: { meaning: "User's Choice", userChoice: true },
  P: { meaning: 'Pressure, Vacuum', userChoice: false },
  Q: { meaning: 'Quantity', userChoice: false },
  R: { meaning: 'Radiation', userChoice: false },
  S: { meaning: 'Speed, Frequency', userChoice: false },
  T: { meaning: 'Temperature', userChoice: false },
  U: { meaning: 'Multivariable', userChoice: false },
  V: { meaning: 'Vibration, Mechanical Analysis', userChoice: false },
  W: { meaning: 'Weight, Force', userChoice: false },
  X: { meaning: 'Unclassified (commonly On/Off Valve XV)', userChoice: true },
  Y: { meaning: 'Event, State, or Presence', userChoice: false },
  Z: { meaning: 'Position, Dimension', userChoice: false },
};

export const FIRST_LETTER_MODIFIERS = {
  D: 'Differential',
  F: 'Ratio (Fraction)',
  J: 'Scan',
  K: 'Time Rate of Change',
  M: 'Momentary',
  Q: 'Integrate, Totalize',
  S: 'Safety',
};

export const FUNCTION_LETTERS = {
  A: 'Alarm',
  B: "User's Choice",
  C: 'Control',
  E: 'Sensor (Primary Element)',
  G: 'Glass, Gauge, Viewing Device',
  I: 'Indicate',
  K: 'Control Station',
  L: 'Light (Pilot)',
  N: "User's Choice",
  O: 'Orifice, Restriction',
  P: 'Point (Test Connection)',
  R: 'Record',
  S: 'Switch',
  T: 'Transmit',
  U: 'Multifunction',
  V: 'Valve, Damper, Louver',
  W: 'Well, Probe',
  X: 'Unclassified',
  Y: 'Relay, Compute, Convert',
  Z: 'Driver, Actuator, Unclassified Final Control Element',
};

export const FUNCTION_MODIFIERS = {
  HH: 'High-High',
  LL: 'Low-Low',
  H: 'High',
  L: 'Low',
  M: 'Middle / Intermediate',
  O: 'Open',
  C: 'Close',
  S: 'Safety',
};

// Optional area/unit prefix like "10-PT-101" or standard "PT-101A" / "PT101"
const TAG_REGEX =
  /^(?:([A-Z0-9]{1,4})-)?([A-Z]{1,7})(-?)(\d{1,6})([A-Z]{0,2}(?:-\d{1,2})?)?$/;

/**
 * Parse and validate a single ANSI/ISA-5.1 instrument tag.
 */
export function validateIsaTag(rawTag) {
  const original = String(rawTag ?? '').trim();
  const normalizedInput = original.toUpperCase();
  const issues = [];

  if (!normalizedInput) {
    return {
      raw: original,
      normalized: '',
      valid: false,
      parsed: null,
      issues: [
        {
          code: 'ISA001',
          severity: 'error',
          message: 'Empty instrument tag.',
        },
      ],
    };
  }

  // Detect tags with letters only and no loop number
  if (/^[A-Z]{1,7}-?$/.test(normalizedInput)) {
    return {
      raw: original,
      normalized: normalizedInput,
      valid: false,
      parsed: null,
      issues: [
        {
          code: 'ISA002',
          severity: 'error',
          message: `Tag "${original}" is missing a loop number (expected e.g. ${normalizedInput.replace(/-$/, '')}-101).`,
        },
      ],
    };
  }

  const match = normalizedInput.match(TAG_REGEX);
  if (!match) {
    return {
      raw: original,
      normalized: normalizedInput,
      valid: false,
      parsed: null,
      issues: [
        {
          code: 'ISA003',
          severity: 'error',
          message: `Tag "${original}" does not match ANSI/ISA-5.1 structure ([AREA-]LETTERS[-]LOOP[SUFFIX]).`,
        },
      ],
    };
  }

  const [, areaPrefix, letters, separator, loopNumber, suffix] = match;

  if (letters.length < 2) {
    issues.push({
      code: 'ISA004',
      severity: 'error',
      message: `Tag "${original}" has only 1 letter ("${letters}"); ANSI/ISA-5.1 requires a measured variable plus at least one function letter.`,
    });
  }

  if (letters.length > 5) {
    issues.push({
      code: 'ISA005',
      severity: 'error',
      message: `Tag "${original}" has ${letters.length} letters ("${letters}"); ANSI/ISA-5.1 recommends at most 5 identification letters.`,
    });
  }

  if (/^0+$/.test(loopNumber)) {
    issues.push({
      code: 'ISA006',
      severity: 'error',
      message: `Tag "${original}" has an all-zero loop number ("${loopNumber}").`,
    });
  }

  const firstLetter = letters[0];
  const firstDef = FIRST_LETTERS[firstLetter];
  if (!firstDef) {
    issues.push({
      code: 'ISA007',
      severity: 'error',
      message: `Unknown first letter "${firstLetter}" in "${original}".`,
    });
  } else if (firstDef.userChoice) {
    issues.push({
      code: 'ISA101',
      severity: 'info',
      message: `First letter "${firstLetter}" is ANSI/ISA-5.1 User's Choice (${firstDef.meaning}); document its project meaning in the P&ID legend.`,
    });
  }

  // Split remaining letters into optional first-letter modifier + functions + optional trailing function modifier
  let rest = letters.slice(1);
  let firstModifier = null;

  // Decide if rest[0] is a first-letter modifier (only when at least 1 function letter remains after it)
  if (rest.length >= 2 && FIRST_LETTER_MODIFIERS[rest[0]]) {
    const candidate = rest[0];
    const nextChar = rest[1];
    // 'S' as safety modifier applies to classic safety elements like PSV, PSE, TSV, FSV
    if (candidate === 'S') {
      if (nextChar === 'V' || nextChar === 'E') {
        firstModifier = candidate;
        rest = rest.slice(1);
      }
    } else if (candidate === 'D' || candidate === 'F' || candidate === 'J' || candidate === 'K' || candidate === 'M' || candidate === 'Q') {
      // D, F, J, M, Q are not standard readout/output function letters (except K = Control Station, which rarely precedes another function)
      if (candidate !== 'K' || FUNCTION_LETTERS[nextChar]) {
        firstModifier = candidate;
        rest = rest.slice(1);
      }
    }
  }

  // Extract trailing function modifier (HH, LL, H, L, M, O, C) if preceded by at least one function letter
  let functionModifier = null;
  if (rest.length >= 3 && (rest.endsWith('HH') || rest.endsWith('LL'))) {
    functionModifier = rest.slice(-2);
    rest = rest.slice(0, -2);
  } else if (
    rest.length >= 2 &&
    ['H', 'L', 'M', 'O', 'C'].includes(rest[rest.length - 1])
  ) {
    // Only treat trailing 'C' as Close modifier when preceded by Switch/Alarm (e.g. ZSC), not as Controller (e.g. FIC, LIC, TIC)
    const last = rest[rest.length - 1];
    const prev = rest[rest.length - 2];
    if (last === 'C') {
      if (prev === 'S' || prev === 'A') {
        functionModifier = last;
        rest = rest.slice(0, -1);
      }
    } else if (last === 'L') {
      // Trailing L after A/S/I is Low modifier (PAL, LSL, LIL); standalone L (e.g. XL, YL) is Pilot Light
      if (['A', 'S', 'I', 'R', 'C'].includes(prev)) {
        functionModifier = last;
        rest = rest.slice(0, -1);
      }
    } else {
      functionModifier = last;
      rest = rest.slice(0, -1);
    }
  }

  const functions = [];
  if (letters.length >= 2 && rest.length === 0) {
    issues.push({
      code: 'ISA008',
      severity: 'error',
      message: `Tag "${original}" has no valid function letter after "${firstLetter}${firstModifier || ''}".`,
    });
  }

  for (const ch of rest) {
    if (FUNCTION_LETTERS[ch]) {
      functions.push({ letter: ch, meaning: FUNCTION_LETTERS[ch] });
    } else {
      issues.push({
        code: 'ISA009',
        severity: 'error',
        message: `Letter "${ch}" in "${original}" is not a valid ANSI/ISA-5.1 readout/output function letter.`,
      });
    }
  }

  const hasErrors = issues.some((i) => i.severity === 'error');
  const canonical = `${areaPrefix ? `${areaPrefix}-` : ''}${letters}-${loopNumber}${suffix || ''}`;

  return {
    raw: original,
    normalized: canonical,
    separator,
    valid: !hasErrors,
    parsed: {
      area: areaPrefix || null,
      letters,
      firstLetter,
      firstLetterMeaning: firstDef ? firstDef.meaning : null,
      firstModifier: firstModifier
        ? { letter: firstModifier, meaning: FIRST_LETTER_MODIFIERS[firstModifier] }
        : null,
      functions,
      functionModifier: functionModifier
        ? { code: functionModifier, meaning: FUNCTION_MODIFIERS[functionModifier] }
        : null,
      loopNumber,
      suffix: suffix || null,
    },
    issues,
  };
}
