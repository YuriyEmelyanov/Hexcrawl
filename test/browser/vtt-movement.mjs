import assert from 'node:assert/strict';
import {openHexcrawlTab} from './hexcrawl-tabs.mjs';

export async function clickVttNeighbor(page, direction) {
  if(await page.locator('[data-author-workspace][data-vtt-panel-root]').count())await openHexcrawlTab(page,'movement');
  const movement = page.locator('#movement, [data-vtt-movement]');
  if (await movement.getAttribute('aria-pressed') !== 'true') {
    if(await movement.isVisible())await movement.click();
    else await page.locator('[data-vtt-tab=hexcrawl]').click();
  }
  // The guest's movement button is below the board on narrow screens.
  // Playwright scrolls to that button before the coordinate click.
  const guestBoard = page.locator('#map');
  if (await guestBoard.count()) await guestBoard.scrollIntoViewIfNeeded();

  const point = await page.evaluate(dir => {
    const vectors = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    const [dq, dr] = vectors[dir];
    const partyKey = document.querySelector('[data-vtt-party]')?.getAttribute('data-vtt-party') ??
      document.querySelector('#position')?.value;
    const [q, r] = partyKey.split(',').map(Number);
    const polygon = document.querySelector(`polygon.hex[data-hex-key="${q+dq},${r+dr}"]:not(.candidate)`);
    if (polygon) {
      const box = polygon.getBoundingClientRect();
      return {x: box.x + box.width / 2, y: box.y + box.height / 2};
    }
    const matrix = document.querySelector('[data-room-layer]')?.getScreenCTM();
    if (!matrix) return null;
    const {x, y} = new DOMPoint(28 * Math.sqrt(3) * (q+dq+(r+dr)/2), 42 * (r+dr)).matrixTransform(matrix);
    return {x, y};
  }, direction);
  assert.ok(point, 'the neighboring hex has screen coordinates');
  await page.mouse.click(point.x, point.y);
}
