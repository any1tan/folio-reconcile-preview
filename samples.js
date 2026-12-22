// Fictional local examples; no routing query or external lookup is performed.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./sample835.js'));
  else root.ReconcileSamples = factory(root.ReconcileSample835);
})(globalThis, function (sample835) {
  const BAI2 = [
    '01,NORTHBANK,LEDGER,261130,1630,01,,,2/',
    '02,LEDGER,NORTHBANK,1,261130,1630,USD,2/',
    '03,OPERATING-04,USD,010,1248000,,,015,1352425,,/',
    '88,100,112425,3,,400,8000,1,/',
    '16,195,23625,,ALD-103,,Alder Health/',
    '16,195,10580,,BIR-211,,Birch Health/',
    '16,195,78220,,INV-640,,Harbor Print/',
    '16,495,8000,,OPS-018,,Courier settlement/',
    '49,2841275,7/',
    '98,2841275,1,9/',
    '99,2841275,1,11/'
  ].join('\n');
  const MT940 = [
    ':20:NOV30-OPERATING', ':25:OPERATING-04', ':28C:117/1', ':60F:C261129USD12480,00',
    ':61:2611301130C236,25NTRFALD-103', ':86:Alder Health',
    ':61:2611301130C105,80NTRFBIR-211', ':86:Birch Health',
    ':61:2611301130C782,20NTRFINV-640', ':86:Harbor Print',
    ':61:2611301130D80,00NTRFOPS-018', ':86:Courier settlement',
    ':62F:C261130USD13524,25'
  ].join('\n');
  function achSample() {
    const pad = (v,len) => String(v).padStart(len,'0');
    const text = (v,len) => v.padEnd(len,' ');
    const amount = (v,len=12) => pad(v,len);
    const company = '1234567890', dfi = '02100002', number = '0000001';
    const records = [
      '101 021000021 0110000152611301630A094101' + text('NORTH BANK',23) + text('PAPER LEDGER',23) + 'NOV30   ',
      '5200' + text('PAPER LEDGER',16) + text('',20) + company + 'CCD' + text('SETTLEMENT',10) + 'NOV 30' + '261130' + '   1' + dfi + number
    ];
    function entry(code,routing,cents,name,seq) {
      return '6' + code + routing + text('SAMPLE' + seq,17) + amount(cents,10) + text('INV-' + seq,15) + text(name,22) + '  0' + dfi + pad(seq,7);
    }
    records.push(entry('22','021000021',23625,'ALDER HEALTH',1),entry('27','011000015',8000,'COURIER SETTLEMENT',2));
    const hash = pad(2100002 + 1100001,10);
    records.push('8200' + '000002' + hash + amount(8000) + amount(23625) + company + text('',25) + dfi + number);
    records.push('9' + '00000100000100000002' + hash + amount(8000) + amount(23625) + text('',39));
    while (records.length % 10) records.push('9'.repeat(94));
    return records.join('\n');
  }
  return {BAI2, MT940, ACH:achSample(), '835':sample835};
});
