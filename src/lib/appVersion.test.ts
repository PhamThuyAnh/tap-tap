import { appVersion } from './appVersion';

describe('appVersion', () => {
  it('takes the patch number from the commit count', () => {
    expect(appVersion({ pkg: '0.1.0', commits: 27 })).toBe('v0.1.27');
    expect(appVersion({ pkg: '1.4.9', commits: 312 })).toBe('v1.4.312');
  });
  it('falls back to package.json without a commit count (no git, shallow clone)', () => {
    expect(appVersion({ pkg: '0.1.0' })).toBe('v0.1.0');
    expect(appVersion({ pkg: '0.1.0', commits: 0 })).toBe('v0.1.0');
  });
  it('marks the dev server', () => {
    expect(appVersion({ pkg: '0.1.0', commits: 27, dev: true })).toBe('v0.1.27-dev');
  });
});
