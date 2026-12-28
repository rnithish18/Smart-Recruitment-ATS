import { describe, expect, it } from 'vitest';
import { buildCsv, escapeCsvCell } from '../src/utils/csv.js';

describe('CSV formula injection protection (escapeCsvCell & buildCsv)', () => {
  it('prefixes every cell starting with =, +, -, @, tab, or carriage return with a single quote', () => {
    expect(escapeCsvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
    expect(escapeCsvCell('+1+2')).toBe("'+1+2");
    expect(escapeCsvCell('-2*5')).toBe("'-2*5");
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell('\tHYPERLINK("http://example.invalid")')).toBe(
      `"'	HYPERLINK(""http://example.invalid"")"`,
    );
    expect(escapeCsvCell('\r=1+1')).toBe(`"'\r=1+1"`);
    expect(escapeCsvCell(-42)).toBe("'-42");
  });

  it('handles null, undefined, plain text, quotes, commas, and multi-line values cleanly', () => {
    expect(escapeCsvCell(null)).toBe('');
    expect(escapeCsvCell(undefined)).toBe('');
    expect(escapeCsvCell('Asha Nair')).toBe('Asha Nair');
    expect(escapeCsvCell('Bengaluru, KA')).toBe('"Bengaluru, KA"');
    expect(escapeCsvCell('Line "One"\nLine Two')).toBe('"Line ""One""\nLine Two"');

    const csv = buildCsv(
      ['Name', 'Action'],
      [
        ['=IMPORTXML()', 'JOB_PUBLISHED'],
        ['+234', 'JOB_UPDATED'],
        ['-drop', 'USER_UPDATED'],
        ['@actor', 'LOGIN'],
        ['\tprefixed', 'EXPORT'],
        ['\rcarriage', 'RETENTION'],
      ],
    );
    const lines = csv.trim().split('\r\n');
    expect(lines[0]).toBe('Name,Action');
    expect(lines[1]).toBe("'=IMPORTXML(),JOB_PUBLISHED");
    expect(lines[2]).toBe("'+234,JOB_UPDATED");
    expect(lines[3]).toBe("'-drop,USER_UPDATED");
    expect(lines[4]).toBe("'@actor,LOGIN");
    expect(lines[5]).toBe("'\tprefixed,EXPORT");
    expect(csv).toContain(`"'\rcarriage",RETENTION`);
  });
});
