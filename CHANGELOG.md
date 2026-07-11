# CHANGELOG

## 3.2.1 - 2026-07-11

### Changed

- Production host `api.transferwise.com` → `https://api.wise.com` (canonical post-rebrand host; verified equivalent, avoids the legacy-domain decommissioning that already killed the old sandbox host).

## 3.2.0 - 2026-07-11

### Added

- `language` constructor option — sets `Accept-Language` on every request so Wise returns localized field labels, requirement titles and validation messages (e.g. `fr`). Unset = English.

## 3.1.0 - 2026-07-10

### Security

- axios `^0.24.0` → `^1.18.1` (SSRF/credential-leak advisories GHSA-jr5f-v2jv-69x6, GHSA-3g43-6gmg-66jw and follow-redirects header-leak advisories all resolved; follow-redirects now 1.16.0). No API changes — error normalization already flows through `toWiseError`.
- Removed unused `uuid` dependency (GHSA-w5hq-g745-h8pq); idempotency UUIDs are caller-supplied since 3.0.0.

## 3.0.1 - 2026-07-10

### Fixed

- Sandbox host updated to `https://api.wise-sandbox.com` — Wise decommissioned `api.sandbox.transferwise.tech`, which now rejects every token with `invalid_token`.

## 3.0.0 - 2026-06-09

### Breaking

- `X-Idempotence-Uuid` is now required on `createQuoteV3`, `updateQuoteV3`, `createRecipientAccountV1`, `createTransferV1`, and `convertCurrenciesV2`. Callers that previously relied on auto-generated UUIDs (or omitted the header entirely) will throw `WiseError({code:'IDEMPOTENCY_REQUIRED'})`.
- `createTransferV1` no longer auto-generates `customerTransactionId`. It is now required from the caller.
- Errors are now thrown as `WiseError` instead of raw axios errors. Existing catch blocks that depend on `error.response.status` should read `err.status` and `err.code`. Wise's raw `errors[]` array is preserved on `err.wiseErrors`; the original axios error is preserved on `err.cause`.

### Added

- `getAccountRequirementsForQuote({ quoteId })` — GET the recipient requirements for a specific quote (Wise's recommended quote-first flow).
- `refreshAccountRequirementsForQuote({ quoteId, details })` — POST the partial form state to refresh requirements (drives dynamic-form branch selection on the consumer side).
- `lib/errors.js` exports `WiseError` and `toWiseError`. `WiseError` has `code` (normalized: `VALIDATION` / `RATE_LIMITED` / `SCA_REQUIRED` / `IDEMPOTENCY_CONFLICT` / `IDEMPOTENCY_REQUIRED` / `UNKNOWN`), `status`, `wiseErrors` (raw pass-through), and `cause`.
- `lib/utils.js` exports `makeScaHttpRequest` — factored SCA challenge-response retry. Used internally by `fundTransferV3` and ready for any future method that can hit a SCA challenge.

### Changed

- `fundTransferV3` refactored to use `makeScaHttpRequest`. External behavior unchanged.
- `makeHttpRequest` now wraps thrown axios errors as `WiseError` at the chokepoint, so every method gets structured errors for free.

## 2.0.7 - 2022-10-08

- Add method `createQuoteV3` to create a quote for a profile

## 2.0.6 - 2022-06-17

- Add .idea to gitignore
- Replace `getBorderlessAccounts` by `getBalancesV3` to fix README.md file
- Capitalize name of each API section
- add method `getExchangeRatesV1` to class WiseClient

## 2.0.5 - 2022-05-2`

- Fix method `convertCurrenciesV2` by adding header `X-Idempotence-Uuid` to request

## 2.0.4 - 2019-03-12

- Upgrade dependency minimist package from v1.2.5 to v1.2.6

## 2.0.3 - 2022-02-22

- Rename github repository from `transferwise-client` to `wise-client`
- Rename `TransferWise` to `Wise` in README.md file
- Rename `TransferWise` to `Wise` in package.json file

## 2.0.2 - 2022-02-21

- Correct README.md Usage part.

## 2.0.1 - 2022-02-21

- Change the name of the package back to `transferwise` since `wise` is not available.

## 2.0.0 - 2022-02-21

- Total rework of the transferwise client
  - Add CHANGELOG.md file.
  - Add tests using jest.
  - Change the name of the package in consequence of the name of the service from `transferwise` to `wise`.
  - Add support for [strong-customer-authentication](https://api-docs.transferwise.com/#strong-customer-authentication) using option `scaPrivateKey`.
  - Upgrade API endpoints calls to use its newer versions.
  - Upgrade to node LTS version 16.
