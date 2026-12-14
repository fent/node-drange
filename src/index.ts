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
    if (!(a instanceof DRange)) {
      this._addSubRange(toSubRange(a, b));
      return this;
    }

    const left = this.ranges;
    const right = a.ranges;
    const merged: SubRange[] = [];
    let totalLength = 0;
    let i = 0;
    let j = 0;

    const pushMerged = (r: SubRange): void => {
      const last = merged[merged.length - 1];
      if (!last || last.high + 1 < r.low) {
        merged.push(r);
        totalLength += r.length;
      } else if (r.high > last.high) {
        const combined = new SubRange(last.low, r.high);
        totalLength += combined.length - last.length;
        merged[merged.length - 1] = combined;
      }
    };

    while (i < left.length && j < right.length) {
      if (left[i].low <= right[j].low) {
        pushMerged(left[i++]);
      } else {
        pushMerged(right[j++]);
      }
    }
    while (i < left.length) pushMerged(left[i++]);
    while (j < right.length) pushMerged(right[j++]);

    this.ranges = merged;
    this.length = totalLength;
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
      const left = this.ranges;
      const right = a.ranges;
      const result: SubRange[] = [];
      let totalLength = 0;
      let j = 0;

      for (let i = 0; i < left.length; i++) {
        let low = left[i].low;
        const high = left[i].high;

        while (j < right.length && right[j].high < low) {
          j++;
        }

        while (j < right.length && right[j].low <= high) {
          if (right[j].low > low) {
            const part = new SubRange(low, right[j].low - 1);
            result.push(part);
            totalLength += part.length;
          }
          if (right[j].high >= high) {
            low = high + 1;
            break;
          }
          low = right[j].high + 1;
          j++;
        }

        if (low <= high) {
          const rem = low === left[i].low ? left[i] : new SubRange(low, high);
          result.push(rem);
          totalLength += rem.length;
        }
      }

      this.ranges = result;
      this.length = totalLength;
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

    if (a instanceof DRange) {
      const left = this.ranges;
      const right = a.ranges;
      let i = 0;
      let j = 0;

      while (i < left.length && j < right.length) {
        const low = Math.max(left[i].low, right[j].low);
        const high = Math.min(left[i].high, right[j].high);
        if (low <= high) {
          const overlap = new SubRange(low, high);
          newRanges.push(overlap);
          totalLength += overlap.length;
        }
        if (left[i].high < right[j].high) {
          i++;
        } else {
          j++;
        }
      }
    } else if (a != null) {
      const subrange = toSubRange(a, b);
      const ranges = this.ranges;
      let i = lowerBoundByHigh(ranges, subrange.low);
      while (i < ranges.length && ranges[i].low <= subrange.high) {
        const low = Math.max(ranges[i].low, subrange.low);
        const high = Math.min(ranges[i].high, subrange.high);
        const overlap = new SubRange(low, high);
        newRanges.push(overlap);
        totalLength += overlap.length;
        i++;
      }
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
    const result = new Array<number>(this.length);
    let pos = 0;
    for (let r = 0; r < this.ranges.length; r++) {
      const { low, high } = this.ranges[r];
      for (let i = low; i <= high; i++) {
        result[pos++] = i;
      }
    }
    return result;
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
