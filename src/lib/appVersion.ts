/* The version in the footer is made at build time (vite.config.ts) and moves by itself: package.json keeps
   major.minor, the patch number is the number of commits on the built HEAD, so every commit that is deployed shows a
   new version without anyone editing package.json. */

export interface VersionInput {
  /** package.json's version; only major.minor are used when the commit count is known */
  pkg: string;
  /** commits on HEAD (git rev-list --count HEAD); missing without git or in a shallow clone */
  commits?: number;
  /** the dev server: the number is marked so a local page is never taken for a release */
  dev?: boolean;
}

/** "v0.1.27" from package.json 0.1.x and 27 commits; package.json's own version when the count is unknown. */
export function appVersion({ pkg, commits, dev }: VersionInput): string {
  const [major = '0', minor = '0'] = pkg.split('.');
  const base = commits && commits > 0 ? 'v' + major + '.' + minor + '.' + commits : 'v' + pkg;
  return dev ? base + '-dev' : base;
}
