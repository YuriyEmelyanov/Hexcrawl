export type RegionHeightLevel = 1 | 2 | 3;

export type RiverTouchHeight = {
  endpointType: 'start' | 'end';
  touchingHeight?: RegionHeightLevel;
  fullness?: number;
};

/**
 * Prefers height one when a full river flows into a height-one neighbour;
 * otherwise prefers a source region one level above its highest downstream neighbour.
 * A mixed set of incoming and outgoing rivers must use the normal constraints.
 */
export function getOnlyOutgoingRiversPreferredHeight(
  touches: RiverTouchHeight[]
): RegionHeightLevel | undefined {
  if (touches.length === 0 || touches.some((touch) => touch.endpointType !== 'start')) {
    return undefined;
  }

  if (touches.some((touch) => touch.touchingHeight === 1 && (touch.fullness ?? 0) >= 3)) {
    return 1;
  }

  const knownHeights = touches
    .map((touch) => touch.touchingHeight)
    .filter((height): height is RegionHeightLevel => height !== undefined);
  if (knownHeights.length === 0) return undefined;

  return Math.min(3, Math.max(...knownHeights) + 1) as RegionHeightLevel;
}

export type RiverHeightConstraint = {
  minHeight?: RegionHeightLevel;
  maxHeight?: RegionHeightLevel;
  preferredHeight?: RegionHeightLevel;
  reasons: string[];
};

/** Translate accepted river contacts into the elevation limits for a candidate. */
export function getRiverBiomeHeightConstraint(
  touches: (RiverTouchHeight & {riverId: number})[]
): RiverHeightConstraint {
  let minHeight: RegionHeightLevel | undefined;
  let maxHeight: RegionHeightLevel | undefined;
  const reasons: string[] = [];
  for (const { endpointType, touchingHeight, riverId } of touches) {
    if (!touchingHeight) continue;
    if (endpointType === 'end') {
      maxHeight = Math.min(maxHeight ?? touchingHeight, touchingHeight) as RegionHeightLevel;
      reasons.push(`incoming river ${riverId}: new height <= ${touchingHeight}`);
    }
    if (endpointType === 'start') {
      minHeight = Math.max(minHeight ?? touchingHeight, touchingHeight) as RegionHeightLevel;
      reasons.push(`outgoing river ${riverId}: new height >= ${touchingHeight}`);
    }
  }
  const preferredHeight = getOnlyOutgoingRiversPreferredHeight(touches);
  if (preferredHeight !== undefined) reasons.push(`only outgoing rivers: prefer height ${preferredHeight}`);
  return { minHeight, maxHeight, preferredHeight, reasons };
}
