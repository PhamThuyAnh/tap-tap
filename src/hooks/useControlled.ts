import { useState } from 'react';

/** Controlled-or-uncontrolled state: the prop wins when defined; onChange is called either way. */
export function useControlled<T>(
  value: T | undefined,
  defaultValue: T,
  onChange?: (v: T) => void,
): [T, (v: T) => void] {
  const [inner, setInner] = useState<T>(defaultValue);
  const isCtl = value !== undefined;
  const cur = isCtl ? (value as T) : inner;
  const set = (v: T): void => {
    if (!isCtl) setInner(v);
    if (onChange) onChange(v);
  };
  return [cur, set];
}
