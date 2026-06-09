class WiseError extends Error {
  constructor({code, status, wiseErrors, message, cause}) {
    super(message || code);
    this.name = 'WiseError';
    this.code = code;
    this.status = status === undefined ? null : status;
    this.wiseErrors = wiseErrors || [];
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

function toWiseError(axiosError) {
  if (axiosError instanceof WiseError) {
    return axiosError;
  }

  const response = axiosError && axiosError.response;
  const status = response ? response.status : null;
  const headers = (response && response.headers) || {};
  const data = response && response.data;
  const wiseErrors = (data && Array.isArray(data.errors) ? data.errors : []);

  let code = 'UNKNOWN';
  if (status === 422 || status === 400) {
    code = 'VALIDATION';
  } else if (status === 429) {
    code = 'RATE_LIMITED';
  } else if (status === 403 && headers['x-2fa-approval']) {
    code = 'SCA_REQUIRED';
  } else if (
    status === 409 &&
    wiseErrors.some((e) => e && e.code === 'IDEMPOTENCY_CONFLICT')
  ) {
    code = 'IDEMPOTENCY_CONFLICT';
  }

  const message =
    (wiseErrors[0] && wiseErrors[0].message) ||
    (axiosError && axiosError.message) ||
    code;

  return new WiseError({
    code,
    status,
    wiseErrors,
    message,
    cause: axiosError,
  });
}

module.exports = {WiseError, toWiseError};