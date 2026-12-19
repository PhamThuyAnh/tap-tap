import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Sheet } from '@/data/types';
import { type Analysis } from '@/transcribe/analyze';
import { SheetLibrary, uniqueTitle } from '../SheetLibrary/SheetLibrary';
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
  loadModel: vi.fn(async () => new ArrayBuffer(0)),
  decodeFile: vi.fn(async () => ({ duration: 95.5 }) as AudioBuffer),
  transcribe: vi.fn(() => ({ promise: Promise.resolve(ANALYSIS), cancel })),
}));

const wav = (): File => new File([new Uint8Array(64)], 'My Groove.mp3', { type: 'audio/mpeg' });

async function toReview(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  const card = screen.getByRole('region', { name: 'Import audio' });
  await user.upload(within(card).getByTestId('audio-file'), wav());
  await screen.findByText('My Groove');
  /* the whole recording is proposed (up to the limit) */
  expect(screen.getByLabelText('To (s)')).toHaveValue('95.5');
  await user.click(screen.getByRole('button', { name: 'Analyse' }));
  await screen.findByTestId('audio-summary');
  return card;
}

describe('AudioImport', () => {
  beforeEach(() => cancel.mockClear());

  it('goes from a file to a reviewed draft and saves it without opening', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<AudioImport onSave={onSave} />);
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
    /* the page starts over: the audio is dropped */
    expect(screen.getByRole('button', { name: 'Choose an audio file' })).toBeInTheDocument();
    expect(screen.queryByText('My Groove')).toBeNull();
  });

  it('“Save & open” asks for the editor', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<AudioImport onSave={onSave} />);
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Save & open' }));
    expect(onSave.mock.calls[0]![1]).toBe(true);
  });

  it('changes the draft with the review controls', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<AudioImport onSave={onSave} />);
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
    render(<AudioImport onSave={() => {}} />);
    await user.upload(screen.getByTestId('audio-file'), wav());
    await screen.findByText('My Groove');
    const to = screen.getByLabelText('To (s)');
    await user.clear(to);
    await user.type(to, '130');
    expect(screen.getByText('Choose at most 2 minutes.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
    await user.clear(screen.getByLabelText('From (s)'));
    await user.type(screen.getByLabelText('From (s)'), '140');
    expect(screen.getByText('“To” must be after “From”.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeDisabled();
  });

  it('Back goes to the part; “Choose another file” starts over; nothing is saved', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    render(<AudioImport onSave={onSave} />);
    await toReview(user);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('My Groove')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Analyse' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Choose another file' }));
    expect(screen.getByRole('button', { name: 'Choose an audio file' })).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Enter in “To” analyses', async () => {
    const user = userEvent.setup();
    render(<AudioImport onSave={() => {}} />);
    await user.upload(screen.getByTestId('audio-file'), wav());
    await screen.findByText('My Groove');
    await user.type(screen.getByLabelText('To (s)'), '{Enter}');
    expect(await screen.findByTestId('audio-summary')).toBeInTheDocument();
  });
});

describe('Sheets page after the move to its own tab', () => {
  it('has no Import audio button and shows a notice as a toast', () => {
    const { rerender } = render(<SheetLibrary sheets={[]} />);
    expect(screen.queryByRole('button', { name: 'Import audio' })).toBeNull();
    rerender(<SheetLibrary sheets={[]} notice={{ key: 1, title: 'Saved to Sheets', message: 'My Groove (draft)' }} />);
    expect(screen.getByText('Saved to Sheets')).toBeInTheDocument();
    expect(screen.getByText('My Groove (draft)')).toBeInTheDocument();
  });
  it('uniqueTitle never reuses a name', () => {
    const at = (title: string): Sheet => ({ id: title, title }) as Sheet;
    expect(uniqueTitle([at('Groove')], 'Other')).toBe('Other');
    expect(uniqueTitle([at('Groove'), at('Groove (1)')], 'Groove')).toBe('Groove (2)');
  });
});
