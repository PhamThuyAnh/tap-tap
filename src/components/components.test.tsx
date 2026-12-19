import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button/Button';
import { Dialog } from './Dialog/Dialog';
import { DrumPadGrid } from './DrumPadGrid/DrumPadGrid';
import { Metronome } from './Metronome/Metronome';
import { SegmentedControl } from './SegmentedControl/SegmentedControl';
import { AppFooter } from './AppFooter/AppFooter';
import { PageHeader, sentences } from './PageHeader/PageHeader';
import { type DrumMarks, type DrumPattern } from '@/data/types';

describe('Button', () => {
  it('renders a rounded-rectangle button with icon and label, never submitting by default', () => {
    render(
      <Button variant="primary" icon="plus">
        New sheet
      </Button>,
    );
    const b = screen.getByRole('button', { name: 'New sheet' });
    expect(b).toHaveAttribute('type', 'button');
    expect(b.className).toContain('tt-btn--primary');
    expect(b.querySelector('svg.tt-icon')).not.toBeNull();
  });
  it('renders as a link when given an href', () => {
    render(<Button href="https://example.com">Go</Button>);
    expect(screen.getByRole('link', { name: 'Go' })).toHaveAttribute('href', 'https://example.com');
  });
});

describe('SegmentedControl', () => {
  it('leaves ↑ ↓ alone (they belong to the page)', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl<string>
        label="Sound"
        defaultValue="click"
        onChange={onChange}
        options={[
          { value: 'click', label: 'Click' },
          { value: 'wood', label: 'Woodblock' },
        ]}
      />,
    );
    const on = screen.getByRole('radio', { name: 'Click' });
    on.focus();
    fireEvent.keyDown(on, { key: 'ArrowDown' });
    fireEvent.keyDown(on, { key: 'ArrowUp' });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(on, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('wood');
  });
  it('is a radio group; arrow keys move the selection and focus', async () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl<string>
        label="Time signature"
        defaultValue="4/4"
        onChange={onChange}
        options={[
          { value: '2/4', label: '2/4', key: 'Q' },
          { value: '3/4', label: '3/4', key: 'W' },
          { value: '4/4', label: '4/4', key: 'E' },
        ]}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'Time signature' });
    const radios = within(group).getAllByRole('radio');
    expect(radios[2]).toHaveAttribute('aria-checked', 'true');
    expect(radios[2]).toHaveAttribute('tabindex', '0');
    expect(radios[0]).toHaveAttribute('tabindex', '-1');
    radios[2]!.focus();
    fireEvent.keyDown(group, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('2/4');
    expect(radios[0]).toHaveAttribute('aria-checked', 'true');
    expect(document.activeElement).toBe(radios[0]);
    await userEvent.click(radios[1]!);
    expect(onChange).toHaveBeenLastCalledWith('3/4');
    expect(within(group).getAllByText('Q')[0]!.tagName).toBe('KBD');
  });
  it('hides keycaps when asked', () => {
    render(<SegmentedControl<string> label="x" showKeys={false} options={[{ value: 'a', label: 'A', key: 'A' }]} />);
    expect(screen.queryByText('A', { selector: 'kbd' })).toBeNull();
  });
});

