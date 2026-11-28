import { type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Overlays escape transformed parents (the AppShell page track) by rendering into <body>. */
export function toBody(node: ReactNode, inline?: boolean): ReactNode {
  if (inline || typeof document === 'undefined') return node;
  return createPortal(node, document.body);
}
