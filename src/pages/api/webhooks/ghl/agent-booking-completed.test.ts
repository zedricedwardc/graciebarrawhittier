import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getAppointment, getContact, handleBooking } = vi.hoisted(() => ({
  getAppointment: vi.fn(), getContact: vi.fn(), handleBooking: vi.fn(),
}));

vi.mock('../../../../lib/webhook-secrets', () => ({ verifyGhlWebhook: () => true }));
vi.mock('../../../../lib/ghl', () => ({ getAppointment, getContact, addContactTags: vi.fn() }));
vi.mock('../../../../lib/ghl-adapter', () => ({ handleBooking, exitNurtureWorkflows: vi.fn(), moveRevivalOppToBooked: vi.fn() }));
vi.mock('../../../../lib/ghl-opportunities', () => ({ findOpps: vi.fn() }));

import { POST } from './agent-booking-completed';

const call = async (extra: Record<string, unknown> = {}) => {
  const request = new Request('http://test.local', {
    method: 'POST',
    body: JSON.stringify({ appointment_id: 'a1', contact_id: 'c1', ...extra }),
  });
  return (await POST({ request } as never)).json();
};

describe('agent-booking-completed without an age', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    'Little Champions 2 trial — Sam Test (8)',
    'Adults Brazilian Jiu-Jitsu re-enroll — Sam Test (30)',
    'Juniors Jiu-Jitsu (rebook) — Sam Test',
  ])('skips the website booking "%s" without writing', async (title) => {
    getAppointment.mockResolvedValue({ id: 'a1', title });
    expect(await call()).toEqual({ ok: true, code: 'SKIPPED_WEBSITE_BOOKING' });
    expect(getContact).not.toHaveBeenCalled();
    expect(handleBooking).not.toHaveBeenCalled();
  });

  it.each(['Mia: Little Champions 1 intro', 'Intro class', undefined])(
    'still reports INVALID_AGE for "%s"',
    async (title) => {
      getAppointment.mockResolvedValue({ id: 'a1', title });
      expect((await call()).code).toBe('INVALID_AGE');
      expect(handleBooking).not.toHaveBeenCalled();
    },
  );

  it('still reports INVALID_AGE when the appointment cannot be read', async () => {
    getAppointment.mockRejectedValue(new Error('down'));
    expect((await call()).code).toBe('INVALID_AGE');
  });
});
