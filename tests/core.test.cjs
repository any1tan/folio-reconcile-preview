'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {reconcile, validABA, decimal} = require('../reconcile-core.js');
const samples = require('../samples.js');

test('reconciles built-in BAI2 sample cleanly', () => {
  const out = reconcile(samples.BAI2, 'auto');
  assert.equal(out.format, 'BAI2');
  assert.equal(out.balanced, true);
  assert.equal(out.issues.length, 0);
  assert.ok(out.rows.length >= 4);
});

test('reconciles built-in MT940 sample cleanly', () => {
  const out = reconcile(samples.MT940, 'auto');
  assert.equal(out.format, 'MT940');
  assert.equal(out.balanced, true);
  assert.equal(out.issues.length, 0);
});

test('reconciles built-in ACH/NACHA sample cleanly', () => {
  const out = reconcile(samples.ACH, 'auto');
  assert.equal(out.format, 'ACH');
  assert.equal(out.balanced, true);
  assert.equal(out.issues.length, 0);
});

test('parses built-in X12 835 sample and detects format automatically', () => {
  const out = reconcile(samples['835'], 'auto');
  assert.equal(out.format, '835');
  assert.ok(out.rows.length > 0);
  assert.ok(Array.isArray(out.summary));
});

test('reports INPUT issue on empty or unknown text', () => {
  const out = reconcile('not a valid bank file');
  assert.equal(out.format, 'UNKNOWN');
  assert.equal(out.balanced, false);
  assert.ok(out.issues.length >= 1);
});

test('decimal helper parses dollar strings into integer cents and validABA checks routing numbers', () => {
  assert.equal(decimal('1250.00'), 125000);
  assert.equal(decimal('-80.00'), -8000);
  assert.equal(validABA('021000021'), true);
  assert.equal(validABA('021000022'), false);
});
