import { describe, expect, it } from 'vitest';
import { appTitle } from './appInfo';

describe('appInfo', () => {
  it('has the app title', () => {
    expect(appTitle).toBe('Juggle Targets');
  });
});
