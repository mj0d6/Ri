import test from 'node:test';
import assert from 'node:assert/strict';
import { authenticateCronRequest } from './cron-auth';

test('authenticateCronRequest rejects when CRON_SECRET is unset', async () => {
  const prev = process.env['CRON_SECRET'];
  delete process.env['CRON_SECRET'];
  try {
    const res = await authenticateCronRequest(
      new Request('http://localhost/api/public/email-dispatch', {
        method: 'POST',
        headers: { Authorization: 'Bearer test-secret' },
      }),
    );
    assert.equal(res?.status, 500);
  } finally {
    if (prev !== undefined) process.env['CRON_SECRET'] = prev;
  }
});

test('authenticateCronRequest validates independent CRON_SECRET Bearer token', async () => {
  const prev = process.env['CRON_SECRET'];
  process.env['CRON_SECRET'] = 'independent-cron-secret-value';
  try {
    const unauthorized = await authenticateCronRequest(
      new Request('http://localhost/api/public/email-dispatch', {
        method: 'POST',
        headers: { Authorization: 'Bearer wrong-secret' },
      }),
    );
    assert.equal(unauthorized?.status, 401);

    const authorized = await authenticateCronRequest(
      new Request('http://localhost/api/public/email-dispatch', {
        method: 'POST',
        headers: { Authorization: 'Bearer independent-cron-secret-value' },
      }),
    );
    assert.equal(authorized, null);
  } finally {
    if (prev === undefined) delete process.env['CRON_SECRET'];
    else process.env['CRON_SECRET'] = prev;
  }
});
