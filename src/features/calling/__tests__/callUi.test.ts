import { audioOutputFor, describeEndedCall, formatDuration, initialsFor } from '../callUi';

describe('formatDuration', () => {
  it.each([
    [0, '00:00'],
    [5, '00:05'],
    [65, '01:05'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
    [-4, '00:00'],
    [12.9, '00:12'],
  ])('%p -> %s', (input, expected) => {
    expect(formatDuration(input)).toBe(expected);
  });
});

describe('describeEndedCall', () => {
  const caller = 'caller-1';
  const receiver = 'receiver-1';
  const base = { caller_id: caller };

  it('distinguishes a declined call for caller and receiver', () => {
    expect(describeEndedCall({ ...base, status: 'rejected' }, caller)).toBe('Call declined');
    expect(describeEndedCall({ ...base, status: 'rejected' }, receiver)).toBe('You declined the call');
  });

  it('shows "No answer" to the caller when the ring timed out', () => {
    expect(describeEndedCall({ ...base, status: 'cancelled' }, caller, true)).toBe('No answer');
    expect(describeEndedCall({ ...base, status: 'cancelled' }, caller, false)).toBe('Call cancelled');
  });

  it('shows a missed call to the receiver when the caller gave up', () => {
    expect(describeEndedCall({ ...base, status: 'cancelled' }, receiver)).toBe('Missed call');
    expect(describeEndedCall({ ...base, status: 'failed' }, receiver)).toBe('Missed call');
    expect(describeEndedCall({ ...base, status: 'failed' }, caller)).toBe('No answer');
  });

  it('shows "Call ended" to both sides and nothing for active calls', () => {
    expect(describeEndedCall({ ...base, status: 'ended' }, caller)).toBe('Call ended');
    expect(describeEndedCall({ ...base, status: 'ended' }, receiver)).toBe('Call ended');
    expect(describeEndedCall({ ...base, status: 'ringing' }, caller)).toBe('');
    expect(describeEndedCall({ ...base, status: 'accepted' }, receiver)).toBe('');
  });
});

describe('audioOutputFor', () => {
  it('uses LiveKit iOS route ids', () => {
    expect(audioOutputFor('ios', true)).toBe('force_speaker');
    expect(audioOutputFor('ios', false)).toBe('default');
  });
  it('uses LiveKit Android device ids', () => {
    expect(audioOutputFor('android', true)).toBe('speaker');
    expect(audioOutputFor('android', false)).toBe('earpiece');
  });
});

describe('initialsFor', () => {
  it.each([
    ['Asha Patel', 'AP'],
    ['  asha   kumari patel ', 'AK'],
    ['Ravi', 'R'],
    ['', '?'],
    [null, '?'],
    [undefined, '?'],
  ])('%p -> %s', (name, expected) => {
    expect(initialsFor(name as any)).toBe(expected);
  });
});
