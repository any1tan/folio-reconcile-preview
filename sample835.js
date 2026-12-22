/* Fictional remittance, without member names, policy numbers or bank details. */
(function (root, build) {
  const text = build();
  if (typeof module === 'object' && module.exports) module.exports = text;
  else root.ReconcileSample835 = text;
})(globalThis, function () {
  function payment(control, payer, paid, claim, charge, allowance, extra) {
    const bpr = ['BPR', 'I', paid, 'C', 'CHK', ...Array(11).fill(''), '20261130'];
    const segments = [
      'ST*835*' + control, bpr.join('*'), 'TRN*1*TRACE' + control + '*1234567890',
      'N1*PR*' + payer, 'N1*PE*Example Billing Office', 'LX*1',
      'CLP*' + claim + '*1*' + charge + '*' + allowance + '**CI*' + claim + 'A',
      'SVC*HC:99213*' + charge + '*' + allowance, ...extra
    ];
    segments.push('SE*' + (segments.length + 1) + '*' + control);
    return segments.join('~\n') + '~';
  }
  return [
    payment('0101', 'Alder Health', '236.25', 'EX101', '315.75', '241.25',
      ['CAS*CO*45*74.50', 'PLB*EXAMPLE*20261231*WO:ADJ8*5']),
    payment('0102', 'Birch Health', '105.80', 'EX102', '147.80', '105.80',
      ['CAS*CO*96*42', 'LQ*HE*N30'])
  ].join('\n');
});
