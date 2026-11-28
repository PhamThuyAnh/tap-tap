/** True while focus is in a text field, so global shortcuts stay out of the way. */
export function isTyping(t: EventTarget | null | undefined): boolean {
  if (!t || !(t instanceof Element)) return false;
  const tag = t.tagName;
  if (tag === 'INPUT')
    return !/^(range|checkbox|radio|button|submit|reset|file|color)$/i.test((t as HTMLInputElement).type || 'text');
  return /TEXTAREA|SELECT/.test(tag) || !!(t as HTMLElement).isContentEditable;
}

export const IS_MAC: boolean = (() => {
  try {
    return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  } catch {
    return false;
  }
})();
export const KEY_UNDO = IS_MAC ? '⌘Z' : 'Ctrl Z';
export const KEY_REDO = IS_MAC ? '⌘⇧Z' : 'Ctrl Y';

/** Safe matchMedia: false where unsupported. */
export function media(query: string): boolean {
  try {
    return window.matchMedia(query).matches;
  } catch {
    return false;
  }
}
export const reducedMotion = (): boolean => media('(prefers-reduced-motion: reduce)');
export const isTouch = (): boolean => media('(pointer: coarse)');

/** Default UI language: the browser's, Vietnamese or English; anything else falls back to English. */
export function detectLang(): 'en' | 'vi' {
  try {
    const l = (navigator.languages && navigator.languages[0]) || navigator.language || 'en';
    return /^vi\b/i.test(l) ? 'vi' : 'en';
  } catch {
    return 'en';
  }
}
