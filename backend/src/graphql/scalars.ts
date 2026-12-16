// Custom scalars from the schema: DateTime, Date and Decimal (money as a string).

import { GraphQLError, GraphQLScalarType, Kind } from 'graphql';

const DECIMAL_PATTERN = /^-?\d+(\.\d{1,2})?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const invalid = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

/** Money and rates: always sent as a string with 2 decimals, e.g. "149.00". */
export const DecimalScalar = new GraphQLScalarType({
  name: 'Decimal',
  description: 'Decimal number sent as a string, e.g. "149.00".',
  serialize(value) {
    const n = typeof value === 'string' ? Number(value) : value;
    if (typeof n !== 'number' || !Number.isFinite(n))
      throw new TypeError(`Not a decimal: ${String(value)}`);
    return n.toFixed(2);
  },
  parseValue(value) {
    const text = typeof value === 'number' ? String(value) : value;
    if (typeof text !== 'string' || !DECIMAL_PATTERN.test(text))
      throw invalid('Use a number like "149.00"');
    return text;
  },
  parseLiteral(ast) {
    if (
      (ast.kind === Kind.STRING || ast.kind === Kind.FLOAT || ast.kind === Kind.INT) &&
      DECIMAL_PATTERN.test(ast.value)
    )
      return ast.value;
    throw invalid('Use a number like "149.00"');
  },
});

export const DateTimeScalar = new GraphQLScalarType({
  name: 'DateTime',
  description: 'ISO 8601 date and time with time zone.',
  serialize(value) {
    const date = value instanceof Date ? value : new Date(String(value));
    if (Number.isNaN(date.getTime())) throw new TypeError(`Not a date: ${String(value)}`);
    return date.toISOString();
  },
  parseValue(value) {
    const date = new Date(String(value));
    if (typeof value !== 'string' || Number.isNaN(date.getTime()))
      throw invalid('Use an ISO 8601 date-time');
    return date;
  },
  parseLiteral(ast) {
    const date = ast.kind === Kind.STRING ? new Date(ast.value) : null;
    if (!date || Number.isNaN(date.getTime())) throw invalid('Use an ISO 8601 date-time');
    return date;
  },
});

export const DateScalar = new GraphQLScalarType({
  name: 'Date',
  description: 'Calendar date, e.g. 2026-12-15.',
  serialize(value) {
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value === 'string' && DATE_PATTERN.test(value.slice(0, 10)))
      return value.slice(0, 10);
    throw new TypeError(`Not a date: ${String(value)}`);
  },
  parseValue(value) {
    if (typeof value !== 'string' || !DATE_PATTERN.test(value))
      throw invalid('Use a date like 2026-12-15');
    return value;
  },
  parseLiteral(ast) {
    if (ast.kind === Kind.STRING && DATE_PATTERN.test(ast.value)) return ast.value;
    throw invalid('Use a date like 2026-12-15');
  },
});
