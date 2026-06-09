const crypto = require('crypto');

const {WiseError, toWiseError} = require('./errors');

exports.makeHttpRequest = makeHttpRequest;
exports.makeScaHttpRequest = makeScaHttpRequest;
exports.signToken = signToken;

async function makeHttpRequest({body, httpMethod, url}) {
  let response;
  try {
    if (body) {
      response = await httpMethod(url, body);
    } else {
      response = await httpMethod(url);
    }
  } catch (err) {
    throw toWiseError(err);
  }
  return response.data;
}

async function makeScaHttpRequest({buildRequest, scaPrivateKey, createHttpClient}) {
  try {
    return await makeHttpRequest(buildRequest());
  } catch (err) {
    if (err.code !== 'SCA_REQUIRED') {
      throw err;
    }
    if (!scaPrivateKey) {
      throw new WiseError({
        code: 'SCA_REQUIRED',
        status: 403,
        wiseErrors: err.wiseErrors,
        message: 'SCA private key is needed to perform this operation',
        cause: err.cause,
      });
    }
    const oneTimeToken = err.cause.response.headers['x-2fa-approval'];
    const signature = signToken({key: scaPrivateKey, token: oneTimeToken});
    createHttpClient({
      scaHeaders: {
        'x-2fa-approval': oneTimeToken,
        'X-Signature': signature,
      },
    });
    return await makeHttpRequest(buildRequest());
  }
}

function signToken({key, token}) {
  const sign = crypto.createSign('SHA256');
  sign.write(token);
  sign.end();
  return sign.sign(key, 'base64');
}