describe('Dialog', () => {
  it('renders into body, focuses the first control, cancels on Esc and on the scrim', async () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <Dialog
        open
        title="Delete “Rock”?"
        tone="danger"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onCancel={onCancel}
        onConfirm={onConfirm}
      >
        <p>Body</p>
      </Dialog>,
    );
    const dlg = screen.getByRole('alertdialog', { name: 'Delete “Rock”?' });
    expect(dlg.closest('body')).toBe(document.body);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    fireEvent.click(document.querySelector('.tt-dialog__scrim')!);
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
  it('renders nothing when closed', () => {
    render(<Dialog open={false} title="x" />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('DrumPadGrid', () => {
  it('toggles notes, keeps steps sorted and drops a mark with its note', async () => {
    const onEdit = vi.fn<(p: DrumPattern, m: DrumMarks) => void>();
    render(
      <DrumPadGrid
        value={{ kick: [8] }}
        marks={{ 'kick:8': 'accent' }}
        onEdit={onEdit}
        bars={1}
        beatsPerBar={4}
        stepsPerBeat={4}
        lanes={[{ id: 'kick', label: 'Kick', tone: 'kick', pos: 7, head: 'n', key: 'B', foot: true }]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Kick, beat 3, accent' })).toHaveTextContent('>');
    await userEvent.click(screen.getByRole('button', { name: 'Kick, beat 1' }));
    expect(onEdit).toHaveBeenLastCalledWith({ kick: [0, 8] }, { 'kick:8': 'accent' });
    await userEvent.click(screen.getByRole('button', { name: 'Kick, beat 3, accent' }));
    expect(onEdit).toHaveBeenLastCalledWith({ kick: [] }, {});
  });
  it('labels pads with lane, count and bar, and disables pads in a repeated bar', () => {
    render(
      <DrumPadGrid
        value={{}}
        bars={2}
        repeats={[1]}
        lanes={[{ id: 'snare', label: 'Snare', tone: 'snare', pos: 3, head: 'n' }]}
      />,
    );
    expect(screen.getByRole('button', { name: 'Snare, 2 e, bar 1' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Snare, beat 1, bar 2' })).toBeDisabled();
    expect(screen.getAllByText('%')).toHaveLength(1);
  });
  it('opens the note menu from the keyboard (Shift+F10) at the pad', () => {
    const onContext = vi.fn();
    render(
      <DrumPadGrid
        value={{}}
        onContext={onContext}
        lanes={[{ id: 'snare', label: 'Snare', tone: 'snare', pos: 3, head: 'n' }]}
      />,
    );
    const pad = screen.getByRole('button', { name: 'Snare, beat 2' });
    fireEvent.keyDown(pad, { key: 'F10', shiftKey: true });
    expect(onContext).toHaveBeenCalledWith('snare', 4, expect.any(Number), expect.any(Number));
  });
});

describe('Metronome', () => {
  it('answers the keyboard: Space toggles play, Q W E R set the meter, A S D F the subdivision, ← → the sound', () => {
    const onPlaying = vi.fn();
    const onMeter = vi.fn();
    const onSub = vi.fn();
    const onAcc = vi.fn();
    render(
      <Metronome
        mute
        onPlayingChange={onPlaying}
        onMeterChange={onMeter}
        onSubdivisionChange={onSub}
        onAccentSoundChange={onAcc}
      />,
    );
    fireEvent.keyDown(window, { code: 'KeyR' });
    expect(onMeter).toHaveBeenLastCalledWith('6/8');
    expect(screen.getAllByText(/^[1-6]$/, { selector: '.tt-beat' })).toHaveLength(6);
    fireEvent.keyDown(window, { code: 'KeyS' });
    expect(onSub).not.toHaveBeenCalled(); // subdivision is off in 6/8
    fireEvent.keyDown(window, { code: 'KeyE' });
    fireEvent.keyDown(window, { code: 'KeyS' });
    expect(onSub).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(window, { code: 'ArrowRight' });
    expect(onAcc).toHaveBeenLastCalledWith('wood');
    fireEvent.keyDown(window, { code: 'ArrowLeft' });
    fireEvent.keyDown(window, { code: 'ArrowLeft' });
    expect(onAcc).toHaveBeenLastCalledWith('voice'); // wraps around
    fireEvent.keyDown(window, { code: 'Space' });
    expect(onPlaying).toHaveBeenLastCalledWith(true);
    /* while playing the beat strip keeps the active bar's count until the bar line */
    fireEvent.keyDown(window, { code: 'KeyR' });
    expect(screen.getAllByText(/^[1-6]$/, { selector: '.tt-beat' })).toHaveLength(4);
    fireEvent.keyDown(window, { code: 'Space' });
    expect(onPlaying).toHaveBeenLastCalledWith(false);
  });
  it('jumps to a common tempo with one tap and marks it', async () => {
    const onBpm = vi.fn();
    render(<Metronome mute onBpmChange={onBpm} />);
    const preset = screen.getByRole('button', { name: 'Set tempo to 150' });
    expect(preset).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(preset);
    expect(onBpm).toHaveBeenLastCalledWith(150);
    expect(preset).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('slider')).toHaveValue('150');
  });

  it('ignores shortcuts while typing in a text field and clamps a typed tempo', async () => {
    const onBpm = vi.fn();
    render(<Metronome mute onBpmChange={onBpm} />);
    await userEvent.click(screen.getByRole('button', { name: /120 BPM/ }));
    const input = screen.getByRole('textbox');
    fireEvent.keyDown(input, { code: 'KeyR', key: 'r' });
    expect(screen.getAllByText(/^[1-4]$/, { selector: '.tt-beat' })).toHaveLength(4);
    fireEvent.change(input, { target: { value: '999' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onBpm).toHaveBeenLastCalledWith(250);
  });
  it('shows the subdivision reason as a tooltip in 6/8 and keeps the layout', () => {
    render(<Metronome mute defaultMeter="6/8" />);
    const rows = document.querySelectorAll('.tt-metro__row');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toHaveAttribute('data-tip', expect.stringContaining('6/8'));
    expect(rows[1]!.querySelector('.tt-seg')).toHaveClass('is-disabled');
  });
});

describe('AppFooter', () => {
  it('adds the Report a bug link from the repo URL and carries no LinkedIn', () => {
    render(
      <AppFooter
        author="Asher Phạm"
        year={2026}
        version="v0.1.0"
        links={[{ icon: 'branch', label: 'GitHub', href: 'https://github.com/PhamThuyAnh/tap-tap' }]}
        repoUrl="https://github.com/PhamThuyAnh/tap-tap"
      />,
    );
    expect(screen.getByRole('link', { name: 'Report a bug' })).toHaveAttribute(
      'href',
      'https://github.com/PhamThuyAnh/tap-tap/issues',
    );
    expect(screen.queryByText(/linkedin/i)).toBeNull();
    expect(screen.getByText('Asher Phạm')).toBeInTheDocument();
  });

  it('shows the latest updates on hover and the whole history from the button, briefly', async () => {
    const user = userEvent.setup();
    const history = [
      { id: 'c22', v: 'v0.2.22', date: '2026-12-19', title: 'Louder metronome' },
      { id: 'c21', v: 'v0.2.21', date: '2026-12-19', title: 'One-tap common tempos under the slider' },
      { id: 'c14', v: 'v0.1.14', date: '2026-12-01', title: 'Enter confirms a dialog' },
    ];
    render(<AppFooter version="v0.1.22" build="abc1234 · 2026-12-19" loadHistory={async () => history} />);
    await user.hover(screen.getByRole('button', { name: 'Version v0.1.22' }));
    const card = await screen.findByRole('dialog', { name: 'Updates' });
    expect(card).toHaveTextContent('abc1234 · 2026-12-19');
    await within(card).findByText('Louder metronome');
    /* the card lists the latest day only */
    expect(within(card).getByText('One-tap common tempos under the slider')).toBeInTheDocument();
    expect(within(card).queryByText('Enter confirms a dialog')).toBeNull();
    await user.click(within(card).getByRole('button', { name: 'View full update history' }));
    const dlg = screen.getByRole('dialog', { name: 'Update history' });
    expect(within(dlg).getByText('Enter confirms a dialog')).toBeInTheDocument();
    /* each entry carries the first version that has it */
    expect(within(dlg).getByText('v0.1.14')).toBeInTheDocument();
    expect(within(dlg).getAllByRole('heading', { level: 3 })).toHaveLength(2);
  });

  it('keeps a plain version label without a history', () => {
    render(<AppFooter version="v0.1.22" />);
    expect(screen.queryByRole('button', { name: /Version/ })).toBeNull();
    expect(screen.getByText('v0.1.22')).toBeInTheDocument();
  });
});

describe('Dialog: Enter', () => {
  function Rename({ onConfirm, onCancel }: { onConfirm: (v: string) => void; onCancel: () => void }) {
    const [v, setV] = useState('old');
    return (
      <Dialog
        open
        title="Rename"
        confirmLabel="Save"
        cancelLabel="Cancel"
        onConfirm={() => onConfirm(v)}
        onCancel={onCancel}
      >
        <input aria-label="Name" value={v} onChange={(e) => setV(e.target.value)} />
      </Dialog>
    );
  }
  it('confirms from a text field with the text typed since the dialog opened', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<Rename onConfirm={onConfirm} onCancel={onCancel} />);
    const input = screen.getByLabelText('Name');
    await userEvent.clear(input);
    await userEvent.type(input, 'new name');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onConfirm).toHaveBeenCalledWith('new name');
    expect(onCancel).not.toHaveBeenCalled();
  });
  it('leaves Enter on a button to that button', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<Rename onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Cancel' }), { key: 'Enter' });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('PageHeader', () => {
  it('puts each sentence of the description on its own line', () => {
    expect(sentences('Pick a tempo. Changes while playing start on the next bar.')).toEqual([
      'Pick a tempo.',
      'Changes while playing start on the next bar.',
    ]);
    expect(
      sentences('Chọn tempo và nhịp, rồi bấm Bắt đầu (hoặc phím Space). Đổi cài đặt khi đang chạy sẽ áp dụng.'),
    ).toEqual(['Chọn tempo và nhịp, rồi bấm Bắt đầu (hoặc phím Space).', 'Đổi cài đặt khi đang chạy sẽ áp dụng.']);
    expect(sentences('One sentence, v1.2 inside, no break.')).toEqual(['One sentence, v1.2 inside, no break.']);
    render(<PageHeader title="Metronome" description="First line. Second line." />);
    const lines = screen.getByText('First line.').closest('p')!.querySelectorAll('.tt-phead__line');
    expect([...lines].map((l) => l.textContent)).toEqual(['First line.', 'Second line.']);
  });
});
