// Works with Node, Apps Script HTML service and an Office task pane.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(() => require('./edi835.js'));
  } else {
    root.ReconcileCore = factory(() => root.Reconcile835);
  }
})(globalThis, function (get835) {
  'use strict';

  function create(format) {
    return {
      format, balanced: true, issues: [],
      summary: [['Scope', 'Check', 'Expected', 'Observed', 'Delta', 'Unit', 'Status']],
      rows: [['Scope', 'Type', 'Reference', 'Description', 'Amount (cents)', 'Audit']]
    };
  }
  function issue(out, code, scope, message, deltaCents) {
    out.balanced = false;
    const item = {code, scope, message};
    if (deltaCents !== undefined) item.deltaCents = deltaCents;
    out.issues.push(item);
  }
  function requireField(ok, message) {
    if (!ok) throw new Error(message);
  }
  function exact(n) {
    requireField(Number.isSafeInteger(n), 'A value exceeds the exact integer range of a spreadsheet.');
    return n || 0;
  }
  function integer(value, signed = false) {
    requireField(typeof value === 'string' && (signed ? /^[+-]?\d+$/ : /^\d+$/).test(value), 'An integer control or amount is missing or malformed.');
    return exact(Number(value));
  }
  function add(a, b) {
    return exact(exact(a) + exact(b));
  }
  function decimal(value) {
    const m = /^([+-]?)(\d*)(?:\.(\d{0,2}))?$/.exec(value);
    requireField(m && (m[2] || m[3]), 'A decimal amount is missing or has a fraction smaller than one cent.');
    return integer(m[1] + (m[2] || '0') + (m[3] || '').padEnd(2, '0'), true);
  }
  function check(out, scope, label, expected, observed, unit = 'cents') {
    const diff = add(observed, -expected);
    out.summary.push([scope, label, expected, observed, diff, unit, diff === 0 ? 'Pass' : 'Review']);
    if (diff) issue(out, 'DIFFERENCE', scope, label, unit === 'cents' ? diff : undefined);
  }
  function row(out, scope, type, reference, description, amount, audit = '') {
    if (amount !== '') exact(amount);
    out.rows.push([scope, type, reference, description, amount, audit]);
  }
  function finish(out) {
    const scopes = new Set();
    const listed = new Set(out.summary.filter(r => r[6] === 'Review').map(r => JSON.stringify(r.slice(0, 2))));
    for (const item of out.issues) {
      scopes.add(item.scope);
      const key = JSON.stringify([item.scope, item.message]);
      if (!listed.has(key)) {
        out.summary.push([item.scope, item.message, '', '', item.deltaCents ?? '', item.deltaCents === undefined ? '' : 'cents', 'Review']);
        listed.add(key);
      }
    }
    for (const r of out.rows.slice(1)) {
      if (!r[5]) {
        const group = r[0].split(' · ')[0];
        r[5] = scopes.has('File') || scopes.has(r[0]) || scopes.has(group) ? 'Review' : 'Pass';
      }
    }
    out.balanced = out.issues.length === 0;
    return out;
  }

  // ISO 4217 List One, dated 2026-09-17. Offline numeric minor units only.
  const scaleByCurrency = new Map();
  const currencyGroups = {
    0:'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF',
    2:'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW CNY COP COU CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU UZS VED VES WST XAD XCD XCG YER ZAR ZMW ZWG',
    3:'BHD IQD JOD KWD LYD OMR TND',
    4:'CLF UYW'
  };
  for (const [scale,codes] of Object.entries(currencyGroups)) {
    for (const code of codes.split(' ')) scaleByCurrency.set(code, Number(scale));
  }
  function scaleFor(currency) {
    requireField(scaleByCurrency.has(currency),'This currency has no verified numeric minor unit in the offline ISO list.');
    return scaleByCurrency.get(currency);
  }
  function asCents(raw,scale) {
    if (scale <= 2) return exact(raw * 10 ** (2 - scale));
    const divisor = 10 ** (scale - 2);
    requireField(raw % divisor === 0,'A bank amount falls between whole cents. Check the source currency and precision.');
    return raw / divisor;
  }
  function mtCents(value,currency) {
    const [,whole,fraction] = /^(\d+),(\d*)$/.exec(value);
    const significant = fraction.replace(/0+$/,'');
    requireField(significant.length <= scaleFor(currency), 'A statement amount exceeds the currency minor unit.');
    return decimal(whole + '.' + significant);
  }
  function validDate(value) {
    const month = Number(value.slice(2,4)), day = Number(value.slice(4));
    const year = Number(value.slice(0,2));
    const stamp = new Date(Date.UTC(year < 70 ? 2000+year : 1900+year,month-1,day));
    requireField(stamp.getUTCMonth()+1 === month && stamp.getUTCDate() === day,'An MT940 date does not exist on the calendar.');
    return stamp.getTime();
  }
  function parseMT(text, out) {
    // Accept the plain text block and SWIFT FIN envelopes.
    const data = text.replace(/\{[123]:[^\n]*?\}(?=\{|\s*$)/g, '').replace(/\{4:\s*/g, '')
      .replace(/-\}(?:\{5:[^\n]*\})?/g, '');
    const statements = [];
    let st, last, narrative;
    function start() {
      st = {account:'', number:'', reference:'', movements:0, entries:[], currency:'', open:null, close:null};
      last = null;
      statements.push(st);
    }
    for (const raw of data.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line === '$') continue;
      const tag = /^:(\d{2}[A-Z]?):(.*)$/.exec(line);
      if (!tag) {
        requireField(last && narrative, 'An MT940 continuation has no preceding transaction narrative.');
        last.description += ' ' + line;
        continue;
      }
      const [, field, value] = tag;
      narrative = false;
      if (field === '20') {
        start();
        requireField(value, 'Empty MT940 transaction reference.');
        st.reference = value;
        continue;
      }
      requireField(st, 'Expected an MT940 transaction reference (field 20).');
      if (field === '25' || field === '28C' || field === '28') {
        const property = field === '25' ? 'account' : 'number';
        requireField(value && !st[property], 'Empty or repeated account or statement identifier.');
        st[property] = value;
      } else if (/^(60|62)[FM]$/.test(field)) {
        const m = /^([CD])(\d{6})([A-Z]{3})(\d+,\d*)$/.exec(value);
        requireField(m, 'A statement balance must include its sign, date, currency and amount.');
        const opening = field.startsWith('60');
        requireField(opening ? st.open === null && st.close === null : st.open !== null && st.close === null, 'Opening or closing balances are out of sequence.');
        const amount = mtCents(m[4],m[3]) * (m[1] === 'D' ? -1 : 1);
        st[opening ? 'openDate' : 'closeDate'] = validDate(m[2]);
        if (opening) {
          st.currency = m[3];
          st.open = amount;
        } else {
          requireField(st.currency === m[3], 'The opening and closing currencies differ.');
          st.close = amount;
        }
        st[opening ? 'openTag' : 'closeTag'] = field;
      } else if (field === '61') {
        requireField(st.open !== null && st.close === null, 'An MT940 movement falls outside the opening and closing balances.');
        const m = /^(\d{6})(\d{4})?(RC|RD|D|C)([A-Z])?(\d+,\d*)([A-Z][A-Z0-9]{3})(.+)$/.exec(value);
        requireField(m, 'An MT940 movement has an invalid amount, sign, or reference.');
        validDate(m[1]);
        const amount = mtCents(m[5],st.currency) * (['D','RC'].includes(m[3]) ? -1 : 1);
        st.movements = add(st.movements, amount);
        last = {amount, code:m[6], ref:m[7], description:''};
        st.entries.push(last);
        narrative = true;
      } else if (field === '86') {
        if (last && st.close === null) {
          last.description += (last.description ? ' ' : '') + value;
          narrative = true;
        }
      } else {
        requireField(['21','13D','34F','64','65','90C','90D'].includes(field), 'An unrecognized MT940 tag needs review.');
        if (/^90[CD]$/.test(field)) {
          const m = /^(\d+)([A-Z]{3})(\d+,\d*)$/.exec(value);
          requireField(m && m[2] === st.currency, 'Invalid MT940 movement control or currency.');
          const credit = field === '90C';
          const entries = st.entries.filter(e => credit ? e.amount > 0 : e.amount < 0);
          const scope = st.account + ' · ' + st.number + ' · ' + st.currency;
          check(out,scope,field + ' movement count', integer(m[1]),entries.length,'count');
          check(out,scope,field + ' movement total', mtCents(m[3],m[2]),entries.reduce((n,e) => add(n,Math.abs(e.amount)),0));
        }
      }
    }
    requireField(statements.length, 'No MT940 statement was found.');
    const previous = new Map(), seenStatements = new Set();
    for (const s of statements) {
      requireField(s.account && s.number && s.open !== null && s.close !== null, 'An MT940 statement needs account, statement number, opening and closing balances.');
      const scope = s.account + ' · ' + s.number + ' · ' + s.currency;
      check(out,scope,'Closing ledger',s.close,add(s.open,s.movements));
      requireField(s.openDate <= s.closeDate && /^\d{1,5}(?:\/\d{1,5})?$/.test(s.number),'Statement dates or the statement sequence number are invalid.');
      const duplicate = JSON.stringify([s.account,s.currency,s.number,s.openDate,s.closeDate]);
      if (seenStatements.has(duplicate)) issue(out,'DUPLICATE_STATEMENT',scope,'The same dated statement and page appear twice.');
      seenStatements.add(duplicate);
      const prev = previous.get(s.account + '|' + s.currency);
      const [number,page] = s.number.split('/').map(Number);
      if (s.openTag === '60M' && (!prev || prev.closeTag !== '62M'))
        issue(out,'PAGE_GAP',scope,'Earlier pages are needed to verify this intermediate opening.');
      if (prev && prev.closeTag === '62M' && s.openTag !== '60M')
        issue(out,'PAGE_GAP',prev.account + ' · ' + prev.number + ' · ' + prev.currency,'The next page of this statement is missing.');
      if (prev) {
        const [lastNumber,lastPage] = prev.number.split('/').map(Number);
        if (s.openTag === '60M' && prev.closeTag === '62M') {
          if (number !== lastNumber || page !== lastPage+1) issue(out,'PAGE_GAP',scope,'An intermediate statement page is out of order or missing.');
          check(out,scope,'Carried balance',prev.close,s.open);
        } else if (s.openTag === '60F' && prev.closeTag === '62F' && number === lastNumber+1 && s.openDate >= prev.closeDate) {
          check(out,scope,'Carried balance',prev.close,s.open);
        }
      }
      previous.set(s.account + '|' + s.currency,s);
      for (const e of s.entries) row(out,scope,e.code,e.ref,e.description || 'Statement movement',e.amount);
    }
    for (const last of previous.values()) {
      if (last.closeTag === '62M') issue(out,'PAGE_GAP',last.account + ' · ' + last.number + ' · ' + last.currency,
        'The final page is needed to verify this intermediate closing.');
    }
  }

  // Number of fields occupied by the funds type, counting the type itself.
  function fundsWidth(f, i) {
    switch (f[i] || '') {
      case '': case '0': case '1': case '2': case 'Z': return 1;
      case 'V': return 3;
      case 'S': return 4;
      case 'D': return 2 + 2 * integer(f[i+1]);
      default: throw new Error('An unfamiliar BAI2 funds type needs review.');
    }
  }
  function parseBAI(text, out) {
    const lines = text.trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const file = {groups:0, control:0, closed:false, currencies:new Set()};
    let group, acct, previous, detail;
    function status(fields) {
      for (let i = 0; i < fields.length;) {
        // A physical record may end with a comma after its last complete tuple.
        if (fields[i] === '') { i++; continue; }
        const type = fields[i], raw = fields[i + 1];
        requireField(/^\d{3}$/.test(type), 'A BAI2 status group has an invalid type.');
        requireField(raw !== undefined, 'A BAI2 summary type is missing its amount field.');
        if (raw !== '') {
          const amount = integer(raw,true);
          asCents(amount,acct.scale);
          acct.control = add(acct.control,amount);
          if (['010','015','100','400'].includes(type)) {
            requireField(!(type in acct.status), 'A ledger or total appears twice in one BAI2 account.');
            acct.status[type] = amount;
            if (['100','400'].includes(type) && fields[i+2]) acct.itemCounts[type] = integer(fields[i+2]);
          }
        }
        const width = fundsWidth(fields,i+3);
        requireField(width === 1 || i+3+width <= fields.length,'A BAI2 funds distribution is incomplete.');
        i += 3 + width;
      }
    }
    function monetary(scope,label,expected,observed,scale) {
      check(out,scope,label,asCents(expected,scale),asCents(observed,scale));
    }
    function trailerControl(container,scope,label,declared) {
      if (container.currencies.size === 1) {
        const [currency] = container.currencies;
        monetary(scope,label,declared,container.control,scaleFor(currency));
      } else {
        // A mixed-currency trailer sums native numeric fields as a control hash.
        check(out,scope,label,declared,container.control,'hash');
      }
    }
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const f = raw.replace(/\/$/,'').split(',');
      const t = f[0];
      if (t !== '88' && acct && acct.pending) {
        status(acct.pending);
        acct.pending = null;
      }
      requireField(raw.endsWith('/') || t === '16' || (t === '88' && previous === '16'), 'A BAI2 control or summary record is missing its terminator.');
      requireField(!file.closed && (i > 0 || t === '01'), 'The BAI2 file header or trailer is misplaced.');
      if (t === '01') {
        requireField(!i && f[1] && f[2] && f[8] === '2', 'Expected a single BAI version 2 file header.');
      } else if (t === '02') {
        requireField(!group && !acct, 'A BAI2 group began before the preceding group ended.');
        file.groups++;
        group = {start:i, control:0, accounts:0, currencies:new Set(), currency:f[6] || 'USD', scope:'Group ' + file.groups};
      } else if (t === '03') {
        requireField(group && !acct && f[1], 'A BAI2 account record is misplaced or missing its identifier.');
        const currency = f[2] || group.currency;
        const scale = scaleFor(currency);
        group.currencies.add(currency);
        file.currencies.add(currency);
        group.accounts++;
        acct = {scale,start:i,scope:group.scope + ' · ' + f[1] + ' · ' + currency, control:0, status:{}, itemCounts:{}, credits:0, debits:0, creditCount:0, debitCount:0, entries:0};
        acct.pending = f.slice(3);
      } else if (t === '16') {
        requireField(acct && /^\d{3}$/.test(f[1]), 'A BAI2 detail record is missing its account or type.');
        const n = Number(f[1]);
        requireField(n >= 100 && n <= 699, 'A proprietary or nonmonetary detail code needs a bank-specific direction.');
        const amt = integer(f[2]);
        const offset = 3 + fundsWidth(f,3);
        requireField(offset <= f.length, 'A BAI2 detail funds distribution is incomplete.');
        acct.control = add(acct.control,amt);
        const prop = n < 400 ? 'credits' : 'debits';
        acct[prop] = add(acct[prop],amt);
        acct[n < 400 ? 'creditCount' : 'debitCount']++;
        acct.entries++;
        row(out,acct.scope,'BAI ' + f[1],f[offset] || f[offset+1] || '',f.slice(offset+2).join(',') || 'Bank movement',asCents(n < 400 ? amt : -amt,acct.scale));
        detail = out.rows.at(-1);
      } else if (t === '88') {
        requireField(acct && ['03','16'].includes(previous), 'An orphan BAI2 continuation needs review.');
        if (previous === '03') {
          for (const field of f.slice(1)) acct.pending.push(field);
        }
        else {
          const label = f.slice(1).join(',');
          detail[3] = detail[3] === 'Bank movement' ? label : detail[3] + ' ' + label;
        }
      } else if (t === '49') {
        requireField(acct && group, 'An account trailer has no open account.');
        const declared = integer(f[1],true), s = acct.status;
        monetary(acct.scope,'Account control',declared,acct.control,acct.scale);
        check(out,acct.scope,'Account records',integer(f[2]),i-acct.start+1,'count');
        if (acct.entries) {
          if ('100' in s) monetary(acct.scope,'Total credits',s['100'],acct.credits,acct.scale);
          if ('400' in s) monetary(acct.scope,'Total debits',s['400'],acct.debits,acct.scale);
          for (const [code,count] of [['100',acct.creditCount],['400',acct.debitCount]]) {
            if (code in acct.itemCounts && acct.itemCounts[code] !== count) {
              check(out,acct.scope,code === '100' ? 'Credit items' : 'Debit items',acct.itemCounts[code],count,'count');
            }
          }
        }
        if ('010' in s && '015' in s) {
          const credits = acct.entries ? acct.credits : s['100'] || 0;
          const debits = acct.entries ? acct.debits : s['400'] || 0;
          monetary(acct.scope,'Closing ledger',s['015'],add(add(s['010'],credits),-debits),acct.scale);
        } else issue(out,'NO_BALANCES',acct.scope,'Opening or closing ledger is unavailable.');
        group.control = add(group.control,declared);
        acct = null;
      } else if (t === '98') {
        requireField(group && !acct && group.accounts, 'An open account or empty group precedes the group trailer.');
        const declared = integer(f[1],true);
        trailerControl(group,group.scope,'Group control',declared);
        check(out,group.scope,'Accounts',integer(f[2]),group.accounts,'count');
        check(out,group.scope,'Group records',integer(f[3]),i-group.start+1,'count');
        file.control = add(file.control,declared);
        group = null;
      } else if (t === '99') {
        requireField(!group && file.groups, 'An open or missing group precedes the file trailer.');
        trailerControl(file,'File','File control',integer(f[1],true));
        check(out,'File','Groups',integer(f[2]),file.groups,'count');
        check(out,'File','File records',integer(f[3]),i+1,'count');
        file.closed = true;
      } else throw new Error('Unrecognized BAI2 record.');
      if (t !== '88') previous = t;
    }
    requireField(file.closed, 'The BAI2 file trailer is missing.');
  }

  function validABA(s) {
    if (!/^\d{9}$/.test(s) || /^0{9}$/.test(s)) return false;
    const weights = [3,7,1];
    return Array.from(s).reduce((sum,n,i) => sum + Number(n) * weights[i % 3],0) % 10 === 0;
  }
  function parseACH(text, out) {
    const input = text.replace(/(?:\r?\n)+$/,'');
    const lines = input.includes('\n') ? input.split(/\r?\n/) : (input.match(/[\s\S]{1,94}/g) || []);
    const totals = () => ({credit:0, debit:0, hash:0, entries:0});
    const file = totals(), identifiers = new Set();
    let batch, preceding, batchCount = 0, closed = false, pads = 0;
    function route(s, scope, label) {
      if (!validABA(s)) issue(out,'ABA',scope,label + ' failed its ABA check digit.');
    }
    function controls(line, scope, amounts, fields) {
      for (const [label,prop,unit,from,to] of fields) {
        check(out,scope,label,integer(line.slice(from,to)),amounts[prop],unit);
      }
    }
    const batchFields = [
      ['Entry and addenda count','entries','count',4,10], ['Entry hash','hash','hash',10,20],
      ['Batch debits','debit','cents',20,32], ['Batch credits','credit','cents',32,44]
    ];
    const fileFields = [
      ['Entry and addenda count','entries','count',13,21], ['Entry hash','hash','hash',21,31],
      ['File debits','debit','cents',31,43], ['File credits','credit','cents',43,55]
    ];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      requireField(l.length === 94 && /^[ -~]+$/.test(l), 'Each ACH record must contain exactly 94 ASCII characters, including field padding.');
      const t = l[0];
      if (t !== '7' && preceding) {
        if (preceding.seen !== preceding.count) issue(out,'ADDENDA',batch.scope,'The entry addenda count does not match its detail record.');
        preceding = null;
      }
      if (/^9{94}$/.test(l)) {
        requireField(closed, 'An ACH padding record precedes the file trailer.');
        pads++;
        continue;
      }
      requireField(!closed && (i || t === '1'), 'An ACH record is out of sequence.');
      if (t === '1') {
        requireField(!i && l.startsWith('101') && l.slice(34,40) === '094101', 'Invalid ACH file header or blocking factor.');
        route(l.slice(3,13).trim(),'File','Destination routing number');
        if (l[13] === ' ') route(l.slice(14,23),'File','Origin routing number');
      } else if (t === '5') {
        requireField(!batch && /^(200|220|225)$/.test(l.slice(1,4)), 'Invalid or nested ACH batch header.');
        requireField(/^(PPD|CCD|WEB|TEL|CTX)$/.test(l.slice(50,53)), 'Unsupported ACH entry class. Supported domestic classes are PPD, CCD, CTX, WEB and TEL.');
        const number = l.slice(87,94);
        requireField(/^\d{7}$/.test(number) && /^\d{8}$/.test(l.slice(79,87)), 'Invalid batch identifier or originating DFI.');
        batch = Object.assign(totals(),{number, sec:l.slice(50,53), class:l.slice(1,4), company:l.slice(40,50), dfi:l.slice(79,87), scope:'Batch ' + number, previousTrace:''});
        batchCount++;
      } else if (t === '6') {
        requireField(batch, 'An ACH entry has no open batch.');
        const code = Number(l.slice(1,3));
        const credit = [22,23,24,32,33,34,52,53,54].includes(code);
        requireField(credit || [27,28,29,37,38,39,55].includes(code), 'An ACH transaction code needs review.');
        const amount = integer(l.slice(29,39)), trace = l.slice(79,94);
        route(l.slice(3,12),batch.scope,'Receiving routing number');
        requireField(/^\d{15}$/.test(trace) && trace.startsWith(batch.dfi), 'An entry trace has an invalid origin or length.');
        if (identifiers.has(trace) || (batch.previousTrace && batch.previousTrace >= trace)) issue(out,'TRACE',batch.scope,'A trace number repeats or is out of ascending order.');
        identifiers.add(trace);
        batch.previousTrace = trace;
        if ((credit && batch.class === '225') || (!credit && batch.class === '220')) issue(out,'SERVICE_CLASS',batch.scope,'Entry direction conflicts with its batch service class.');
        if (![22,27,32,37,52,55].includes(code) && amount) issue(out,'ZERO_ENTRY',batch.scope,'A prenote or zero-dollar entry contains a payment amount.');
        requireField(/[01]/.test(l[78]), 'Invalid addenda indicator.');
        const count = batch.sec === 'CTX' ? integer(l.slice(54,58)) : Number(l[78]);
        if ((count > 0) !== (l[78] === '1')) issue(out,'ADDENDA',batch.scope,'The CTX count conflicts with the addenda indicator.');
        preceding = {count, seen:0, trace};
        const p = credit ? 'credit' : 'debit';
        batch[p] = add(batch[p],amount);
        batch.entries++;
        batch.hash = (batch.hash + integer(l.slice(3,11))) % 1e10;
        row(out,batch.scope,credit ? 'ACH credit' : 'ACH debit',trace,l.slice(batch.sec === 'CTX' ? 58 : 54,76).trim() || batch.sec,credit ? amount : -amount);
      } else if (t === '7') {
        requireField(batch && preceding && l.slice(1,3) === '05','An orphan or unsupported ACH addenda type needs review.');
        preceding.seen++;
        if (l.slice(87,94) !== preceding.trace.slice(-7) || integer(l.slice(83,87)) !== preceding.seen) issue(out,'ADDENDA',batch.scope,'Addenda sequence does not match its entry.');
        batch.entries++;
      } else if (t === '8') {
        requireField(batch && batch.entries, 'An ACH batch trailer has no entries.');
        requireField(l.slice(1,4) === batch.class && l.slice(44,54) === batch.company && l.slice(79,87) === batch.dfi && l.slice(87,94) === batch.number, 'ACH batch header and trailer identifiers differ.');
        controls(l,batch.scope,batch,batchFields);
        for (const key of ['entries','debit','credit']) file[key] = add(file[key],batch[key]);
        file.hash = (file.hash + batch.hash) % 1e10;
        batch = null;
      } else if (t === '9') {
        requireField(!batch && batchCount, 'An open or missing ACH batch precedes the file trailer.');
        controls(l,'File',file,fileFields);
        check(out,'File','Batches',integer(l.slice(1,7)),batchCount,'count');
        check(out,'File','Blocks of ten records',integer(l.slice(7,13)),Math.ceil(lines.length / 10),'count');
        closed = true;
      } else throw new Error('Unrecognized ACH record.');
    }
    requireField(closed, 'The ACH file trailer is missing.');
    if (lines.length % 10 || pads >= 10) issue(out,'BLOCK_PADDING','File','File padding must complete the last block of ten records.');
  }

  const api = {create, issue, check, row, decimal, add};
  function reconcile(text, format = 'auto') {
    let out = create('UNKNOWN');
    try {
      requireField(typeof text === 'string' && text.trim(), 'Paste a bank statement or an 835 remittance first.');
      text = text.replace(/^\uFEFF/,'').replace(/\r(?!\n)/g,'\n');
      const first = text.trimStart();
      let chosen = String(format).trim().toUpperCase();
      if (chosen === 'AUTO') {
        if (/^01,/.test(first)) chosen = 'BAI2';
        else if (/^(?::20:|\{[14]:)/.test(first)) chosen = 'MT940';
        else if (/^101/.test(first)) chosen = 'ACH';
        else if (/^(?:ISA|GS|ST|BPR|CLP|SVC|CAS|PLB)[^a-zA-Z0-9]/.test(first)) chosen = '835';
      }
      if (chosen === 'NACHA') chosen = 'ACH';
      requireField(['BAI2','MT940','ACH','835'].includes(chosen), 'Could not identify the statement format.');
      out = create(chosen);
      if (chosen === 'BAI2') parseBAI(text,out);
      if (chosen === 'MT940') parseMT(text,out);
      if (chosen === 'ACH') parseACH(text,out);
      if (chosen === '835') out = get835().parse835(text,api);
    } catch (error) {
      issue(out,'INPUT','File',error.message || 'The input could not be read.');
    }
    return finish(out);
  }
  return {reconcile, validABA, decimal};
});
