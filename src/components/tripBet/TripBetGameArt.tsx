import { memo } from 'react';
import Svg, { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../../theme/ThemeContext';
import type { BetGame } from '../../domain/tripBet';
import { View } from 'react-native';
import { AnimalCharacter, type AnimalKind } from '../characters/AnimalCharacter';

/** 로비 게임 카드 그림(구성안 v2 §2, 높이 70 안). 꺼진 카드는 카드 쪽에서 투명도로 흐린다 */
export const TripBetGameArt = memo(function TripBetGameArt({ game }: { game: BetGame }) {
  const { theme } = useTheme();
  const c = theme.betSlices;
  const line = theme.betLadderLine;
  if (game === 'roulette') {
    const r = 30;
    return (
      <Svg width={70} height={70} viewBox="0 0 70 70">
        <G transform="translate(35 37)">
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a0 = (i * Math.PI) / 3 - Math.PI / 2;
            const a1 = a0 + Math.PI / 3;
            return (
              <Path
                key={i}
                d={`M0 0L${r * Math.cos(a0)} ${r * Math.sin(a0)}A${r} ${r} 0 0 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)}Z`}
                fill={c[i]}
                stroke={theme.betWhite}
                strokeWidth={1.5}
              />
            );
          })}
          <Circle r={7} fill={theme.betWhite} stroke={c[0]} strokeWidth={2} />
        </G>
        <Path d="M29 0h12l-6 10z" fill={theme.betWhite} stroke={theme.betInk} strokeWidth={1} />
      </Svg>
    );
  }
  if (game === 'race') {
    // 흙길 3레인 + 결승선 + 캐릭터 3(너구리·여우·곰), §4-2
    const runners: { kind: AnimalKind; x: number; y: number; color: string; face: 'first' | 'push' | 'normal' }[] = [
      { kind: 'raccoon', x: 6, y: 22, color: c[0], face: 'normal' },
      { kind: 'fox', x: 42, y: 12, color: c[2], face: 'first' },
      { kind: 'bear', x: 78, y: 28, color: c[4], face: 'push' },
    ];
    return (
      <View style={{ width: 112, height: 70 }}>
        <Svg width={112} height={70} viewBox="0 0 112 70" style={{ position: 'absolute' }}>
          <Rect x={2} y={2} width={108} height={66} rx={10} fill={theme.betTrack} />
          <Path d="M38 2v66M74 2v66" stroke={theme.betTrackLine} strokeWidth={2} />
          <Path d="M2 10h108" stroke={theme.betInk} strokeWidth={4} strokeDasharray="4 4" />
        </Svg>
        {runners.map((r) => (
          <View key={r.kind} style={{ position: 'absolute', left: r.x, top: r.y }}>
            <AnimalCharacter kind={r.kind} size={26} color={r.color} face={r.face} />
          </View>
        ))}
      </View>
    );
  }
  if (game === 'ladder') {
    return (
      <Svg width={90} height={66} viewBox="0 0 90 66" fill="none">
        <Path d="M15 4v58M45 4v58M75 4v58M15 18h30M45 30h30M15 44h30" stroke={line} strokeWidth={3} strokeLinecap="round" />
        <Path d="M45 4v26h30v32" stroke={c[2]} strokeWidth={4} strokeLinecap="round" />
      </Svg>
    );
  }
  return (
    <Svg width={100} height={66} viewBox="0 0 100 66">
      {[0, 1, 2].map((i) => (
        <G key={i} transform={`translate(${8 + i * 30} ${i === 1 ? 4 : 12}) rotate(${[-8, 0, 8][i]} 13 20)`}>
          <Rect width={26} height={40} rx={5} fill={i === 1 ? theme.betBuyBg : c[3]} stroke={i === 1 ? theme.betBuyEdge : theme.betWhite} strokeWidth={2} />
          <SvgText x={13} y={25} textAnchor="middle" fontSize={11} fontWeight="800" fill={i === 1 ? theme.betBuyText : theme.betInk}>
            {i === 1 ? '사요' : '?'}
          </SvgText>
        </G>
      ))}
    </Svg>
  );
});
