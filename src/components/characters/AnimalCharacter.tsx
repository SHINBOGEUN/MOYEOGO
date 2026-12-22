import { memo, type ReactNode } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

/**
 * 모닥불 친구들 8종(구성안 여행내기 §4-2 v2). 40×46 기본 도형만, 둥근 머리 + 작은 몸 공통 체형.
 * 다른 화면에서도 쓰도록 게임과 분리했다. color = 목도리(사람 색), pose = 다리·팔 2동작, face = 표정.
 * 동물 몸 색은 그림 고정색(테마와 무관, 사진 위 고정색과 같은 예외).
 */
export type AnimalKind = 'raccoon' | 'rabbit' | 'bear' | 'fox' | 'penguin' | 'frog' | 'cat' | 'duck';
export type AnimalFace = 'normal' | 'push' | 'tired' | 'first' | 'last';

export const ANIMAL_KINDS: readonly AnimalKind[] = ['raccoon', 'rabbit', 'bear', 'fox', 'penguin', 'frog', 'cat', 'duck'];
export const ANIMAL_LABEL: Readonly<Record<AnimalKind, string>> = {
  raccoon: '너구리', rabbit: '토끼', bear: '곰', fox: '여우', penguin: '펭귄', frog: '개구리', cat: '고양이', duck: '오리',
};

/** 몸 c / 테두리·발 d / 배·주둥이 b */
const PALETTE: Readonly<Record<AnimalKind, { c: string; d: string; b: string }>> = {
  raccoon: { c: '#8D939C', d: '#5E646C', b: '#EEE9DF' },
  rabbit: { c: '#FFFFFF', d: '#B9C0C6', b: '#FFE0E8' },
  bear: { c: '#9A6A43', d: '#6E4A2D', b: '#EBCDA4' },
  fox: { c: '#E0763A', d: '#A9501F', b: '#FFF4E6' },
  penguin: { c: '#2A3F57', d: '#162536', b: '#FFFFFF' },
  frog: { c: '#79B85A', d: '#4F8A39', b: '#E4F3C8' },
  cat: { c: '#E8C46A', d: '#B8913A', b: '#FFF6DC' },
  duck: { c: '#F4D35E', d: '#C99E22', b: '#FFF8D8' },
};
const INK = '#2B1D14';
const PINK = '#F08AA0';
const BEAK = '#F08A24';
const TEAR = '#7FC8F0';
const TEAR_EDGE = '#4A9BC8';
const STAR = '#F3C94E';
const STAR_EDGE = '#B8913A';
const MASK = '#4A4F57';
const WHITE = '#FFFFFF';
const SCARF_EDGE = 'rgba(0,0,0,0.25)';
const SPEED_LINE = 'rgba(255,255,255,0.9)';

function ears(kind: AnimalKind, K: { c: string; d: string; b: string }): ReactNode {
  const edge = { stroke: K.d, strokeWidth: 0.8 };
  switch (kind) {
    case 'raccoon':
      return <G><Circle cx={10.5} cy={7.5} r={4.2} fill={K.d} /><Circle cx={29.5} cy={7.5} r={4.2} fill={K.d} /></G>;
    case 'rabbit':
      return (
        <G>
          <Ellipse cx={14} cy={3} rx={3.6} ry={9} transform="rotate(-10 14 3)" fill={K.c} {...edge} />
          <Ellipse cx={26} cy={3} rx={3.6} ry={9} transform="rotate(10 26 3)" fill={K.c} {...edge} />
          <Ellipse cx={14} cy={3} rx={1.6} ry={6} transform="rotate(-10 14 3)" fill={K.b} />
          <Ellipse cx={26} cy={3} rx={1.6} ry={6} transform="rotate(10 26 3)" fill={K.b} />
        </G>
      );
    case 'bear':
      return (
        <G>
          <Circle cx={10} cy={8} r={5} fill={K.c} {...edge} /><Circle cx={30} cy={8} r={5} fill={K.c} {...edge} />
          <Circle cx={10} cy={8} r={2.4} fill={K.b} /><Circle cx={30} cy={8} r={2.4} fill={K.b} />
        </G>
      );
    case 'fox':
      return (
        <G>
          <Path d="M8 13L10 0L18 7Z" fill={K.c} {...edge} /><Path d="M32 13L30 0L22 7Z" fill={K.c} {...edge} />
          <Path d="M10 3L10.6 0.5L12.5 2.5Z" fill={INK} /><Path d="M30 3L29.4 .5L27.5 2.5Z" fill={INK} />
        </G>
      );
    case 'frog':
      return <G><Circle cx={13.5} cy={7} r={5.6} fill={K.c} {...edge} /><Circle cx={26.5} cy={7} r={5.6} fill={K.c} {...edge} /></G>;
    case 'cat':
      return (
        <G>
          <Path d="M8.5 12L10 0.5L17.5 6Z" fill={K.c} {...edge} /><Path d="M31.5 12L30 .5L22.5 6Z" fill={K.c} {...edge} />
          <Path d="M10.5 8L11 3.5L14.5 6Z" fill="#F4B4C0" /><Path d="M29.5 8L29 3.5L25.5 6Z" fill="#F4B4C0" />
        </G>
      );
    case 'duck':
      return <Path d="M19 4.5Q18 0 21.5 1Q19.5 2 21 4.5" fill={K.c} {...edge} />;
    default:
      return null;
  }
}

