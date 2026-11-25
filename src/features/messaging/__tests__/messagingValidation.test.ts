import { validateMessageContent } from '../types/messaging';
describe('validateMessageContent', () => {
  it('accepts a normal message', () => expect(validateMessageContent('Hello owner')).toBeNull());
  it('rejects empty content', () => expect(validateMessageContent('')).toBe('Message cannot be empty'));
  it('rejects whitespace-only content', () => expect(validateMessageContent('   \n')).toBe('Message cannot be empty'));
  it('rejects content longer than 5000 characters', () => expect(validateMessageContent('x'.repeat(5001))).toBe('Message must be 5000 characters or fewer'));
  it('accepts exactly 5000 characters', () => expect(validateMessageContent('x'.repeat(5000))).toBeNull());
});
