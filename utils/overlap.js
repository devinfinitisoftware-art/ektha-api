// [aStart,aEnd) overlaps [bStart,bEnd)?
export function isOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}