function muzzle(kind: AnimalKind, K: { c: string; d: string; b: string }): ReactNode {
  switch (kind) {
    case 'raccoon':
      return (
        <G>
          <Ellipse cx={20} cy={15.5} rx={11} ry={4.6} fill={MASK} />
          <Ellipse cx={20} cy={21} rx={4.6} ry={3.2} fill={K.b} />
          <Ellipse cx={20} cy={19.3} rx={1.6} ry={1.1} fill={INK} />
        </G>
      );
    case 'rabbit':
      return <Ellipse cx={20} cy={20} rx={1.4} ry={1} fill={PINK} />;
    case 'bear':
      return <G><Ellipse cx={20} cy={20.5} rx={5} ry={4} fill={K.b} /><Ellipse cx={20} cy={18.8} rx={1.8} ry={1.2} fill={INK} /></G>;
    case 'fox':
      return <G><Path d="M9 17Q13 25 20 22Q27 25 31 17Q27 21 20 19Q13 21 9 17Z" fill={K.b} /><Ellipse cx={20} cy={19} rx={1.6} ry={1.1} fill={INK} /></G>;
    case 'penguin':
      return <G><Ellipse cx={20} cy={17.5} rx={9} ry={8.6} fill={K.b} /><Path d="M17.5 19.5L22.5 19.5L20 22.5Z" fill={BEAK} /></G>;
    case 'cat':
      return (
        <G>
          <Ellipse cx={20} cy={19.5} rx={1.3} ry={0.9} fill={PINK} />
          <Path d="M9 19L4 18M9 21L4 22M31 19L36 18M31 21L36 22" stroke={K.d} strokeWidth={0.7} />
        </G>
      );
    case 'duck':
      return <Ellipse cx={20} cy={21} rx={6} ry={3} fill={BEAK} stroke="#C4661A" strokeWidth={0.6} />;
    default:
      return null;
  }
}

