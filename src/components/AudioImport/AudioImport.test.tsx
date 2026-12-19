import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Sheet } from '@/data/types';
import { type Analysis } from '@/transcribe/analyze';
import { SheetLibrary } from '../SheetLibrary/SheetLibrary';
import { AudioImport } from './AudioImport';

/* jsdom has no Web Audio rendering and no Workers: the client is replaced by a fixed analysis of a rock beat at
   120 BPM (a beat every 0.5 s from t = 0.5) */
const step = (s: number): number => 0.5 + s * 0.125;
const ANALYSIS: Analysis = {
  duration: 5,
  bpm: 120,
  candidates: [120],
  beats: Array.from({ length: 9 }, (_, i) => 0.5 + i * 0.5),
  hits: [
    ...[0, 8, 16, 24].map((s) => ({ t: step(s), cls: 'kick' as const, strength: 1, level: 1 })),
    ...[4, 12, 20, 28].map((s) => ({ t: step(s), cls: 'snare' as const, strength: 1, level: 1 })),
    ...[0, 2, 4, 6, 8, 10, 12, 14].map((s) => ({ t: step(s), cls: 'hihat' as const, strength: 0.6, level: 0.6 })),
    { t: step(6), cls: 'snare' as const, strength: 0.06, level: 0.06 },
  ].sort((a, b) => a.t - b.t),
  source: 'model',
};
const cancel = vi.fn();
vi.mock('@/transcribe/client', () => ({
  MAX_SECTION: 120,
  canTranscribe: () => true,
  decodeFile: vi.fn(async () => ({ duration: 95.5 }) as AudioBuffer),
  transcribe: vi.fn(() => ({ promise: Promise.resolve(ANALYSIS), cancel })),
}));

const wav = (): File => new File([new Uint8Array(64)], 'My Groove.mp3', { type: 'audio/mpeg' });

async function toReview(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  const dlg = screen.getByRole('dialog', { name: 'Import audio' });
  await user.upload(within(dlg).getByTestId('audio-file'), wav());
  await screen.findByText('My Groove');
  /* the first 60 s are proposed */
  expect(screen.getByLabelText('To (s)')).toHaveValue('60');
  await user.click(screen.getByRole('button', { name: 'Analyse' }));
  await screen.findByTestId('audio-summary');
  return dlg;
}

describe('AudioImport', () => {
  beforeEach(() => cancel.mockClear());

  it('goes from a file to a reviewed draft and saves it without opening', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<AudioImport open onCancel={() => {}} onSave={onSave} />);
    await toReview(user);
    expect(screen.getByTestId('audio-summary')).toHaveTextContent('16 notes in 2 bars · 120 BPM · 4/4');
    /* the drum model ran: no "basic detector" note */
    expect(screen.queryByTestId('audio-basic')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save to Sheets' }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const [doc, openAfter] = onSave.mock.calls[0]!;
    expect(openAfter).toBe(false);
    expect(doc.title).toBe('My Groove (draft)');
    expect(doc.pattern.kick).toEqual([0, 8, 16, 24]);
    expect(doc.pattern.snare).toEqual([4, 12, 20, 28]);
  });

  it('“Save & open” asks for the editor', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<AudioImport open onCancel={() => {}} onSave={onSave} />);
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Save & open' }));
    expect(onSave.mock.calls[0]![1]).toBe(true);
  });

  it('changes the draft with the review controls', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<AudioImport open onCancel={() => {}} onSave={onSave} />);
    await toReview(user);
    await user.click(screen.getByRole('button', { name: '×2' }));
    expect(screen.getByTestId('audio-summary')).toHaveTextContent('240 BPM');
    await user.click(screen.getByRole('button', { name: '÷2' }));
    expect(screen.getByTestId('audio-summary')).toHaveTextContent('120 BPM');
    await user.click(screen.getByRole('switch', { name: /Hi-hat/ }));
    expect(screen.getByTestId('audio-summary')).toHaveTextContent('8 notes in 2 bars');
    await user.click(screen.getByRole('button', { name: 'One beat later' }));
    expect(screen.getByText(/Bar 1 starts at/)).toHaveTextContent('Bar 1 starts at 0:00.00');
    await user.click(screen.getByRole('button', { name: 'Save to Sheets' }));
    expect(onSave.mock.calls[0]![0].pattern.hihat).toBeUndefined();
  });

  it('checks the part before analysing', async () => {
    const user = userEvent.setup();
    render(<AudioImport open onCancel={() => {}} onSave={() => {}} />);
    await user.upload(screen.getByTestId('audio-file'), wav());
    await screen.findByText('My Groove');
    const to = screen.getByLabelText('To (s)');
    await user.clear(to);
    await user.type(to, '130');
    expect(screen.getByText('Choose at most 120 seconds.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
    await user.clear(screen.getByLabelText('From (s)'));
    await user.type(screen.getByLabelText('From (s)'), '140');
    expect(screen.getByText('“To” must be after “From”.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
  });

  it('Cancel closes without saving', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onSave = vi.fn();
    render(<AudioImport open onCancel={onCancel} onSave={onSave} />);
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('Sheets page + Import audio', () => {
  function Library({ onOpen }: { onOpen: (id: string) => void }) {
    const [sheets, setSheets] = useState<Sheet[]>([]);
    return <SheetLibrary sheets={sheets} onSheetsChange={setSheets} onOpen={onOpen} />;
  }
  it('saves the draft to the Sheets list, with a toast', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<Library onOpen={onOpen} />);
    await user.click(screen.getByRole('button', { name: 'Import audio' }));
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Save to Sheets' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getAllByText('My Groove (draft)').length).toBeGreaterThan(0);
    expect(screen.getByText('Saved to Sheets')).toBeInTheDocument();
    expect(onOpen).not.toHaveBeenCalled();
  });
  it('“Save & open” saves and opens it', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(<Library onOpen={onOpen} />);
    await user.click(screen.getByRole('button', { name: 'Import audio' }));
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Save & open' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
