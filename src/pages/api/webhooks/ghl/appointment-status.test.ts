import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getAppointment, handleAppointmentStatusChange } = vi.hoisted(() => ({
  getAppointment: vi.fn(), handleAppointmentStatusChange: vi.fn(),
}));

vi.mock('../../../../lib/webhook-secrets', () => ({ verifyGhlWebhook: () => true }));
vi.mock('../../../../lib/ghl', () => ({ getAppointment }));
vi.mock('../../../../lib/ghl-adapter', () => ({ handleAppointmentStatusChange }));

import { POST } from './appointment-status';

let n = 0;
const call = async (extra: Record<string, unknown> = {}) => {
  const request = new Request('http://test.local', {
    method: 'POST',
    body: JSON.stringify({ appointment_id: `a${++n}`, contact_id: 'c1', status: '{{appointment.status}}', ...extra }),
  });
  const res = await POST({ request } as never);
  return { status: res.status, body: await res.json() };
};

describe('appointment-status when the workflow sends no status', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    handleAppointmentStatusChange.mockResolvedValue({ outcome: 'unmatched' });
  });

  it.each(['showed', 'noshow', 'cancelled', 'invalid'])('reads "%s" from the appointment and handles it', async (s) => {
    getAppointment.mockResolvedValue({ appointmentStatus: s });
    expect((await call()).body.ok).toBe(true);
    expect(handleAppointmentStatusChange).toHaveBeenCalledWith(expect.objectContaining({ status: s }));
  });

  it.each(['confirmed', 'new'])('does nothing for "%s"', async (s) => {
    getAppointment.mockResolvedValue({ appointmentStatus: s });
    expect((await call()).body).toEqual({ ok: true, code: 'NO_OP' });
    expect(handleAppointmentStatusChange).not.toHaveBeenCalled();
  });

  it.each([
    ['the read fails', () => getAppointment.mockRejectedValue(new Error('down'))],
    ['the appointment is missing', () => getAppointment.mockResolvedValue(null)],
  ])('does nothing and answers 200 when %s', async (_, arrange) => {
    arrange();
    const r = await call();
    expect(r.status).toBe(200);
    expect(r.body.code).toBe('INVALID_INPUT');
    expect(handleAppointmentStatusChange).not.toHaveBeenCalled();
  });

  it('keeps a status the workflow did send, without reading', async () => {
    await call({ customData: { status: 'showed' } });
    expect(getAppointment).not.toHaveBeenCalled();
    expect(handleAppointmentStatusChange).toHaveBeenCalledWith(expect.objectContaining({ status: 'showed' }));
  });
});
