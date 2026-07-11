const { makeHttpRequest, makeScaHttpRequest } = require('./utils');
const { WiseError } = require('./errors');

function requireIdempotency(uuid, methodName) {
  if (!uuid) {
    throw new WiseError({
      code: 'IDEMPOTENCY_REQUIRED',
      message: `${methodName} requires idempotenceUuid`,
    });
  }
}

// api.wise.com is the canonical host since the TransferWise rebrand; the old
// domain still resolves but the sandbox equivalent was already decommissioned.
const WISE_PROD_HOST = 'https://api.wise.com';
// Wise migrated the sandbox off transferwise.tech in 2026; the old host
// rejects every token with invalid_token.
const WISE_SANDBOX_HOST = 'https://api.wise-sandbox.com';

class WiseClient {
  constructor(options) {
    if (!options || typeof options !== 'object') {
      throw new Error('constuctor options must be an object');
    }
    if (!options.deps) {
      throw new Error('deps must be defined in options');
    }
    this.deps = options.deps || {};
    if (!this.deps.axios) {
      throw new Error('axios dependency must be injected via deps object');
    }
    if (!options.apiTokenKey && !options.sandboxApiTokenKey) {
      throw new Error(
        'apiTokenKey or sandboxApiTokenKey must be defined in options object'
      );
    }
    this.scaPrivateKey = options.scaPrivateKey;
    this.apiTokenKey = options.apiTokenKey;
    // Wise localizes field labels, titles and validation messages via
    // Accept-Language (e.g. 'fr'). Defaults to English when unset.
    this.language = options.language;
    this.baseURL = WISE_PROD_HOST;
    this.isSandbox = false;
    if (options.sandboxApiTokenKey) {
      this.apiTokenKey = options.sandboxApiTokenKey;
      this.baseURL = WISE_SANDBOX_HOST;
      this.isSandbox = true;
    }
    this.createHttpClient({});
  }

  createHttpClient({ idempotenceUuid, scaHeaders }) {
    const axiosCreateOptions = {
      baseURL: this.baseURL,
      headers: {
        Authorization: `Bearer ${this.apiTokenKey}`,
        'Content-Type': 'application/json',
        'cache-control': 'no-cache',
      },
      timeout: 25000,
    };
    if (this.language) {
      axiosCreateOptions.headers['Accept-Language'] = this.language;
    }
    if (idempotenceUuid) {
      axiosCreateOptions.headers['X-Idempotence-Uuid'] = idempotenceUuid;
    }
    if (scaHeaders) {
      for (const entry of Object.entries(scaHeaders)) {
        axiosCreateOptions.headers[entry[0]] = entry[1];
      }
    }
    this.httpClient = this.deps.axios.create(axiosCreateOptions);
  }

  // Exchange Rates
  getExchangeRatesV1({ baseCurrency, from, group, targetCurrency, time, to }) {
    const path = '/v1/rates';
    let urlParams = '?';
    if (baseCurrency) {
      urlParams += `baseCurrency=${baseCurrency}&`;
    }
    if (from) {
      urlParams += `from=${from}&`;
    }
    if (group) {
      urlParams += `group=${group}&`;
    }
    if (targetCurrency) {
      urlParams += `targetCurrency=${targetCurrency}&`;
    }
    if (time) {
      urlParams += `time=${time}&`;
    }
    if (to) {
      urlParams += `to=${to}&`;
    }
    urlParams = urlParams.substring(0, urlParams.length - 1);
    return makeHttpRequest({
      httpMethod: this.httpClient.get,
      url: `${path}${urlParams}`,
    });
  }

  // Multi-Currency Account
  convertCurrenciesV2({ idempotenceUuid, profileId, quoteId }) {
    requireIdempotency(idempotenceUuid, 'convertCurrenciesV2');
    this.createHttpClient({ idempotenceUuid });
    return makeHttpRequest({
      body: {
        quoteId,
      },
      httpMethod: this.httpClient.post,
      url: `/v2/profiles/${profileId}/balance-movements`,
    });
  }

  getBalancesV3({ profileId, types = ['SAVINGS', 'STANDARD'] }) {
    return makeHttpRequest({
      httpMethod: this.httpClient.get,
      url: `/v3/profiles/${profileId}/balances?types=${types.toString()}`,
    });
  }

  // Quotes
  createQuoteV2({
    payOut,
    preferredPayIn,
    profileId,
    sourceAmount,
    sourceCurrency,
    targetAmount,
    targetCurrency,
  }) {
    return makeHttpRequest({
      body: {
        payOut,
        preferredPayIn,
        profile: profileId,
        sourceAmount,
        sourceCurrency,
        targetAmount,
        targetCurrency,
      },
      httpMethod: this.httpClient.post,
      url: '/v2/quotes',
    });
  }

