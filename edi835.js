/* Local remittance arithmetic. Amounts in exported rows are integer cents.
 * X12's public code-status pages identify dates for the small example vocabulary.
 * https://x12.org/codes/claim-adjustment-reason-codes
 * https://x12.org/codes/remittance-advice-remark-codes
 * Import an organization's own dated code catalog to extend offline coverage.
 */
(function (root, build) {
  const library = build();
  if (typeof module === 'object' && module.exports) module.exports = library;
  else root.Reconcile835 = library;
})(globalThis, function () {
  'use strict';
  const examples = { asOf: '20261201', CARC: {}, RARC: {} };
  for (const id of ['1', '2', '3', '16', '18', '45', '50', '96', '97', 'A1']) {
    examples.CARC[id] = { from: '19950101' };
  }
  examples.CARC['17'] = { from: '19950101', to: '20090701' };
  for (const id of ['M15', 'MA01']) examples.RARC[id] = { from: '19970101' };
  examples.RARC.MA03 = { from: '19970101', to: '20061001' };
  examples.RARC.N30 = { from: '20000101' };
  for (const id of ['16', '96', 'A1']) examples.CARC[id].requiresRemark = true;
  for (const id of ['N30', 'M15']) examples.RARC[id].supplemental = true;
  examples.RARC.MA01.supplemental = false;
  let catalog = examples;
  const codeShape = { CARC: /^[A-Z0-9]{1,5}$/, RARC: /^[A-Z]{1,3}[0-9]{1,4}$/ };
  function calendarDate(value) {
    if (typeof value !== 'string' || !/^\d{8}$/.test(value)) return false;
    const iso = value.slice(0, 4) + '-' + value.slice(4, 6) + '-' + value.slice(6);
    const date = new Date(iso + 'T00:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso;
  }

  // An optional local catalog replaces the sample vocabulary for this session.
  // Input: {asOf:'YYYYMMDD', CARC:{'45':{from:'YYYYMMDD',to:''}}, RARC:{...}}.
  // A stop date is the first inactive day. No source descriptions are required.
  function setCodeCatalog(data) {
    if (data === null) { catalog = examples; return; }
    if (!data || !calendarDate(data.asOf)) throw Error('Use an eight-digit catalog date.');
    const next = { asOf: data.asOf };
    for (const kind of ['CARC', 'RARC']) {
      if (!data[kind] || typeof data[kind] !== 'object' || Array.isArray(data[kind]))
        throw Error('The catalog needs separate CARC and RARC objects.');
      next[kind] = Object.create(null);
      for (const [id, term] of Object.entries(data[kind])) {
        if (!codeShape[kind].test(id) || !term || !calendarDate(term.from) ||
            (term.to && (!calendarDate(term.to) || term.from >= term.to))) {
          throw Error('Check the code spelling and effective dates in the local catalog.');
        }
        const flag = kind === 'RARC' ? 'supplemental' : 'requiresRemark';
        if (term[flag] !== undefined && typeof term[flag] !== 'boolean')
          throw Error('The optional remark classification must be true or false.');
        next[kind][id] = { from: term.from, to: term.to || '', [flag]: term[flag] };
      }
    }
    catalog = next;
  }

  // ISA is 105 characters before the terminator, including its component separator.
  function* segments(input) {
    const source = String(input).replace(/^\uFEFF/, '');
    let index = 0, element = '*', end = null;
    while (index < source.length) {
      while (index < source.length && /[\t\r\n ]/.test(source[index])) index++;
      if (index >= source.length) return;
      if (source.startsWith('ISA', index)) {
        const isa = source.slice(index, index + 106);
        element = isa[3]; end = isa[105];
        const needed = [3, 6, 17, 20, 31, 34, 50, 53, 69, 76, 81, 83, 89, 99, 101, 103];
        if (isa.length !== 106 || needed.some(i => isa[i] !== element) || /[\w\s]/.test(element) ||
            !end || end === element || end === isa[104] || /[A-Za-z0-9]/.test(end)) {
          throw Error('Check the fixed-width ISA and its separators.');
        }
      } else if (!end) {
        const initial = /^[A-Z][A-Z0-9]{1,2}([^\w\s])/.exec(source.slice(index, index + 5));
        if (!initial) throw Error('The first remittance segment needs an element separator.');
        element = initial[1];
        end = source.includes('~', index) ? '~' : /\n/.test(source) ? '\n' : /\r/.test(source) ? '\r' : '~';
      }
      let finish = source.indexOf(end, index);
      if (finish === -1) finish = source.length;
      const raw = source.slice(index, finish).trim();
      index = finish + 1;
      if (!raw || /[\r\n]/.test(raw)) throw Error('Check the remittance segment separators.');
      const fields = raw.split(element);
      if (!/^[A-Z][A-Z0-9]{1,2}$/.test(fields[0]) || fields.length < 2) throw Error('A remittance segment is incomplete.');
      yield fields;
      if (fields[0] === 'IEA') end = null;
    }
  }

  function parse835(text, api) {
    const result = api.create('835');
    const issue = (code, scope, message) => api.issue(result, code, scope, message);
    const check = (scope, name, expected, observed, unit = 'cents') =>
      api.check(result, scope, name, expected, observed, unit);
    let interchange = null, group = null, batch = null, total = 0;
    let groupIds = new Set();
    const traces = new Set();
    const knownOther = new Set('BPR TRN N1 N3 N4 PER REF DTM LX TS3 TS2 NM1 AMT QTY RDM'.split(' '));
    function formatCount(scope, label, expected, value) {
      if (!/^\d{1,10}$/.test(value || '')) return issue('CONTROL_COUNT', scope, 'A trailer is missing a valid count.');
      check(scope, label, expected, Number(value), 'count');
    }
    function finishBatch(ending) {
      if (!batch) return;
      const scope = 'Set ' + batch.number + (batch.id ? ' · ' + batch.id : '');
      if (!batch.id || !ending) issue('INCOMPLETE_SET', scope, 'Include the ST and SE boundaries to verify this set.');
      if (ending) {
        if (ending[2] !== batch.id) issue('SET_CONTROL', scope, 'ST02 and SE02 do not match.');
        formatCount(scope, 'Segment count', batch.body.length + 2, ending[1]);
      }
      const payers = batch.body.filter(s => s[0] === 'N1' && s[1] === 'PR');
      const payer = payers[0] && (payers[0][2] || payers[0][4]);
      const name = (payer || 'Payer unspecified') + ' / ' + scope;
      if (!payer || payers.length !== 1) issue('PAYER', name, 'Each set needs one identifiable payer (N1 PR).');
      const bprs = batch.body.filter(s => s[0] === 'BPR');
      const bpr = bprs[0] || [];
      if (bprs.length !== 1) issue('PAYMENT_HEADER', name, 'Each payment needs one BPR header.');
      const transactionDate = bpr[16];
      const trace = batch.body.find(s => s[0] === 'TRN');
      if (trace && trace[2]) {
        const key = JSON.stringify([payer, trace[3] || '', trace[2]]);
        if (traces.has(key)) issue('DUPLICATE_TRACE', name, 'The payer and payment trace repeat in this input.');
        traces.add(key);
      }

      let claim = null, line = null, claimed = 0, providerAdj = 0, hasDetail = false, countClaims = 0;
      let recordingProviders = false, orphanServices = 0;
      function amount(value) {
        if (typeof value !== 'string' || !/^-?(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value)) {
          throw Error('A monetary element is missing or has more than two decimal places.');
        }
        return api.decimal(value);
      }
      function validateCode(kind, id, scope) {
        const term = Object.prototype.hasOwnProperty.call(catalog[kind], id) && catalog[kind][id];
        let message = '';
        if (!codeShape[kind].test(id || '')) message = 'The ' + kind + ' identifier has an invalid format.';
        else if (!term) message = kind + ' ' + id + ' needs verification in a dated local catalog.';
        else if (!calendarDate(transactionDate)) message = 'Include a valid BPR16 date to verify ' + kind + ' ' + id + '.';
        else if (transactionDate < term.from || (term.to && transactionDate >= term.to)) message = kind + ' ' + id + ' is outside its effective dates.';
        else if (transactionDate > catalog.asOf) message = 'Use a catalog covering this payment date for ' + kind + ' ' + id + '.';
        if (message) issue(kind + '_REVIEW', scope, message);
        return !message;
      }
      function closeLine() {
        if (!line) return;
        check(line.scope, 'Service payment', api.add(line.charge, -line.adjustment), line.paid);
        if (line.needsRemark && !line.hasRemark) issue('REMARK_REQUIRED', line.scope, 'Verify a supplemental remark for this service adjustment.');
        line = null;
      }
      function closeClaim() {
        closeLine();
        if (!claim) return;
        check(claim.scope, 'Claim payment', api.add(claim.charge, -claim.adjustment), claim.paid);
        if (claim.lines) check(claim.scope, 'Submitted service charges', claim.charge, claim.services);
        if (claim.status !== '22' && (claim.patient !== null || claim.responsibility > 0)) {
          check(claim.scope, 'Patient responsibility', claim.patient || 0, claim.responsibility);
        }
        if (claim.needsRemark && !claim.hasRemark) issue('REMARK_REQUIRED', claim.scope, 'Verify a supplemental remark for this claim adjustment.');
        claim = null;
      }
      function readRemark(target, id, qualifier) {
        const isRarc = qualifier === 'HE';
        const audit = isRarc ? validateCode('RARC', id, target.scope) : false;
        if (!isRarc) issue('OTHER_CODE_LIST', target.scope, 'Verify the non-RARC remark against its own code list.');
        if (isRarc && audit && catalog.RARC[id].supplemental === true) target.hasRemark = true;
        api.row(result, target.scope, isRarc ? 'RARC' : 'Remark', id || '', 'Payment remark', '', audit ? '' : 'Review');
      }
      try {
        const declared = bpr.length ? amount(bpr[2]) : null;
        if (declared !== null) {
          if (declared < 0 || !['C', 'D'].includes(bpr[3])) issue('PAYMENT_SIGN', name, 'Check the BPR amount and credit/debit indicator.');
          if (!calendarDate(transactionDate)) issue('PAYMENT_DATE', name, 'BPR16 must contain a valid payment date.');
          for (const qualifier of [6, 12]) {
            if (bpr[qualifier] !== '01') continue;
            const aba = bpr[qualifier + 1] || '';
            const sum = [...aba].reduce((n, digit, i) => n + Number(digit) * [3, 7, 1][i % 3], 0);
            if (!/^\d{9}$/.test(aba) || !Number(aba) || sum % 10 !== 0)
              issue('ABA', name, 'A BPR routing identifier failed its ABA check.');
          }
          api.row(result, name, 'Payment', trace && trace[2] || '', 'BPR payment', declared);
        }
        for (const s of batch.body) {
          const id = s[0];
          if (id === 'CLP') {
            closeClaim();
            if (recordingProviders) issue('LOOP_ORDER', name, 'A claim follows provider-level adjustments.');
            hasDetail = true; countClaims++;
            const paid = amount(s[4]);
            const claimScope = name + ' / claim ' + countClaims;
            claim = { scope: claimScope, id: s[1], status: s[2], charge: amount(s[3]), paid,
              patient: s[5] ? amount(s[5]) : null, responsibility: 0, adjustment: 0, lines: 0, services: 0 };
            if (!s[1] || !s[2]) issue('CLAIM_ID', claim.scope, 'The claim reference and status are required.');
            claimed = api.add(claimed, paid);
            api.row(result, claim.scope, 'Claim', s[1] || '', 'CLP payment', paid);
          } else if (id === 'SVC') {
            closeLine();
            const serviceScope = claim ? claim.scope + ' / service ' + (++claim.lines) : name + ' / service ' + (++orphanServices);
            if (!claim) issue('ORPHAN_SERVICE', serviceScope, 'Include the preceding claim for this service.');
            line = {scope: serviceScope, charge: amount(s[2]), paid: amount(s[3]), adjustment: 0};
            if (claim) claim.services = api.add(claim.services, line.charge);
            if (!s[1]) issue('SERVICE_ID', line.scope, 'SVC01 needs a service identifier.');
            api.row(result, line.scope, 'Service', s[1] || '', 'SVC payment', line.paid);
          } else if (id === 'CAS') {
            const target = line || claim || { scope: name };
            if (!claim && !line) issue('ORPHAN_CAS', name, 'Include the preceding claim or service for this adjustment.');
            if (!['CO', 'OA', 'PR', 'PI'].includes(s[1])) issue('CAS_GROUP', target.scope, 'Check the adjustment group for this 5010 payment.');
            if (s.length < 4 || s.length > 20) issue('CAS_FIELDS', target.scope, 'A CAS segment carries one to six adjustments.');
            for (let i = 2; i < s.length; i += 3) {
              const value = amount(s[i + 1]);
              const valid = validateCode('CARC', s[i], target.scope);
              if (valid && catalog.CARC[s[i]].requiresRemark) target.needsRemark = true;
              if (claim) claim.adjustment = api.add(claim.adjustment, value);
              if (line) line.adjustment = api.add(line.adjustment, value);
              if (claim && s[1] === 'PR') claim.responsibility = api.add(claim.responsibility, value);
              api.row(result, target.scope, 'Adjustment', (s[1] || '') + '-' + (s[i] || ''), 'CAS reduction', value, valid ? '' : 'Review');
            }
          } else if (id === 'PLB') {
            closeClaim(); recordingProviders = true; hasDetail = true;
            if (s.length < 5 || s.length > 15 || !s[1] || !calendarDate(s[2])) issue('PLB_FIELDS', name, 'Check the provider, fiscal date and adjustment pairs in PLB.');
            for (let i = 3; i < s.length; i += 2) {
              const value = amount(s[i + 1]);
              if (!s[i]) issue('PLB_REASON', name, 'PLB needs an adjustment identifier next to each amount.');
              providerAdj = api.add(providerAdj, value);
              api.row(result, name, 'Provider adjustment', s[i] || '', 'PLB reduction', value);
            }
          } else if (id === 'LQ') {
            if (line) readRemark(line, s[2], s[1]);
            else issue('ORPHAN_REMARK', name, 'LQ needs a preceding service in this claim.');
          } else if (id === 'MOA' || id === 'MIA') {
            if (!claim || line) { issue('ORPHAN_REMARK', name, 'This remark belongs inside the claim before any service lines.'); continue; }
            const positions = id === 'MOA' ? [3,4,5,6,7] : [5,20,21,22,23];
            for (const pos of positions) if (s[pos]) readRemark(claim, s[pos], 'HE');
          } else if (id === 'CUR') {
            if (s[2] !== 'USD') issue('CURRENCY', name, 'This worksheet uses USD cents. Review the currency segment.');
          } else if (id === 'LX') {
            closeClaim();
          } else if (!knownOther.has(id)) {
            issue('UNKNOWN_SEGMENT', name, 'An unrecognized segment needs review.');
          }
        }
        closeClaim();
        if (declared !== null && hasDetail) check(name, 'Remittance payment', api.add(claimed, -providerAdj), declared);
        if (!hasDetail) issue('MISSING_DETAIL', name, 'Include claim or provider adjustments to verify the payment.');
      } catch (error) {
        issue('INVALID_AMOUNT', name, 'Check amount precision, missing fields and the supported integer range.');
      }
      batch = null;
    }
    try {
      for (const s of segments(text)) {
        const id = s[0];
        if (id === 'ISA') {
          finishBatch(null);
          if (interchange || group) issue('INTERCHANGE_ORDER', 'Envelope', 'A preceding interchange or group is incomplete.');
          interchange = { id: s[13], groups: 0 }; group = null;
        } else if (id === 'GS') {
          finishBatch(null);
          if (group) issue('GROUP_ORDER', 'Envelope', 'A preceding group is incomplete.');
          if (s[1] !== 'HP') issue('GROUP_TYPE', 'Envelope', 'Use an HP remittance functional group.');
          group = { id: s[6], sets: 0 }; groupIds = new Set();
          if (interchange) interchange.groups++;
        } else if (id === 'ST') {
          finishBatch(null);
          if (interchange && !group) issue('GROUP_MISSING', 'Envelope', 'No functional group surrounds this set.');
          if (s[1] !== '835' || !s[2]) issue('SET_TYPE', 'Envelope', 'Each ST must identify an 835 and a control number.');
          if (group) {
            if (groupIds.has(s[2])) issue('DUPLICATE_SET', 'Envelope', 'A transaction control number repeats in the group.');
            groupIds.add(s[2]); group.sets++;
          }
          batch = { id: s[2], body: [], number: ++total };
        } else if (id === 'SE') {
          if (!batch) issue('UNEXPECTED_SE', 'Envelope', 'A transaction trailer has no opening set.');
          else finishBatch(s);
        } else if (id === 'GE') {
          finishBatch(null);
          if (!group || group.id !== s[2]) issue('GROUP_CONTROL', 'Envelope', 'GS06 and GE02 do not match.');
          if (group) formatCount('Envelope', 'Transaction set count', group.sets, s[1]);
          group = null;
        } else if (id === 'IEA') {
          finishBatch(null);
          if (group) issue('MISSING_GE', 'Envelope', 'The functional group has no trailer.');
          if (!interchange || interchange.id !== s[2]) issue('INTERCHANGE_CONTROL', 'Envelope', 'ISA13 and IEA02 do not match.');
          if (interchange) formatCount('Envelope', 'Functional group count', interchange.groups, s[1]);
          interchange = null; group = null;
        } else {
          if (id === 'BPR' && batch && !batch.id && batch.body.some(s => s[0] === 'BPR')) finishBatch(null);
          if (!batch) batch = { id: '', body: [], number: ++total };
          batch.body.push(s);
        }
      }
      finishBatch(null);
    } catch (error) { issue('INPUT_STRUCTURE', 'Envelope', error.message); }
    if (group || interchange) issue('INCOMPLETE_ENVELOPE', 'Envelope', 'An interchange or functional group trailer is missing.');
    if (!total) issue('MISSING_SET', 'Envelope', 'Paste at least one 835 payment or a claim excerpt.');
    return result;
  }
  return { parse835, setCodeCatalog };
});
