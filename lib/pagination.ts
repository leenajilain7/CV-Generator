export function paginateBlocks(heights: number[], firstPageCapacity: number, pageCapacity: number): number[][] {
  const pages: number[][] = [[]];
  let remaining = firstPageCapacity;
  heights.forEach((height, index) => {
    if (pages[pages.length - 1].length > 0 && height > remaining) {
      pages.push([]);
      remaining = pageCapacity;
    }
    pages[pages.length - 1].push(index);
    remaining -= height;
  });
  return pages;
}
