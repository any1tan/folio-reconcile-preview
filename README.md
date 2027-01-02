# Folio Reconcile Preview

[![CI](https://github.com/any1tan/folio-reconcile-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/any1tan/folio-reconcile-preview/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Offline **BAI2, MT940, ACH/NACHA, and X12 835** statement reconciliation workspace and developer sideload kit for **Google Sheets** and **Microsoft Excel**. Checks file controls, transaction totals, and exceptions in integer cents — with zero uploads and zero external API calls.

## Open-Core (MIT Free) vs. Offline Treasury & Remittance Studio Pro (`$19` One-Time Instant ZIP)

| Edition & Capability | Open-Core MIT (This Repo — `$0`) | `$19` Offline Studio Pro Bundles (One-Time Instant `.ZIP`) |
| --- | --- | --- |
| Single-paste `BAI2`, `MT940`, `ACH/NACHA` & `X12 835` integer-cent control checker for Google Sheets & Excel (`taskpane.html`) | Included (`MIT`) | Included (`MIT`) |
| SWIFT `MT940`/`MT942` & `camt.053` offline HTML5 reconciler + QuickBooks `.QBO` / Xero / CSV batch exporter + MV3 + CLI | — | **[SwiftLedger MT940 Studio Pro (`$19`)](https://ko-fi.com/s/35bd63264a)** · **[SepaPulse ISO 20022 Studio Pro (`$19`)](https://ko-fi.com/s/7deb944a03)** |
| HIPAA `005010X221A1` `ERA 835` 4/5/6-week EFT calendar, signed `PLB` reconciler & CMS CARC/RARC appeal studio + MV3 + CLI | — | **[RemitDesk 835 Studio Pro (`$19`)](https://ko-fi.com/s/fec410639a)** |
| Checkout & Terms | Free (`git clone`) | **[`$19` SwiftLedger](https://ko-fi.com/s/35bd63264a)** · **[`$19` SepaPulse](https://ko-fi.com/s/7deb944a03)** · **[`$19` RemitDesk 835](https://ko-fi.com/s/fec410639a)** (No Subscription) |

> **Direct `$19` Instant Checkouts:** **[SwiftLedger MT940 Studio Pro (`$19`)](https://ko-fi.com/s/35bd63264a)** · **[SepaPulse Treasury Studio Pro (`$19`)](https://ko-fi.com/s/7deb944a03)** · **[RemitDesk 835 Studio Pro (`$19`)](https://ko-fi.com/s/fec410639a)** · Storefront: **[ko-fi.com/1tanany/shop](https://ko-fi.com/1tanany/shop)**

![Folio Reconcile taskpane workspace](docs/taskpane-desktop.png)

## Quick Start

### 1. Standalone Browser Workspace (Zero Setup)

Download `folio-reconcile-preview-v1.0.0.zip` from [GitHub Releases](https://github.com/any1tan/folio-reconcile-preview/releases/latest) (or clone this repository) and open `taskpane.html` directly in your browser. Click **Load sample** → **Review statement** to inspect **Entries**, **Controls**, and **Exceptions**.

### 2. Google Sheets (Apps Script)

1. Open a Google Sheet → **Extensions → Apps Script**.
2. Copy `Code.gs`, `appsscript.json`, and `taskpane.html` into the script project.
3. Reload the sheet to open the Folio sidebar and write `summary` and `entries` into fresh tabs (existing tabs stay untouched).

### 3. Microsoft Excel (Sideload)

Follow the local HTTPS setup in [help.html](help.html) using `serve-office.cjs` and `office-addin-manifest.xml`.

## Format Coverage & Rebuild

See [FORMAT-NOTES.md](FORMAT-NOTES.md) for record types, control checks, and the bundled X12 835 code catalog.

```bash
npm test      # Verify BAI2, MT940, ACH, and X12 835 parsers
npm run build # Rebuild standalone taskpane.html from src/
```

## Free Open-Source Add-in vs Pro Native Mac Apps

| Need | Folio Reconcile Preview (`MIT`) | Pro Native Desktop Apps |
| --- | --- | --- |
| Single-paste BAI2 / MT940 / ACH / X12 835 review | Free, local, open source | Included |
| Workbook sidebar for Google Sheets / Excel | Free (`Code.gs` + Office manifest) | — |
| Native Mac bank file batch conversion (`OFX` / `MT940` / `BAI2` → QBO & CSV) | Not included | **LedgerLocal (`$39.99`)** — [Overview](https://bankstatementextractor.com/mac) · [Mac App Store](https://apps.apple.com/us/app/ledgerlocal-bank-statements/id6841832311?mt=12) · [Direct DMG](https://bankstatementextractor.com/mac/downloads/LedgerLocal.dmg) |
| Full X12 835 batch import, PLB review & redacted CSV export | Not included | **ERA835Desk (`$49.99`)** — [Overview](https://era835viewer.com/mac/) · [Mac App Store](https://apps.apple.com/us/app/era835desk-remittance-review/id6841830911?mt=12) · [Direct DMG](https://era835viewer.com/mac/downloads/ERA835Desk.dmg) |
| Scanned / multi-page PDF bank statement OCR → QBO/Excel | Not included | [bankstatementextractor.com](https://bankstatementextractor.com/) · [Pricing](https://bankstatementextractor.com/pricing) |

## Companion Open-Source Repositories

- [era835-denial-decoder](https://github.com/any1tan/era835-denial-decoder) — Chrome/Edge MV3 extension & CLI for X12 835 CARC/RARC lookup
- [ledger-paste-qbo](https://github.com/any1tan/ledger-paste-qbo) — Chrome/Edge MV3 extension & CLI for CSV/TSV → QBO/IIF reconciliation

## References

- [Microsoft Office.js Reference](https://learn.microsoft.com/en-us/office/dev/add-ins/develop/referencing-the-javascript-api-for-office-library-from-its-cdn)
- [Google Apps Script Dialogs & Sidebars](https://developers.google.com/apps-script/guides/dialogs)

## License

[MIT](LICENSE)

## Production Browser Workbenches, Batch CLIs & US Mac App Store Companions

| Financial Format | Browser Workbench ($0 Local) | Pro Batch / Native macOS App |
| --- | --- | --- |
| **SWIFT ISO 15022 MT940 (`.sta`, `.940`)** | [mt940viewer.com](https://mt940viewer.com/) · [camt.053 → MT940](https://mt940viewer.com/camt-053-to-mt940-converter/) | [Offline Node.js Treasury Batch CLI ($19 once)](https://mt940viewer.com/pricing/) |
| **PDF / CSV / OFX Bank Statements** | [mt940viewer.com/mt940-to-csv-excel/](https://mt940viewer.com/mt940-to-csv-excel/) | [LedgerLocal on US Mac App Store (`id6841832311`)](https://apps.apple.com/us/app/ledgerlocal-bank-statements/id6841832311?mt=12) |
| **ANSI X12 835 Healthcare ERA** | [era835viewer.com](https://era835viewer.com/) (viewer + 1-click Appeal Letter) | [15-Batch Web Pack ($29)](https://era835viewer.com/pricing) · [ERA835Desk on US Mac App Store (`id6841830911`)](https://apps.apple.com/us/app/era835desk-remittance-review/id6841830911?mt=12) |
