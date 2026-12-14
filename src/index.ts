const rangeLength = (low: number, high: number): number => 1 + high - low;

// Private helper class (immutable once constructed).
class SubRange {
  public low: number;
  public high: number;
  public length: number;

  constructor(low: number, high: number) {
    this.low = low;
    this.high = high;
    this.length = rangeLength(low, high);
  }

  toString(): string {
    return this.low === this.high
      ? this.low.toString()
      : `${this.low}-${this.high}`;
  }
}

const toSubRange = (low: number, high?: number): SubRange =>
  new SubRange(low, high === undefined ? low : high);

// First index `i` where `ranges[i].high >= target` (or `ranges.length` if none).
const lowerBoundByHigh = (ranges: SubRange[], target: number): number => {
  let lo = 0;
  let hi = ranges.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (ranges[mid].high < target) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
};

/**
 * For adding/subtracting sets of range of numbers.
 */
class DRange {
  static DRange = DRange;
  static default = DRange;

  private ranges: SubRange[];

  /**
   * The total length of all subranges.
   */
  public length: number;

  /**
   * Creates a new instance of DRange.
   */
  constructor(low?: number, high?: number);
  constructor(drange: DRange);
  constructor(a?: number | DRange, b?: number) {
    if (a instanceof DRange) {
      this.ranges = a.ranges.slice();
      this.length = a.length;
      return;
    }
    this.ranges = [];
    this.length = 0;
    if (a != null) {
      this.add(a, b);
    }
  }

  private _addSubRange(subrange: SubRange): void {
    const ranges = this.ranges;
    const len = ranges.length;

    // Fast path: appending strictly after the last existing range.
    if (len === 0 || ranges[len - 1].high + 1 < subrange.low) {
      ranges.push(subrange);
      this.length += subrange.length;
      return;
    }

    const start = lowerBoundByHigh(ranges, subrange.low - 1);
    let low = subrange.low;
    let high = subrange.high;
    let end = start;
    let removedLength = 0;

    while (end < len && ranges[end].low <= high + 1) {
      if (ranges[end].low < low) low = ranges[end].low;
      if (ranges[end].high > high) high = ranges[end].high;
      removedLength += ranges[end].length;
      end++;
    }

    const merged =
      low === subrange.low && high === subrange.high
        ? subrange
        : new SubRange(low, high);
    ranges.splice(start, end - start, merged);
    this.length += merged.length - removedLength;
  }

  /**
   * Adds a subrange.
   */
  add(low: number, high?: number): this;
  /**
   * Adds all of another DRange's subranges.
   */
  add(drange: DRange): this;
  add(a: number | DRange, b?: number): this {
    if (a instanceof DRange) {
      for (let i = 0; i < a.ranges.length; i++) {
        this._addSubRange(a.ranges[i]);
      }
    } else {
      this._addSubRange(toSubRange(a, b));
    }
    return this;
  }

  private _subtractSubRange(subrange: SubRange): void {
    const ranges = this.ranges;
    const len = ranges.length;
    const start = lowerBoundByHigh(ranges, subrange.low);
    let end = start;
    const replacements: SubRange[] = [];
    let removedLength = 0;
    let addedLength = 0;

    while (end < len && ranges[end].low <= subrange.high) {
      const cur = ranges[end];
      removedLength += cur.length;
      if (cur.low < subrange.low) {
        const leftPart = new SubRange(cur.low, subrange.low - 1);
        replacements.push(leftPart);
        addedLength += leftPart.length;
      }
      if (cur.high > subrange.high) {
        const rightPart = new SubRange(subrange.high + 1, cur.high);
        replacements.push(rightPart);
        addedLength += rightPart.length;
      }
      end++;
    }

    if (end > start) {
      ranges.splice(start, end - start, ...replacements);
      this.length += addedLength - removedLength;
    }
  }

  /**
   * Subtracts a subrange.
   */
  subtract(low?: number, high?: number): this;
  /**
   * Subtracts all of another DRange's subranges.
   */
  subtract(drange: DRange): this;
  subtract(a?: number | DRange, b?: number): this {
    if (a instanceof DRange) {
      for (let i = 0; i < a.ranges.length; i++) {
        this._subtractSubRange(a.ranges[i]);
      }
    } else if (a != null) {
      this._subtractSubRange(toSubRange(a, b));
    }
    return this;
  }

  /**
   * Keep only subranges that overlap the given subrange.
   */
  intersect(low?: number, high?: number): this;
  /**
   * Intersect all of another DRange's subranges.
   */
  intersect(drange: DRange): this;
  intersect(a?: number | DRange, b?: number): this {
    const newRanges: SubRange[] = [];
    let totalLength = 0;
    const ranges = this.ranges;
    const intersectSubRange = (subrange: SubRange): void => {
      let i = lowerBoundByHigh(ranges, subrange.low);
      while (i < ranges.length && ranges[i].low <= subrange.high) {
        const low = Math.max(ranges[i].low, subrange.low);
        const high = Math.min(ranges[i].high, subrange.high);
        const overlap = new SubRange(low, high);
        newRanges.push(overlap);
        totalLength += overlap.length;
        i++;
      }
    };

    if (a instanceof DRange) {
      for (let i = 0; i < a.ranges.length; i++) {
        intersectSubRange(a.ranges[i]);
      }
    } else if (a != null) {
      intersectSubRange(toSubRange(a, b));
    }
    this.ranges = newRanges;
    this.length = totalLength;
    return this;
  }

  /**
   * Get the number at the specified index.
   */
  index(index: number): number {
    let i = 0;
    while (i < this.ranges.length && this.ranges[i].length <= index) {
      index -= this.ranges[i].length;
      i++;
    }
    return this.ranges[i].low + index;
  }

  toString(): string {
    return `[ ${this.ranges.join(', ')} ]`;
  }

  /**
   * Clones the drange, so that changes to it are not reflected on its clone.
   */
  clone(): this {
    return new DRange(this) as this;
  }

  /**
   * Get contained numbers.
   */
  numbers(): number[] {
    return this.ranges.reduce((result, subrange) => {
      let i = subrange.low;
      while (i <= subrange.high) {
        result.push(i);
        i++;
      }
      return result;
    }, [] as number[]);
  }

  /**
   * Get copy of subranges.
   */
  subranges(): DRange.SubRange[] {
    return this.ranges.map((subrange) => ({
      low: subrange.low,
      high: subrange.high,
      length: subrange.length,
    }));
  }
}

namespace DRange {
  export interface SubRange {
    low: number;
    high: number;
    length: number;
  }
}

// Statically recognizable exports for Node.js cjs-module-lexer (ESM named import support)
module.exports = DRange;
module.exports.default = DRange;
module.exports.DRange = DRange;

export = DRange;
