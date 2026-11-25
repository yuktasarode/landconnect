import { getRoleOption, parseRole, ROLE_OPTIONS } from '../roleOptions';

describe('parseRole', () => {
  it.each(['buyer', 'seller', 'broker'])('accepts %s', (role) => {
    expect(parseRole(role)).toBe(role);
  });

  it('uses the first value when the route param is an array', () => {
    expect(parseRole(['seller', 'broker'])).toBe('seller');
  });

  it.each([undefined, null, '', 'admin', 'SELLER', 42, {}])('falls back to buyer for %p', (value) => {
    expect(parseRole(value)).toBe('buyer');
  });
});

describe('ROLE_OPTIONS / getRoleOption', () => {
  it('defines exactly buyer, seller and broker in that order', () => {
    expect(ROLE_OPTIONS.map((o) => o.role)).toEqual(['buyer', 'seller', 'broker']);
  });

  it('gives every role a label, CTA, heading and at least one perk', () => {
    for (const option of ROLE_OPTIONS) {
      expect(option.label).toBeTruthy();
      expect(option.cta).toBeTruthy();
      expect(option.heading).toBeTruthy();
      expect(option.perks.length).toBeGreaterThan(0);
    }
  });

  it('returns the matching option', () => {
    expect(getRoleOption('broker').heading).toBe('Register as a broker');
    expect(getRoleOption('seller').cta).toBe('Sell your land');
  });
});
