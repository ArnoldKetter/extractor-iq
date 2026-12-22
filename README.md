# Extractor IQ v1.2

Extractor IQ combines CSV lead lists and email addresses from plain text into one downloadable CSV. Processing runs in a browser worker. The app has no upload endpoint or persistent list storage. Refreshing the page clears your batch.

## Run locally

Use Node.js 24 and npm. Run `npm ci` and `npm run dev`, then open the address Vite prints. Use **Try sample files** to see eight rows become five clean emails after two invalid rows and one duplicate are removed. Select **Clear all** before adding real data.

Run `npm test` for the batch tests, `npm run lint` for ESLint and `npm run build` for type checking and the production bundle in `dist/`.

## Combine lists

1. Select or drop one or more UTF-8 CSV or TXT files. Each CSV needs a header row. You can also paste text.
2. Check the email column chosen for each CSV and change it if needed. When all files are mapped, the app recalculates the combined list automatically.
3. Review the counts per file and across the batch. Imported minus invalid minus duplicates equals clean emails. Each CSV data row counts once, including rows with an empty email field. Empty lines are skipped. Plain text contributes address candidates containing an @ sign.
4. Choose **View results** and **Export CSV**. The default **All** filter exports the combined list. Other filters export matching records across all pages.

## Data rules

- The syntax check accepts common unquoted addresses with ASCII domain names. It does not verify mailbox existence or deliverability. Role, disposable and personal provider labels use local lists in `src/batch.ts`. Other domains are unclassified.
- Addresses are trimmed and lowercased for comparison. A valid address counts toward the first file in which it appears. Each later occurrence counts as a duplicate. The first nonblank value in each column wins, so later rows can fill gaps.
- The first export field is the normalized email. Original columns follow in first-seen order, including headers from files with no clean addresses. Identically named columns share a field. Case and spacing matter. Repeated headers in one file receive suffixes, and blank headers receive positional names.
- The generated fields are extractedEmail, domain, tld, type, isDisposable and isRoleBased. If an original column has the same name, the generated name gets an IQ_ prefix. Spreadsheet formula prefixes are escaped with an apostrophe.
- CSV parsing and export run in chunks. The worker keeps unique records in memory, so available memory and the width of the rows limit batch size.
