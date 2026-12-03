function squareDimensions(size: number) {
  return { width: size, height: size };
}

export const photoMarkerDimensions = {
  wrapper: { paddingTop: 30, paddingBottom: 2 },
  card: { padding: 3 },
  thumb: squareDimensions(44),
  tail: { height: 0, marginTop: -1, borderTopWidth: 9 },
  stackWrapper: { paddingTop: 32, paddingBottom: 4 },
  stackFrame: squareDimensions(58),
  dioramaWrapper: squareDimensions(92),
};

export function calculateInitialMarkerHeights(dimensions: typeof photoMarkerDimensions) {
  const { wrapper, card, thumb, tail, stackWrapper, stackFrame, dioramaWrapper } = dimensions;
  // 꼬리의 실제 높이에는 삼각형을 그리는 위쪽 테두리와 겹침 여백이 반영됩니다.
  const tailHeight = Math.max(tail.height, tail.borderTopWidth) + tail.marginTop;

  return {
    drop: wrapper.paddingTop + thumb.height + 2 * card.padding + tailHeight + wrapper.paddingBottom,
    stack: stackWrapper.paddingTop + stackFrame.height + tailHeight + stackWrapper.paddingBottom,
    diorama: dioramaWrapper.height,
  };
}
