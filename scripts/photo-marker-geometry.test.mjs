import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateInitialMarkerHeights, photoMarkerDimensions } from '../src/components/photoMarkerGeometry.ts';

test('사진 마커의 썸네일, 스택 프레임, 디오라마 래퍼는 정사각형 크기를 유지합니다', () => {
  assert.deepEqual(photoMarkerDimensions.thumb, { width: 44, height: 44 });
  assert.deepEqual(photoMarkerDimensions.stackFrame, { width: 58, height: 58 });
  assert.deepEqual(photoMarkerDimensions.dioramaWrapper, { width: 92, height: 92 });
});

test('사진 마커의 공통 스타일 치수로 유형별 초기 높이를 계산합니다', () => {
  assert.deepEqual(calculateInitialMarkerHeights(photoMarkerDimensions), {
    drop: 90,
    stack: 102,
    diorama: 92,
  });
});

test('사진 마커의 카드 여백, 꼬리 테두리, 프레임 높이 변경을 초기 높이에 반영합니다', () => {
  const dimensions = {
    ...photoMarkerDimensions,
    card: { padding: 4 },
    tail: { ...photoMarkerDimensions.tail, borderTopWidth: 10 },
    stackFrame: { width: 60, height: 60 },
    dioramaWrapper: { width: 96, height: 96 },
  };

  assert.deepEqual(calculateInitialMarkerHeights(dimensions), {
    drop: 93,
    stack: 105,
    diorama: 96,
  });
});
