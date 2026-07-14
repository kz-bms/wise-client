const crypto = require('crypto');

const {makeHttpRequest, makeScaHttpRequest, signToken} = require('../lib/utils');
const {WiseError} = require('../lib/errors');

function rsaKeypair() {
  return crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {type: 'spki', format: 'pem'},
    privateKeyEncoding: {type: 'pkcs8', format: 'pem'},
  });
}

describe('makeHttpRequest', () => {
  it('returns response.data on success (with body)', async () => {
    const post = jest.fn().mockResolvedValue({data: {ok: true}});
    const result = await makeHttpRequest({
      body: {x: 1},
      httpMethod: post,
      url: '/foo',
    });
    expect(result).toEqual({ok: true});
    expect(post).toHaveBeenCalledWith('/foo', {x: 1});
  });

  it('returns response.data on success (no body)', async () => {
    const get = jest.fn().mockResolvedValue({data: [1, 2]});
    const result = await makeHttpRequest({httpMethod: get, url: '/bar'});
    expect(result).toEqual([1, 2]);
    expect(get).toHaveBeenCalledWith('/bar');
  });

  it('wraps an axios error as WiseError', async () => {
    const axiosErr = {
      response: {status: 422, headers: {}, data: {errors: [{code: 'X', message: 'oops'}]}},
    };
    const post = jest.fn().mockRejectedValue(axiosErr);
    await expect(
      makeHttpRequest({body: {}, httpMethod: post, url: '/foo'})
    ).rejects.toMatchObject({
      name: 'WiseError',
      code: 'VALIDATION',
      status: 422,
    });
  });
});

describe('makeScaHttpRequest', () => {
  it('returns response on happy path — no retry', async () => {
    const post = jest.fn().mockResolvedValue({data: {ok: true}});
    const createHttpClient = jest.fn();
    const result = await makeScaHttpRequest({
      buildRequest: () => ({body: {a: 1}, httpMethod: post, url: '/x'}),
      scaPrivateKey: 'unused',
      createHttpClient,
    });
    expect(result).toEqual({ok: true});
    expect(post).toHaveBeenCalledTimes(1);
    expect(createHttpClient).not.toHaveBeenCalled();
  });

  it('rethrows non-SCA errors without retry', async () => {
    const axiosErr = {response: {status: 422, headers: {}, data: {errors: []}}};
    const post = jest.fn().mockRejectedValue(axiosErr);
    const createHttpClient = jest.fn();
    await expect(
      makeScaHttpRequest({
        buildRequest: () => ({body: {}, httpMethod: post, url: '/x'}),
        scaPrivateKey: 'unused',
        createHttpClient,
      })
    ).rejects.toMatchObject({code: 'VALIDATION', status: 422});
    expect(post).toHaveBeenCalledTimes(1);
    expect(createHttpClient).not.toHaveBeenCalled();
  });

  it('on 403 with x-2fa-approval: signs token, swaps client, retries, returns retry response', async () => {
    const {privateKey} = rsaKeypair();
    const oneTimeToken = 'token-abc';
    const first = {
      response: {
        status: 403,
        headers: {'x-2fa-approval': oneTimeToken},
        data: {},
      },
    };

    let postCallCount = 0;
    const firstHttpMethod = jest.fn(() => {
      postCallCount += 1;
      return Promise.reject(first);
    });
    const secondHttpMethod = jest.fn().mockResolvedValue({data: {funded: true}});

    let activeHttpMethod = firstHttpMethod;
    const createHttpClient = jest.fn(({scaHeaders}) => {
      expect(scaHeaders['x-2fa-approval']).toBe(oneTimeToken);
      expect(typeof scaHeaders['X-Signature']).toBe('string');
      expect(scaHeaders['X-Signature'].length).toBeGreaterThan(0);
      activeHttpMethod = secondHttpMethod;
    });

    const result = await makeScaHttpRequest({
      buildRequest: () => ({
        body: {type: 'BALANCE'},
        httpMethod: activeHttpMethod,
        url: '/v3/payments',
      }),
      scaPrivateKey: privateKey,
      createHttpClient,
    });
    expect(result).toEqual({funded: true});
    expect(firstHttpMethod).toHaveBeenCalledTimes(1);
    expect(secondHttpMethod).toHaveBeenCalledTimes(1);
    expect(createHttpClient).toHaveBeenCalledTimes(1);
    expect(postCallCount).toBe(1);
  });

  it('on SCA challenge without scaPrivateKey: throws WiseError SCA_REQUIRED', async () => {
    const first = {
      response: {
        status: 403,
        headers: {'x-2fa-approval': 'token-abc'},
        data: {},
      },
    };
    const post = jest.fn().mockRejectedValue(first);
    const createHttpClient = jest.fn();
    await expect(
      makeScaHttpRequest({
        buildRequest: () => ({body: {}, httpMethod: post, url: '/x'}),
        scaPrivateKey: null,
        createHttpClient,
      })
    ).rejects.toMatchObject({
      name: 'WiseError',
      code: 'SCA_REQUIRED',
      status: 403,
      message: 'SCA private key is needed to perform this operation',
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(createHttpClient).not.toHaveBeenCalled();
  });

  it('on 403 WITHOUT x-2fa-approval: throws genuine 403 (not SCA), no retry', async () => {
    const first = {response: {status: 403, headers: {}, data: {}}};
    const post = jest.fn().mockRejectedValue(first);
    const createHttpClient = jest.fn();
    await expect(
      makeScaHttpRequest({
        buildRequest: () => ({body: {}, httpMethod: post, url: '/x'}),
        scaPrivateKey: 'unused',
        createHttpClient,
      })
    ).rejects.toMatchObject({code: 'UNKNOWN', status: 403});
    expect(post).toHaveBeenCalledTimes(1);
    expect(createHttpClient).not.toHaveBeenCalled();
  });
});

describe('signToken', () => {
  it('produces a base64 signature verifiable with the matching public key', () => {
    const {publicKey, privateKey} = rsaKeypair();
    const token = 'one-time-approval-token';
    const signature = signToken({key: privateKey, token});
    const verify = crypto.createVerify('SHA256');
    verify.write(token);
    verify.end();
    expect(verify.verify(publicKey, signature, 'base64')).toBe(true);
  });
});