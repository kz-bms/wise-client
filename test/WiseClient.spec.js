const fs = require('fs');
require('dotenv').config();

const testif = (condition) => (condition ? test : test.skip);
const WiseClient = require('../lib/WiseClient');

describe('WiseClient Class', () => {
  describe('config object', () => {
    it('should not accept an empty config', () => {
      const configUndefined = () => {
        // eslint-disable-next-line no-new
        new WiseClient();
      };
      expect(configUndefined).toThrow(/options must be an object/);
    });
    it('should only accept an object', () => {
      const configAsString = () => {
        // eslint-disable-next-line no-new
        new WiseClient('options');
      };
      expect(configAsString).toThrow(/options must be an object/);
    });

    it('should not accept that axios is not passed', () => {
      const configAsString = () => {
        // eslint-disable-next-line no-new
        new WiseClient({});
      };
      expect(configAsString).toThrow(/deps must be defined in options/);
    });

    it('should not accept that axios is not passed', () => {
      const configAsString = () => {
        // eslint-disable-next-line no-unused-vars
        const wiseClient = new WiseClient({deps: {}});
      };
      expect(configAsString).toThrow(
        /axios dependency must be injected via deps object/
      );
    });

    it('should not accept that apiTokenKey and sandboxApiTokenKey are both empty', () => {
      const configAsString = () => {
        // eslint-disable-next-line no-unused-vars
        const wiseClient = new WiseClient({deps: {axios: {}}});
      };
      expect(configAsString).toThrow(
        /apiTokenKey or sandboxApiTokenKey must be defined in options object/
      );
    });

    it('should set isSandbox to true when sandboxApiTokenKey is set', () => {
      const axiosStub = {
        create: () => {
          return {};
        },
      };
      const spyCreate = jest.spyOn(axiosStub, 'create');
      const wiseClient = new WiseClient({
        deps: {axios: axiosStub},
        sandboxApiTokenKey: 'sandboxApiTokenKey',
      });
      expect(spyCreate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer sandboxApiTokenKey',
          }),
        })
      );
      expect(wiseClient.isSandbox).toBe(true);
      expect(wiseClient.apiTokenKey).toBe('sandboxApiTokenKey');
    });

    it('should set isSandbox to false when apiTokenKey is set', () => {
      const axiosStub = {
        create: () => {
          return {};
        },
      };
      const spyCreate = jest.spyOn(axiosStub, 'create');
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyCreate).toHaveBeenLastCalledWith(
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer apiTokenKey',
          }),
        })
      );
      expect(wiseClient.isSandbox).toBe(false);
      expect(wiseClient.apiTokenKey).toBe('apiTokenKey');
    });
  });

  describe('Quotes', () => {
    test('createQuoteV2 should make a POST request with the right parameters', async () => {
      const createStub = {
        post: (url, data) => {
          return {};
        },
      };
      const spyPost = jest.spyOn(createStub, 'post');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyPost).toHaveBeenCalledTimes(0);
      await wiseClient.createQuoteV2({
        sourceCurrency: 'EUR',
        targetCurrency: 'USD',
        sourceAmount: 100,
        targetAmount: null,
        profileId: 123456,
        payOut: null,
        preferredPayIn: null,
      });
      expect(spyPost).toHaveBeenCalledTimes(1);
      expect(spyPost).toHaveBeenLastCalledWith('/v2/quotes', {
        sourceCurrency: 'EUR',
        targetCurrency: 'USD',
        sourceAmount: 100,
        targetAmount: null,
        profile: 123456,
        payOut: null,
        preferredPayIn: null,
      });
    });

    test('createQuoteV3 should make a POST request with the right parameters', async () => {
      const createStub = {
        post: (url) => {
          return {};
        },
      };
      const spyGet = jest.spyOn(createStub, 'post');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyGet).toHaveBeenCalledTimes(0);
      const profileId = 123456;
      await wiseClient.createQuoteV3({
        idempotenceUuid: '11111111-1111-1111-1111-111111111111',
        sourceCurrency: 'EUR',
        targetCurrency: 'USD',
        sourceAmount: 100,
        targetAmount: null,
        profileId,
        payOut: null,
        preferredPayIn: null,
      });
      expect(spyGet).toHaveBeenCalledTimes(1);
      expect(spyGet).toHaveBeenLastCalledWith(
        `/v3/profiles/${profileId}/quotes`,
        {
          sourceCurrency: 'EUR',
          targetCurrency: 'USD',
          sourceAmount: 100,
          targetAmount: null,
          payOut: null,
          preferredPayIn: null,
        }
      );
    });
  });

  describe('Account requirements (quote-scoped)', () => {
    test('getAccountRequirementsForQuote builds the right GET URL with refreshRequirementsOnChange=true', async () => {
      const eurFixture = require('./fixtures/requirements-usd-EUR.json');
      const createStub = {
        get: jest.fn().mockResolvedValue({data: eurFixture}),
      };
      const axiosStub = {create: () => createStub};
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      const result = await wiseClient.getAccountRequirementsForQuote({
        quoteId: 'bbe6967a-dd97-4381-8378-90a3ff3fe220',
      });
      expect(createStub.get).toHaveBeenCalledWith(
        '/v1/quotes/bbe6967a-dd97-4381-8378-90a3ff3fe220/account-requirements?refreshRequirementsOnChange=true'
      );
      expect(result).toBe(eurFixture);
      expect(result.map((r) => r.type)).toEqual(['iban', 'swift_code', 'email']);
    });

    test('refreshAccountRequirementsForQuote sends details body to POST URL', async () => {
      const gbpFixture = require('./fixtures/requirements-usd-GBP.json');
      const createStub = {
        post: jest.fn().mockResolvedValue({data: gbpFixture}),
      };
      const axiosStub = {create: () => createStub};
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      const details = {legalType: 'PRIVATE', sortCode: '231470'};
      const result = await wiseClient.refreshAccountRequirementsForQuote({
        quoteId: '2db72329-fedb-423b-9642-32cd34240ab2',
        details,
      });
      expect(createStub.post).toHaveBeenCalledWith(
        '/v1/quotes/2db72329-fedb-423b-9642-32cd34240ab2/account-requirements',
        {details}
      );
      expect(result.map((r) => r.type)).toEqual([
        'sort_code',
        'iban',
        'swift_code',
        'email',
      ]);
    });

    test('USD->USD fixture surfaces ACH (aba) — the case the recipient-first approach missed', () => {
      const usdFixture = require('./fixtures/requirements-usd-USD.json');
      const types = usdFixture.map((r) => r.type);
      expect(types).toContain('aba');
      expect(types).toContain('swift_code');
    });

    test('getAccountRequirementsForQuote wraps 4xx as WiseError', async () => {
      const axiosErr = {
        response: {
          status: 404,
          headers: {},
          data: {errors: [{code: 'QUOTE_NOT_FOUND', message: 'Quote not found'}]},
        },
      };
      const createStub = {get: jest.fn().mockRejectedValue(axiosErr)};
      const axiosStub = {create: () => createStub};
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      await expect(
        wiseClient.getAccountRequirementsForQuote({quoteId: 'nope'})
      ).rejects.toMatchObject({
        name: 'WiseError',
        code: 'UNKNOWN',
        status: 404,
        wiseErrors: [{code: 'QUOTE_NOT_FOUND', message: 'Quote not found'}],
      });
    });

    test('refreshAccountRequirementsForQuote wraps 422 as VALIDATION', async () => {
      const axiosErr = {
        response: {
          status: 422,
          headers: {},
          data: {errors: [{code: 'INVALID_FIELD', message: 'details.legalType required'}]},
        },
      };
      const createStub = {post: jest.fn().mockRejectedValue(axiosErr)};
      const axiosStub = {create: () => createStub};
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      await expect(
        wiseClient.refreshAccountRequirementsForQuote({
          quoteId: 'abc',
          details: {},
        })
      ).rejects.toMatchObject({code: 'VALIDATION', status: 422});
    });
  });

  describe('Recipient accounts', () => {
    test('createRecipientAccountV1 should make a POST request with the right parameters', async () => {
      const createStub = {
        post: (url, data) => {
          return {};
        },
      };
      const spyPost = jest.spyOn(createStub, 'post');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyPost).toHaveBeenCalledTimes(0);
      await wiseClient.createRecipientAccountV1({
        idempotenceUuid: '22222222-2222-2222-2222-222222222222',
        currency: 'EUR',
        type: 'email',
      });
      expect(spyPost).toHaveBeenCalledTimes(1);
      expect(spyPost).toHaveBeenLastCalledWith('/v1/accounts', {
        currency: 'EUR',
        type: 'email',
      });
    });

    test('deleteRecipientAccountV1 should make a DELETE request with the right parameters', async () => {
      const createStub = {
        delete: (url, data) => {
          return {};
        },
      };
      const spyDelete = jest.spyOn(createStub, 'delete');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyDelete).toHaveBeenCalledTimes(0);
      await wiseClient.deleteRecipientAccountV1({accountId: '987654'});
      expect(spyDelete).toHaveBeenCalledTimes(1);
      expect(spyDelete).toHaveBeenLastCalledWith('/v1/accounts/987654');
    });

    test('getRecipientAccountsV1 should make a GET request with the right parameters', async () => {
      const createStub = {
        get: (url) => {
          return {};
        },
      };
      const spyGet = jest.spyOn(createStub, 'get');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyGet).toHaveBeenCalledTimes(0);
      await wiseClient.getRecipientAccountsV1({
        currency: 'EUR',
        profileId: 1234567,
      });
      expect(spyGet).toHaveBeenCalledTimes(1);
      expect(spyGet).toHaveBeenLastCalledWith(
        '/v1/accounts?profile=1234567&currency=EUR'
      );
    });
  });

  describe('Transfers', () => {
    test('createTransferV1 should make a POST request with the right parameters', async () => {
      const createStub = {
        post: (url, data) => {
          return {};
        },
      };
      const spyPost = jest.spyOn(createStub, 'post');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyPost).toHaveBeenCalledTimes(0);
      await wiseClient.createTransferV1({
        idempotenceUuid: '33333333-3333-3333-3333-333333333333',
        sourceAccountId: 11111111,
        targetAccountId: 22222222,
        quoteUuid: '11144c35-9fe8-4c32-b7fd-d05c2a7734bf',
        customerTransactionId:
          'unique-identifier-generated-for-the-transfer-attempt',
        details: {
          reference: 'to my friend',
        },
      });
      expect(spyPost).toHaveBeenCalledTimes(1);
      expect(spyPost).toHaveBeenLastCalledWith('/v1/transfers', {
        sourceAccount: 11111111,
        targetAccount: 22222222,
        quoteUuid: '11144c35-9fe8-4c32-b7fd-d05c2a7734bf',
        customerTransactionId:
          'unique-identifier-generated-for-the-transfer-attempt',
        details: {
          reference: 'to my friend',
        },
      });
    });

    test('cancelTransferV1 should make a PUT request with the right parameters', async () => {
      const createStub = {
        put: (url, data) => {
          return {};
        },
      };
      const spyPut = jest.spyOn(createStub, 'put');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyPut).toHaveBeenCalledTimes(0);
      await wiseClient.cancelTransferV1({transferId: '987654'});
      expect(spyPut).toHaveBeenCalledTimes(1);
      expect(spyPut).toHaveBeenLastCalledWith('/v1/transfers/987654/cancel');
    });

    test('fundTransferV3 should make a POST request with the right parameters', async () => {
      const createStub = {
        post: (url, data) => {
          return {};
        },
      };
      const spyPost = jest.spyOn(createStub, 'post');
      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });

      await wiseClient.fundTransferV3({
        profileId: 1234567,
        transferId: 7657656,
        type: 'BALANCE',
      });
      expect(spyPost).toHaveBeenLastCalledWith(
        '/v3/profiles/1234567/transfers/7657656/payments',
        {
          type: 'BALANCE',
        }
      );
    });

    testif(process.env.WISE_API_SCA_PRIVATE_KEY_FILEPATH)(
      'fundTransferV3 should sign strong customer authentication token when response status is 403',
      async () => {
        const createStub = {
          post: (url, data) => {
            if (typeof this.counter == 'undefined') {
              this.counter = 0;
            }
            this.counter += 1;
            if (this.counter === 1) {
              // at first call throw a 403 error with filled headers
              const errorObject = {
                response: {
                  status: 403,
                  headers: {
                    'x-2fa-approval-result': 'REJECTED',
                    'x-2fa-approval': 'be2f6579-9426-480b-9cb7-d8f1116cc8b9',
                  },
                },
              };
              throw errorObject;
            }
            // at second call just return
            return {};
          },
        };
        const spyPost = jest.spyOn(createStub, 'post');
        const axiosStub = {
          // eslint-disable-next-line require-await
          create: () => {
            return createStub;
          },
        };
        const spyCreate = jest.spyOn(axiosStub, 'create');
        const wiseOptions = {
          apiTokenKey: 'apiTokenKey',
          deps: {axios: axiosStub},
        };
        wiseOptions.scaPrivateKey = fs.readFileSync(
          process.env.WISE_API_SCA_PRIVATE_KEY_FILEPATH,
          'utf8'
        );
        const wiseClient = new WiseClient(wiseOptions);
        expect(spyCreate).toHaveBeenCalledTimes(1);

        await wiseClient.fundTransferV3({
          profileId: 1234567,
          transferId: 7657656,
          type: 'BALANCE',
        });

        expect(spyPost).toHaveBeenLastCalledWith(
          '/v3/profiles/1234567/transfers/7657656/payments',
          {
            type: 'BALANCE',
          }
        );
        expect(spyCreate).toHaveBeenCalledTimes(2);
        expect(spyCreate).toHaveBeenLastCalledWith(
          expect.objectContaining({
            headers: expect.objectContaining({
              'x-2fa-approval': 'be2f6579-9426-480b-9cb7-d8f1116cc8b9',
            }),
          })
        );
      }
    );
  });

  describe('Idempotency enforcement', () => {
    function buildClient() {
      const createStub = {
        post: jest.fn().mockResolvedValue({data: {}}),
        patch: jest.fn().mockResolvedValue({data: {}}),
      };
      const axiosStub = {create: jest.fn().mockReturnValue(createStub)};
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      return {wiseClient, createStub, axiosStub};
    }

    test.each([
      ['convertCurrenciesV2', (c) => c.convertCurrenciesV2({profileId: 1, quoteId: 'q'})],
      ['createQuoteV3', (c) => c.createQuoteV3({profileId: 1})],
      ['updateQuoteV3', (c) => c.updateQuoteV3({profileId: 1, id: 'q'})],
      ['createRecipientAccountV1', (c) => c.createRecipientAccountV1({currency: 'EUR'})],
      ['createTransferV1', (c) =>
        c.createTransferV1({quoteUuid: 'q', customerTransactionId: 'ctx'}),
      ],
    ])(
      '%s throws IDEMPOTENCY_REQUIRED when idempotenceUuid is missing',
      (name, call) => {
        const {wiseClient} = buildClient();
        let thrown;
        try {
          call(wiseClient);
        } catch (e) {
          thrown = e;
        }
        expect(thrown).toBeInstanceOf(Error);
        expect(thrown).toMatchObject({
          name: 'WiseError',
          code: 'IDEMPOTENCY_REQUIRED',
        });
      }
    );

    test('createTransferV1 throws IDEMPOTENCY_REQUIRED when customerTransactionId is missing', () => {
      const {wiseClient} = buildClient();
      expect(() =>
        wiseClient.createTransferV1({
          idempotenceUuid: 'uuid-here',
          quoteUuid: 'q',
          sourceAccountId: 1,
          targetAccountId: 2,
          details: {},
        })
      ).toThrow(/customerTransactionId/);
    });

    test.each([
      ['convertCurrenciesV2', (c, uuid) =>
        c.convertCurrenciesV2({idempotenceUuid: uuid, profileId: 1, quoteId: 'q'}),
      ],
      ['createQuoteV3', (c, uuid) => c.createQuoteV3({idempotenceUuid: uuid, profileId: 1})],
      ['updateQuoteV3', (c, uuid) =>
        c.updateQuoteV3({idempotenceUuid: uuid, profileId: 1, id: 'q'}),
      ],
      ['createRecipientAccountV1', (c, uuid) =>
        c.createRecipientAccountV1({idempotenceUuid: uuid, currency: 'EUR'}),
      ],
      ['createTransferV1', (c, uuid) =>
        c.createTransferV1({
          idempotenceUuid: uuid,
          customerTransactionId: 'ctx',
          quoteUuid: 'q',
          sourceAccountId: 1,
          targetAccountId: 2,
          details: {},
        }),
      ],
    ])(
      '%s plumbs X-Idempotence-Uuid header onto the http client',
      async (name, call) => {
        const {wiseClient, axiosStub} = buildClient();
        const uuid = `${name}-uuid`;
        await call(wiseClient, uuid);
        expect(axiosStub.create).toHaveBeenLastCalledWith(
          expect.objectContaining({
            headers: expect.objectContaining({
              'X-Idempotence-Uuid': uuid,
            }),
          })
        );
      }
    );
  });

  describe('User profiles', () => {
    it('getProfilesV2 should make a GET request with the right parameters', () => {
      const createStub = {
        get: (url) => {
          return {};
        },
      };
      const spyGet = jest.spyOn(createStub, 'get');

      const axiosStub = {
        // eslint-disable-next-line require-await
        create: () => {
          return createStub;
        },
      };
      const wiseClient = new WiseClient({
        apiTokenKey: 'apiTokenKey',
        deps: {axios: axiosStub},
      });
      expect(spyGet).toHaveBeenCalledTimes(0);
      wiseClient.getProfilesV2();
      expect(spyGet).toHaveBeenCalledTimes(1);
      expect(spyGet).toHaveBeenLastCalledWith('/v2/profiles');
    });
  });
});
