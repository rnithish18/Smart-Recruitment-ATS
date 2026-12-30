import { z } from 'zod';

type ZodLocaleError = NonNullable<NonNullable<Parameters<typeof z.config>[0]>['localeError']>;

function getParsedType(input: unknown): string {
  if (input === undefined) return 'undefined';
  if (input === null) return 'null';
  if (Array.isArray(input)) return 'array';
  if (input instanceof Date) return Number.isNaN(input.getTime()) ? 'nan' : 'date';
  if (typeof input === 'number') return Number.isNaN(input) ? 'nan' : 'number';
  return typeof input;
}

function joinValuesSingleQuoted(values: readonly unknown[], separator = ' | '): string {
  return values
    .map((val) => (typeof val === 'string' ? `'${val}'` : String(val)))
    .join(separator);
}

/**
 * Restores Zod 3 user-facing default error wording across all shared, backend,
 * and frontend schemas after upgrading to Zod 4, preventing unexpected UX
 * wording changes or regex pattern leaks on uncustomized fields.
 */
const compatLocaleError: ZodLocaleError = (issue) => {
  switch (issue.code) {
    case 'invalid_type': {
      const received = getParsedType(issue.input);
      if (received === 'undefined') {
        return 'Required';
      }
      if (issue.expected === 'int' && typeof issue.input === 'number' && !Number.isInteger(issue.input)) {
        return 'Expected integer, received float';
      }
      if (issue.expected === 'number' && typeof issue.input === 'number' && Number.isNaN(issue.input)) {
        return 'Expected number, received nan';
      }
      return `Expected ${String(issue.expected)}, received ${received}`;
    }
    case 'invalid_value': {
      const received = getParsedType(issue.input);
      if (received === 'undefined') {
        return 'Required';
      }
      if (issue.values.length === 1) {
        return `Invalid literal value, expected ${JSON.stringify(issue.values[0])}`;
      }
      const expected = joinValuesSingleQuoted(issue.values);
      if (typeof issue.input === 'string') {
        const preview = issue.input.length > 64 ? '<oversized>' : `'${issue.input}'`;
        return `Invalid enum value. Expected ${expected}, received ${preview}`;
      }
      return `Expected ${expected}, received ${received}`;
    }
    case 'unrecognized_keys':
      return `Unrecognized key(s) in object: ${joinValuesSingleQuoted(issue.keys, ', ')}`;
    case 'too_small': {
      const min = String(issue.minimum);
      if (issue.origin === 'array') {
        return `Array must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at least' : 'more than'} ${min} element(s)`;
      }
      if (issue.origin === 'string') {
        return `String must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at least' : 'over'} ${min} character(s)`;
      }
      if (issue.origin === 'number' || issue.origin === 'int' || issue.origin === 'bigint') {
        return `Number must be ${issue.exact ? 'exactly equal to ' : issue.inclusive ? 'greater than or equal to ' : 'greater than '}${min}`;
      }
      return 'Invalid input';
    }
    case 'too_big': {
      const max = String(issue.maximum);
      if (issue.origin === 'array') {
        return `Array must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at most' : 'less than'} ${max} element(s)`;
      }
      if (issue.origin === 'string') {
        return `String must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at most' : 'under'} ${max} character(s)`;
      }
      if (issue.origin === 'number' || issue.origin === 'int' || issue.origin === 'bigint') {
        return `Number must be ${issue.exact ? 'exactly' : issue.inclusive ? 'less than or equal to' : 'less than'} ${max}`;
      }
      return 'Invalid input';
    }
    case 'invalid_format': {
      if (issue.format === 'starts_with' && 'prefix' in issue) {
        return `Invalid input: must start with "${String(issue.prefix)}"`;
      }
      if (issue.format === 'ends_with' && 'suffix' in issue) {
        return `Invalid input: must end with "${String(issue.suffix)}"`;
      }
      if (issue.format === 'includes' && 'includes' in issue) {
        return `Invalid input: must include "${String(issue.includes)}"`;
      }
      if (issue.format === 'regex') {
        return 'Invalid';
      }
      if (issue.format === 'guid') {
        return 'Invalid uuid';
      }
      return `Invalid ${issue.format}`;
    }
    case 'invalid_union':
      return 'Invalid input';
    default:
      return undefined;
  }
};

export function configureZodCompat(): void {
  z.config({ localeError: compatLocaleError, jitless: true });
}

configureZodCompat();
