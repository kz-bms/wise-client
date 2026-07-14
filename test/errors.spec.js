const {WiseError, toWiseError} = require('../lib/errors');

describe('WiseError', () => {
  it('exposes name, code, status, wiseErrors, message, cause', () => {
    const raw = {response: {status: 422}};
    const err = new WiseError({
      code: 'VALIDATION',
      status: 422,
      wiseErrors: [{code: 'X', message: 'bad'}],
      message: 'bad',
      cause: raw,
    });
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('WiseError');
    expect(err.code).toBe('VALIDATION');
    expect(err.status).toBe(422);
    expect(err.wiseErrors).toEqual([{code: 'X', message: 'bad'}]);
    expect(err.message).toBe('bad');
    expect(err.cause).toBe(raw);
  });

  it('defaults status to null and wiseErrors to []', () => {
    const err = new WiseError({code: 'UNKNOWN'});
    expect(err.status).toBeNull();
    expect(err.wiseErrors).toEqual([]);
  });
});

describe('toWiseError', () => {
  it('maps 422 to VALIDATION and preserves raw errors[]', () => {
    const axiosErr = {
      response: {
        status: 422,
        headers: {},
        data: {
          errors: [
            {code: 'INVALID_FIELD', message: 'sourceAmount is required', path: 'sourceAmount'},
          ],
        },
      },
      message: 'Request failed with status 422',
    };
    const err = toWiseError(axiosErr);
    expect(err).toBeInstanceOf(WiseError);
    expect(err.code).toBe('VALIDATION');
    expect(err.status).toBe(422);
    expect(err.wiseErrors).toEqual([
      {code: 'INVALID_FIELD', message: 'sourceAmount is required', path: 'sourceAmount'},
    ]);
    expect(err.message).toBe('sourceAmount is required');
    expect(err.cause).toBe(axiosErr);
  });

  it('maps 400 to VALIDATION', () => {
    const axiosErr = {response: {status: 400, headers: {}, data: {errors: []}}};
    expect(toWiseError(axiosErr).code).toBe('VALIDATION');
  });

  it('maps 429 to RATE_LIMITED', () => {
    const axiosErr = {response: {status: 429, headers: {}, data: {}}, message: 'rate limited'};
    const err = toWiseError(axiosErr);
    expect(err.code).toBe('RATE_LIMITED');
    expect(err.status).toBe(429);
  });

  it('maps 403 with x-2fa-approval header to SCA_REQUIRED', () => {
    const axiosErr = {
      response: {
        status: 403,
        headers: {'x-2fa-approval': 'token-abc'},
        data: {},
      },
    };
    const err = toWiseError(axiosErr);
    expect(err.code).toBe('SCA_REQUIRED');
    expect(err.status).toBe(403);
  });

  it('maps 403 WITHOUT x-2fa-approval to UNKNOWN (genuine 403)', () => {
    const axiosErr = {response: {status: 403, headers: {}, data: {}}};
    expect(toWiseError(axiosErr).code).toBe('UNKNOWN');
  });

  it('maps 409 with IDEMPOTENCY_CONFLICT to IDEMPOTENCY_CONFLICT', () => {
    const axiosErr = {
      response: {
        status: 409,
        headers: {},
        data: {errors: [{code: 'IDEMPOTENCY_CONFLICT', message: 'reused uuid'}]},
      },
    };
    const err = toWiseError(axiosErr);
    expect(err.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(err.wiseErrors[0].code).toBe('IDEMPOTENCY_CONFLICT');
  });

  it('maps 409 without IDEMPOTENCY_CONFLICT errors[] entry to UNKNOWN', () => {
    const axiosErr = {response: {status: 409, headers: {}, data: {errors: []}}};
    expect(toWiseError(axiosErr).code).toBe('UNKNOWN');
  });

  it('maps a network error (no response) to UNKNOWN and preserves cause', () => {
    const axiosErr = new Error('ECONNREFUSED');
    const err = toWiseError(axiosErr);
    expect(err.code).toBe('UNKNOWN');
    expect(err.status).toBeNull();
    expect(err.cause).toBe(axiosErr);
    expect(err.message).toBe('ECONNREFUSED');
  });

  it('is idempotent — wrapping a WiseError returns it as-is', () => {
    const wrapped = new WiseError({code: 'VALIDATION', status: 422});
    expect(toWiseError(wrapped)).toBe(wrapped);
  });
});