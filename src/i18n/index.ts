import { type Lang } from '@/data/types';
import { en, type Strings, type TourStep } from './en';
import { vi } from './vi';

export type { Strings, TourStep };
export { en, vi };

/** The string table for a language (English for anything unknown). */
export function t(lang: Lang | string | undefined): Strings {
  return lang === 'vi' ? vi : en;
}

export const LANGS: Lang[] = ['en', 'vi'];
export const isLang = (v: unknown): v is Lang => v === 'en' || v === 'vi';
