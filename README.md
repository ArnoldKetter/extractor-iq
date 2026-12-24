# Extractor IQ V2.2 Beta

Extractor IQ combines email lists, scores address quality, and lets users review and reverse exclusions. It runs as a static React app with a dedicated Web Worker. There is no application server, paid API, account requirement or server-side list store.

## Run or deploy

Use Node.js 24 and npm. Run `npm ci` then `npm run dev`. Run `npm test`, `npm run lint` and `npm run build` before publishing. Vercel can use the Vite preset with output directory `dist`. Use HTTPS or localhost for browser storage and direct file saving. No environment variables are required.

Hosting bandwidth, usage limits and plan eligibility still apply. Check the [Vercel Hobby terms](https://vercel.com/docs/plans/hobby) before using a personal plan for company work or monetizing the app.

## Use the workspace

1. Choose **Try sample files** to see 8 rows become 5 unique addresses after 2 invalid rows and 1 duplicate. The app labels these examples **DEMO MODE**. Select **Exit demo** to start fresh. Adding your own files or pasting a list automatically replaces the examples.
2. Choose one or more UTF-8 CSV files with or without headers, TXT files, or **Paste text**. Check the first row and email column in each CSV. If the preview asks you to choose, select **Contact data** to keep the first row with generated names such as Column 1, or **Column names** to use the first row as headers. Each nonempty CSV record counts once. An empty email in a populated row is invalid. Plain text counts tokens containing @.
3. Optionally add exact email addresses and domain names in **Suppression list & blocked domains**. Use whitespace, commas or semicolons, or upload a one-column TXT or CSV up to 10 MB. Apply rules to flag matches. The lists are local to this batch. A blocked domain matches only that exact domain.
4. **View results** shows every unique address that passes the format check. **Review** is a subset of Kept. Flagged contacts stay in Kept until removed. Exporting allows a separate decision for suppression matches. Use the minus button on a row or confirm **Remove matching** for all pages of a filter. **Removed** lets you restore them. Changing inputs, mapping or rules rebuilds the batch and resets decisions and DNS results.
5. **Export CSV** saves every page in the selected view. Choose **Kept** to export the combined list after your decisions. If contacts match an address or domain rule, the export dialog recommends excluding them. Overlaps count once. You can deliberately include all matches or cancel. Neither export option changes the results. The Removed, Invalid and Duplicates audit views remain separate. **Invalid** and **Duplicates** export the separate rejected source records for correction or audit. **Report** downloads counts only. Flags and filters overlap, so their counts should not be added together.

### Unfinished work

- Browsers that support leave warnings may prompt before closing or refreshing an unsaved batch. A refresh can still lose work, especially on mobile. Changing files, column selections or applied rules asks for confirmation if removals or domain checks would reset.
- **Recover unfinished work** is off by default. Enabling it stores unencrypted results locally after processing and subsequent review edits, separately from History. Anyone using your browser profile can read them. Demo sessions are excluded. Wait for **Recovery copy saved**. Incomplete imports, original files and raw suppression lists are not recovered.
- Return to the import screen on this browser and site to **Restore session** or **Discard session**. With Web Locks support, a session stays hidden while another tab is using it. A failed update preserves the previous successful snapshot. Saving a project or explicitly clearing the current session removes that recovery copy. Turning recovery off clears recovery copies across this site and keeps manually saved projects.
- The app still opens V2.1 projects and encrypted backups. Keep a separate backup before switching devices or site addresses.

### Saved projects and encrypted backups

- In **Results**, choose **Save project** and name your snapshot. This is opt-in. Each save creates a new copy, even with the same name. **Clear all** clears the working batch. Saved projects stay in **History**.
- Open a project to review and re-export it. The working copy includes all result columns, invalid and duplicate records, removals, suppression flags, DNS observations, counts, filter and page. A restore makes no DNS requests. Keep your original files to change mappings or rules. The snapshot excludes original filenames, input file objects and raw suppression lists.
- History uses unencrypted IndexedDB on this site, in this browser profile. Anyone using that profile can read these results. Browser eviction, clearing site data or ending private browsing can remove them. Delete a project in **History** to remove the saved copy and its index entry. Close any open working copies separately and manage downloaded files yourself.
- In **History**, choose **Backup** and enter a unique passphrase of 12 or more characters. Save the .extractoriq file and keep the passphrase separately. There is no recovery service. To move to another browser, device or domain, download a backup before losing access to the original site. Select **History → Restore backup** on the new site. Only open trusted files. Restoring creates a temporary working copy. Save it to add it to local History.
- Backups use Web Crypto with PBKDF2-HMAC-SHA-256 (600,000 iterations, fresh 32-byte salt) and AES-256-GCM. Each 4 MiB chunk has a unique counter under the file key. The version and total length are authenticated with each chunk. The file size and download timestamp are visible. CSV exports have no password protection.
- Large saves need storage for both the working batch and the snapshot. Backups may also use temporary disk space. Each result block and the metadata record are limited to 128 MiB each. Capacity depends on the device and browser.

### Interpreting results

The syntax check covers common unquoted ASCII addresses with DNS-style names and alphabetic suffixes. Internationalized and quoted addresses can require manual review. The first occurrence of a valid address gets credit in the file totals. Lowercasing and trimming apply to the address key. Each subsequent duplicate can fill empty columns. The first nonblank value wins if records conflict.

The score starts at 100, with a floor of zero. Deductions are 65 for a disposable provider, 50 for a likely typo, 25 for unusual local-part patterns, 10 for a role address, and 80 for a confirmed missing domain, null MX or absent mail route. Invalid rows get 0 and duplicates have no score. Suppression, provider type, unknown DNS results and missing SPF or DMARC do not lower scores. Suggestions never rewrite the address. Scores are rule-based indicators. Even a score of 100 provides no guarantee of mailbox existence or delivery.

The worker bundles the exact-match list from [disposable-email-domains](https://github.com/ivolo/disposable-email-domains) under its MIT license. Update it through npm and retest before releasing. Personal email providers, typos and role prefixes are local heuristics. The domain blocklist is user-supplied. There is no commercial blocklist feed, SMTP probing, mailbox verification or greylist detection.

### Domain checks and privacy

All cleaning, deduplication, scoring, suppression and CSV creation run locally. **Check domains** previews up to 100 domains per confirmation from the first 100,000 distinct domains indexed, including domains from manually removed rows. Unindexed addresses still get local analysis. No lookups occur on import. Only confirm checks for domains you may share with [Google Public DNS](https://developers.google.com/speed/public-dns/privacy).

The browser queries Google's HTTPS DNS JSON service for MX, TXT and _dmarc TXT, plus A/AAAA for implicit routing when MX is absent. Google sees domain names and the requesting network IP. The application omits cookies, referrers, email local parts and source columns. It requests a zero-length EDNS client subnet. Lookups run sequentially with at least 200 ms between requests. A rate limit stops the job. Three consecutive unknown MX outcomes stop the run. Transient errors stay unknown. Results are snapshots with timestamps. New domains take priority over manual refresh of expired results. The cache lasts at most an hour, with shorter lifetimes for short TTLs and negative results.

MX presence does not prove that a mailbox exists or accepts mail. SPF and DMARC indicate record presence at the exact queried names only. The checks do not evaluate policy correctness or inherited policies.

### Large batches

The worker reads one MiB at a time and partitions normalized addresses into temporary IndexedDB groups. It compares full keys within each partition and keeps compact row flags and domain indexes in memory. Large exports can be in partition order. All original headers are retained in first-seen order. Repeated headers in one file get suffixes and blanks receive positional names. Generated columns use IQ_ prefixes on collision. Spreadsheet formula prefixes are escaped.

When a browser reports available storage, a preflight warning appears if estimated working space reaches 80% of the remaining quota. The estimate allows four times the source file size, or six times with recovery enabled. This is a rough guide and actual storage can vary. Consider splitting a large list or processing fewer files at once.

Keep the tab open. Pause and resume work within a session. Clear all, replacing the batch, or closing the page requests database cleanup. A new visit also cleans abandoned batches where Web Locks and database enumeration are supported. Abrupt shutdown can leave temporary data until cleanup. Use a trusted browser profile.

For exports of 50,000 rows or more, browsers with the File System Access API offer direct streaming to a chosen file. Other browsers create a download Blob and can run out of space. Regular desktop Chromium is recommended for large jobs. Disk quota, memory, available storage, row width, number of distinct domains and browser policies all affect capacity. Split very wide lists if necessary.

To reproduce the scale test, install Python Playwright and Chromium in the test environment and build the app. Run `python scripts/benchmark.py 1000000`, then `python scripts/benchmark.py 10000000`. The test generates one-column synthetic data on one reserved domain, exercises pause/resume, saves through a real browser file handle in a temporary profile and checks every exported address for duplicates or alteration. It makes no DNS requests.

Use `python scripts/benchmark.py 1000000 --history` to include saving, reloading, reopening, exporting and deleting a project. Increase the row count to 10000000 for the larger run.

With a local production preview running, use `python scripts/history.py http://localhost:4173/` to test encrypted backup transfer between isolated browser profiles, deletion and CSV equivalence.


Run `python scripts/beta.py http://localhost:4173/` against a local production preview for the V2.2 safeguards. The script uses isolated Chromium profiles and synthetic contacts to check header decisions, demo replacement, filtered exports, download fallback, storage warnings and recovery after an interrupted save.
