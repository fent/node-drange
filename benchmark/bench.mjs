import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withCodSpeed } from '@codspeed/tinybench-plugin';
import { Bench } from 'tinybench';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DRange = require(path.resolve(__dirname, '..'));

// Batch calls in CodSpeed simulation mode so each task amortizes hook/V8 overhead.
const CODSPEED_BATCH = 50;

const defaultAscii = new DRange(32, 126);

// Typical regex character class (`\w` + punctuation).
const wordClass = new DRange()
  .add(48, 57)
  .add(65, 90)
  .add(95)
  .add(97, 122)
  .add(45)
  .add(46);

// Fragmented range with 50 disjoint intervals.
const manyRanges = new DRange();
const otherManyRanges = new DRange();
for (let i = 0; i < 50; i++) {
  manyRanges.add(i * 10, i * 10 + 4);
  otherManyRanges.add(i * 10 + 2, i * 10 + 6);
}

const useCodSpeed = process.argv.includes('--codspeed');
const bench = useCodSpeed
  ? withCodSpeed(new Bench())
  : new Bench({ time: 200 });

const wrap = (fn) =>
  useCodSpeed
    ? () => {
        for (let i = 0; i < CODSPEED_BATCH; i++) fn();
      }
    : fn;

bench.add(
  'add: build word class',
  wrap(() =>
    new DRange().add(48, 57).add(65, 90).add(95).add(97, 122).add(45).add(46),
  ),
);

bench.add(
  'add: 50 disjoint ranges',
  wrap(() => {
    const r = new DRange();
    for (let i = 0; i < 50; i++) r.add(i * 10, i * 10 + 4);
    return r;
  }),
);

bench.add(
  'add: merge two 50-range sets',
  wrap(() => manyRanges.clone().add(otherManyRanges)),
);

bench.add(
  'subtract: negated word class from ASCII',
  wrap(() => defaultAscii.clone().subtract(wordClass)),
);

bench.add(
  'subtract: 50-range set from 50-range set',
  wrap(() => manyRanges.clone().subtract(otherManyRanges)),
);

bench.add(
  'intersect: word class with ASCII',
  wrap(() => defaultAscii.clone().intersect(wordClass)),
);

bench.add(
  'intersect: 50-range set with 50-range set',
  wrap(() => manyRanges.clone().intersect(otherManyRanges)),
);

bench.add(
  'clone: 50-range set',
  wrap(() => manyRanges.clone()),
);

bench.add(
  'index: scan word class',
  wrap(() => {
    let sum = 0;
    for (let i = 0; i < wordClass.length; i++) sum += wordClass.index(i);
    return sum;
  }),
);

bench.add(
  'index: scan 50-range set',
  wrap(() => {
    let sum = 0;
    for (let i = 0; i < manyRanges.length; i++) sum += manyRanges.index(i);
    return sum;
  }),
);

bench.add(
  'numbers: 50-range set',
  wrap(() => manyRanges.numbers()),
);

bench.runSync();
console.table(bench.table());
