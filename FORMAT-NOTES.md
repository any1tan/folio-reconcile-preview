# Reading the reconciliation

The summary compares the reported or expected amount with the independently computed or observed value. Delta equals observed minus expected. A one-cent difference goes into the audit. A row without a monetary amount has an empty amount cell. Amounts in the output grid are signed integers in hundredths of the source currency. Bank scopes identify their currency. USD applies to the supported ACH and 835 profiles.

The parser checks arithmetic and the listed record controls. A passing run does not establish settlement, eligibility, medical necessity or acceptance by a bank or payer. A malformed record can leave the grid with only the rows parsed before that error. Use the review flags and the source file together.

## BAI2

Paste one version 2 file with separate physical records. The parser handles groups, accounts, status and detail records, continuations and all three trailer levels. It checks detail against ledger codes 010 and 015 and against summary codes 100 and 400 when present. When an account has only summaries, the closing balance uses the reported credit and debit totals. An intraday file with a missing balance is flagged. Codes in the standard credit and debit detail families use their reported direction. A proprietary direction outside those families needs the bank's mapping. [Westpac BAI2 specification](https://bankrec.westpac.com.au/docs/statements/bai2/)

Amounts use the currency's implied native precision. For example, an integer of 1250 represents 1.250 KWD and exports as 125 hundredths. An integer of 1251 KWD minor units needs review because its value falls between two exportable cents. A mixed-currency group or file trailer is a control sum of native integer fields. The unit on that summary line is `hash`. The converter uses ISO 4217 List One dated 2026-09-17. Unknown, historical or nonnumeric scales need a separate currency profile. The group currency supplies the default for an account, and an unspecified group defaults to USD. [ISO currency list from SIX](https://www.six-group.com/dam/download/financial-information/data-center/iso-currrency/lists/list-one.xml)

## MT940

Paste one or more text blocks with field 20, account 25, statement number 28C or 28, opening 60F/M and closing 62F/M. Field 61 supplies signed movements. Field 86 supplies narratives. Reversal indicators RC and RD invert the underlying direction. Balance checks run per account, currency and statement. A repeated dated statement identifier is flagged. [Westpac MT940 specification](https://bankrec.westpac.com.au/docs/statements/mt940/)

An isolated intermediate opening or closing is flagged when its adjacent page is missing. Intermediate pages are compared when the preceding page ends in 62M and the next opens in 60M. The parser checks consecutive final statement numbers for the same account and currency when their dates progress. A gap between final statement numbers leaves the intervening opening balance unverified. Read isolated statements and nonconsecutive extracts accordingly. [Danske Bank statement field guide](https://danskeci.com/-/media/pdf/danskeci-com/swift-mt/reconciliation/mt940_structured.pdf)

## NACHA ACH

The forward-entry reader accepts domestic CCD, PPD, TEL, WEB and CTX batches with standard fixed-width records. Paste all 94 columns of each record. Preserved newline-separated records and concatenated 94-character records both work. Include the file control and final block padding. Checks cover credit and debit totals, entry and addenda counts, batch and file hashes, trace associations, and routing numbers that carry ABA check digits. A company ID in the origin field may have a different format. [Nacha file details](https://achdevguide.nacha.org/index.php/ach-file-details)

ACH files carry payment controls. Reconciliation of a settlement account's opening and closing balance requires the corresponding bank statement. Foreign IAT layouts, returns, notifications of change and nonpayment records require a separate layout. [Nacha file overview](https://achdevguide.nacha.org/ach-file-overview)

## X12 835

The reader separates each payer and ST/SE transaction. It compares service and claim amounts with CAS adjustments, then compares the sum of claim payments less signed PLB adjustments with BPR. A positive PLB amount reduces the payer total. Opposite variances in two payments produce two findings. A pasted CLP, SVC, CAS or PLB excerpt may produce rows while the missing surrounding context remains flagged.

The included vocabulary covers 11 CARCs and four RARCs. Review findings distinguish unknown entries, inactive codes, missing required remarks and payment dates outside the local catalog's coverage. For other codes, load a dated local JSON catalog covering the payment date using the file selector beside the 835 controls. Import replaces the session vocabulary. The effective start is inclusive and the stop date is the first inactive day. Use the organization's authorized code data and payer-specific guidance when interpreting a refusal. [X12 claim adjustment reason codes](https://x12.org/codes/claim-adjustment-reason-codes) · [X12 remittance advice remark codes](https://x12.org/codes/remittance-advice-remark-codes)

```json
{
  "asOf": "20261201",
  "CARC": {
    "16": { "from": "19950101", "requiresRemark": true }
  },
  "RARC": {
    "M15": { "from": "19970101", "supplemental": true }
  }
}
```