function faceParts(kind: AnimalKind, face: AnimalFace): ReactNode {
  const frog = kind === 'frog';
  const [ex1, ex2, ey] = frog ? [13.5, 26.5, 7] : [15.5, 24.5, 15];
  const hasMouth = kind !== 'penguin' && kind !== 'duck';
  const my = frog ? 22 : 23;
  const pupil = kind === 'raccoon' ? '#111111' : INK;
  const dot = (x: number) => (
    <G key={x}>
      <Circle cx={x} cy={ey} r={1.9} fill={pupil} />
      <Circle cx={x - 0.6} cy={ey - 0.6} r={0.6} fill={WHITE} />
    </G>
  );
  const whites = frog ? <G><Circle cx={ex1} cy={ey} r={3.4} fill={WHITE} /><Circle cx={ex2} cy={ey} r={3.4} fill={WHITE} /></G> : null;
  if (face === 'first') {
    return (
      <G>
        {whites}
        <Path d={`M${ex1 - 1.8} ${ey + 1}Q${ex1} ${ey - 1.6} ${ex1 + 1.8} ${ey + 1}M${ex2 - 1.8} ${ey + 1}Q${ex2} ${ey - 1.6} ${ex2 + 1.8} ${ey + 1}`} stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        {hasMouth ? <Path d={`M16.5 ${my - 1.5}Q20 ${my + 3} 23.5 ${my - 1.5}Z`} fill={INK} /> : null}
        <Path d="M34 1l1 2.4 2.5.3-1.9 1.6.6 2.5-2.2-1.3-2.2 1.3.6-2.5-1.9-1.6 2.5-.3z" fill={STAR} stroke={STAR_EDGE} strokeWidth={0.5} />
      </G>
    );
  }
  if (face === 'tired') {
    return (
      <G>
        {whites}
        <Path d={`M${ex1 - 1.8} ${ey}H${ex1 + 1.8}M${ex2 - 1.8} ${ey}H${ex2 + 1.8}`} stroke={INK} strokeWidth={1.4} strokeLinecap="round" />
        {hasMouth ? <Path d={`M17 ${my}q1 -1 2 0q1 1 2 0q1 -1 2 0`} stroke={INK} strokeWidth={1.1} fill="none" /> : null}
        <Path d="M33 7q2 3 0 4.5q-2 -1.5 0 -4.5z" fill={TEAR} stroke={TEAR_EDGE} strokeWidth={0.5} />
      </G>
    );
  }
  if (face === 'last') {
    return (
      <G>
        {whites}
        {dot(ex1)}
        {dot(ex2)}
        <Ellipse cx={ex1} cy={ey + 3.6} rx={1} ry={1.8} fill={TEAR} />
        <Ellipse cx={ex2} cy={ey + 3.6} rx={1} ry={1.8} fill={TEAR} />
        {hasMouth ? <Path d={`M17.5 ${my + 1}Q20 ${my - 1.5} 22.5 ${my + 1}`} stroke={INK} strokeWidth={1.3} fill="none" strokeLinecap="round" /> : null}
      </G>
    );
  }
  if (face === 'push') {
    return (
      <G>
        {whites}
        {dot(ex1)}
        {dot(ex2)}
        <Path d={`M${ex1 - 2.5} ${ey - 4}L${ex1 + 2} ${ey - 2.6}M${ex2 + 2.5} ${ey - 4}L${ex2 - 2} ${ey - 2.6}`} stroke={INK} strokeWidth={1.3} strokeLinecap="round" />
        {hasMouth ? <Ellipse cx={20} cy={my} rx={1.7} ry={1.5} fill={INK} /> : null}
        <Path d="M2 30v8M5 33v7M35 30v8M38 33v7" stroke={SPEED_LINE} strokeWidth={1.2} strokeLinecap="round" />
      </G>
    );
  }
  return (
    <G>
      {whites}
      {dot(ex1)}
      {dot(ex2)}
      {hasMouth ? <Path d={`M17.5 ${my - 1}Q20 ${my + 1.2} 22.5 ${my - 1}`} stroke={INK} strokeWidth={1.2} fill="none" strokeLinecap="round" /> : null}
    </G>
  );
}

export type AnimalCharacterProps = {
  kind: AnimalKind;
  /** 그림 폭(px). 높이 = 폭 × 46/40 */
  size: number;
  /** 목도리 색(사람 색) */
  color: string;
  face?: AnimalFace;
  pose?: 0 | 1;
};

export const AnimalCharacter = memo(function AnimalCharacter({ kind, size, color, face = 'normal', pose = 0 }: AnimalCharacterProps) {
  const K = PALETTE[kind];
  const legs = pose ? [[22, 40, 5, 4], [13, 41, 5, 6]] : [[13, 40, 5, 4], [22, 41, 5, 6]];
  const ay = pose ? [-2, 2] : [2, -2];
  return (
    <Svg width={size} height={(size * 46) / 40} viewBox="0 0 40 46">
      {legs.map(([x, y, w, h], i) => <Rect key={i} x={x} y={y} width={w} height={h} rx={2.4} fill={K.d} />)}
      <Ellipse cx={9.5} cy={33 + ay[0]} rx={3} ry={4} fill={K.c} stroke={K.d} strokeWidth={0.8} />
      <Ellipse cx={30.5} cy={33 + ay[1]} rx={3} ry={4} fill={K.c} stroke={K.d} strokeWidth={0.8} />
      <Ellipse cx={20} cy={35} rx={9.5} ry={8} fill={K.c} stroke={K.d} strokeWidth={0.8} />
      <Ellipse cx={20} cy={36.5} rx={5.5} ry={5} fill={K.b} />
      <Rect x={10} y={26} width={20} height={4.5} rx={2.2} fill={color} stroke={SCARF_EDGE} strokeWidth={0.6} />
      <Rect x={23.5} y={28} width={4} height={7} rx={1.5} fill={color} stroke={SCARF_EDGE} strokeWidth={0.6} />
      {ears(kind, K)}
      <Circle cx={20} cy={16} r={12} fill={K.c} stroke={K.d} strokeWidth={0.8} />
      {muzzle(kind, K)}
      {faceParts(kind, face)}
    </Svg>
  );
});