  createQuoteV3({
    idempotenceUuid,
    payOut,
    preferredPayIn,
    profileId,
    sourceAmount,
    sourceCurrency,
    targetAmount,
    targetCurrency,
  }) {
    requireIdempotency(idempotenceUuid, 'createQuoteV3');
    this.createHttpClient({ idempotenceUuid });
    return makeHttpRequest({
      body: {
        payOut,
        preferredPayIn,
        sourceAmount,
        sourceCurrency,
        targetAmount,
        targetCurrency,
      },
      httpMethod: this.httpClient.post,
      url: `/v3/profiles/${profileId}/quotes`,
    });
  }

  //Update Quote

  updateQuoteV3({
    id,
    idempotenceUuid,
    sourceAmount,
    targetAmount,
    targetAccount,
    profileId,
    sourceCurrency,
    targetCurrency,
    payOut,
  }) {
    requireIdempotency(idempotenceUuid, 'updateQuoteV3');
    this.createHttpClient({ idempotenceUuid });
    return makeHttpRequest({
      body: {
        sourceAmount,
        targetAccount,
        sourceCurrency,
        targetCurrency,
        targetAmount,
        payOut,
      },
      httpMethod: this.httpClient.patch,
      url: `/v3/profiles/${profileId}/quotes/${id}`,
    });
  }

  // Account Requirements (quote-scoped) — Wise's recommended quote-first flow
  getAccountRequirementsForQuote({ quoteId }) {
    return makeHttpRequest({
      httpMethod: this.httpClient.get,
      url: `/v1/quotes/${quoteId}/account-requirements?refreshRequirementsOnChange=true`,
    });
  }

  refreshAccountRequirementsForQuote({ quoteId, details }) {
    return makeHttpRequest({
      body: { details },
      httpMethod: this.httpClient.post,
      url: `/v1/quotes/${quoteId}/account-requirements`,
    });
  }

  // Recipient Accounts
  createRecipientAccountV1({
    accountHolderName,
    country,
    currency,
    details,
    idempotenceUuid,
    ownedByCustomer,
    profileId,
    type,
  }) {
    requireIdempotency(idempotenceUuid, 'createRecipientAccountV1');
    this.createHttpClient({ idempotenceUuid });
    return makeHttpRequest({
      body: {
        accountHolderName,
        currency,
        details,
        ownedByCustomer,
        profile: profileId,
        type,
        country,
      },
      httpMethod: this.httpClient.post,
      url: '/v1/accounts',
    });
  }

  deleteRecipientAccountV1({ accountId }) {
    return makeHttpRequest({
      httpMethod: this.httpClient.delete,
      url: `/v1/accounts/${accountId}`,
    });
  }

  getRecipientAccountsV1({ currency, profileId }) {
    return makeHttpRequest({
      httpMethod: this.httpClient.get,
      url: `/v1/accounts?profile=${profileId}&currency=${currency}`,
    });
  }

  // Transfers
  createTransferV1({
    customerTransactionId,
    details,
    idempotenceUuid,
    quoteUuid,
    sourceAccountId,
    targetAccountId,
  }) {
    requireIdempotency(idempotenceUuid, 'createTransferV1');
    if (!customerTransactionId) {
      throw new WiseError({
        code: 'IDEMPOTENCY_REQUIRED',
        message: 'createTransferV1 requires customerTransactionId',
      });
    }
    this.createHttpClient({ idempotenceUuid });
    return makeHttpRequest({
      body: {
        sourceAccount: sourceAccountId,
        targetAccount: targetAccountId,
        quoteUuid,
        customerTransactionId,
        details,
      },
      httpMethod: this.httpClient.post,
      url: '/v1/transfers',
    });
  }

  getTransferV1({ transferId }) {
    return makeHttpRequest({
      httpMethod: this.httpClient.get,
      url: `/v1/transfers/${transferId}`,
    });
  }

  cancelTransferV1({ transferId }) {
    return makeHttpRequest({
      httpMethod: this.httpClient.put,
      url: `/v1/transfers/${transferId}/cancel`,
    });
  }

  fundTransferV3({ profileId, transferId, type }) {
    return makeScaHttpRequest({
      buildRequest: () => ({
        body: { type },
        httpMethod: this.httpClient.post,
        url: `/v3/profiles/${profileId}/transfers/${transferId}/payments`,
      }),
      scaPrivateKey: this.scaPrivateKey,
      createHttpClient: (opts) => this.createHttpClient(opts),
    });
  }

  // User Profiles
  getProfilesV2() {
    return makeHttpRequest({
      httpMethod: this.httpClient.get,
      url: '/v2/profiles',
    });
  }
}

module.exports = WiseClient;
