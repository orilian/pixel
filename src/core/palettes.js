const isAutoPalette = (value) => value === 'auto' || /^[0-9]+$/.test(value)
const palettes = {
  dusk: '221b40 493369 794997 b36199 e47b91 ffa078 ffd181 fff1c2'.split(' '),
  game: ['113e39', '37775c', '92b65d', 'e1eea4'],
  mono: ['161620', '50505a', '898992', 'c5c5ca', 'ffffff'],
}
for (const [id, title, hex] of [
  [
    'berry',
    '莓果奶霜',
    '3a2544 683759 a34966 da577e f58f98 f7bdac ffe3c6 fff7dc 5d525f 78989a b8d8b2 e7eac5',
  ],
  [
    'mist',
    '青瓷烟雨',
    '102735 27424e 426566 618880 80aa99 b1cdb9 dce5ce f9f4dc 85443c bf7052 e8b77e ffdfa8',
  ],
  [
    'forest',
    '苔原森林',
    '15232a 223e40 31534b 47754c 77a047 acc757 dce880 f9edb4 563846 925139 bf7940 e4a153 7d8094 a3bcbb d2e3de fff7e0',
  ],
  [
    'neon',
    '霓虹街区',
    '100c26 271850 4c2480 8433bd c257f0 ff3990 ff786d ffd26f fff4ba 134884 206cce 35b5ff 63faed 24ac96 995684 f9dbff',
  ],
  [
    'ocean',
    '深海珊瑚',
    '0d1b36 192d53 204a79 2879a4 32abc1 5ed9cc 9ce7d9 e6fff2 803b56 c2555b f58368 ffc487',
  ],
  [
    'sand',
    '荒漠铜影',
    '231c28 47313d 72444a 984e36 b96a3c ec9750 f4c477 ffeaaa fff9df 394152 687184 9cabaa',
  ],
  ['ice', '冰川蓝', '101730 20355a 285586 4880ac 75a9cf a5d5e8 d2f2f7 f8ffff'],
  ['paper', '黑白刻印', '13131a fffdf5'],
  [
    'bead',
    '通用拼豆',
    '17181f 40414d 707786 a3abb2 d7d9d6 ffffff 542e2a 965443 c58258 f2b58d ffdbb2 fff0da 861f37 cf2f41 ff5550 ff946d ef751e ffaf36 ffd43b fff495 9e4b70 ed608f ff9bc5 ffd5e6 513783 8051b5 b880d8 e1b4f5 222859 294194 266bd6 489bef 85c5f3 c3e5ff 145164 138591 1fc3c5 64e2d5 abf7ee 174636 20844d 43ba65 87dd8b c6f1a0 526032 88a435 bed643 e7f893',
  ],
]) {
  const colors = (palettes[id] = hex.split(' '))
  document
    .getElementById('fixedPalettes')
    .append(new Option(title + ' · ' + colors.length + ' 色', id))
}
