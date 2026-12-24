import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, Pressable, View, useWindowDimensions } from 'react-native';
import type { TripPhoto } from '../domain/models';
import { groupTripPhotosByDate, pickDayHighlights, type PhotoDaySection } from '../domain/photoDate';
import { captionView, dayMoreLabel, photoAccessibilityLabel } from '../domain/photoNoteView';
import { NOTE, PHOTO } from '../theme/typography';
import { PhotoOrSky, TopShade } from './BParts';
import { useReduceMotion } from './GlassButton';
import { GlassText as Text } from './GlassText';
import { SmallAction } from './ScreenActions';
import { usePhotoNoteStyles } from './PhotoNote.styles';

// 여행 상세 사진 구역 날짜별 (작업지시 261223_59c, 구성안 2-1·2-3). 계산은 photoDate·photoNoteView만, 여기서는 그리기만.

/** 날짜 모르는 묶음 제목 아래: 날짜 정하기 버튼 / 안내 글 / 없음(서버 옛것) — 구성안 5-3 */
export type DateHint = 'button' | 'text' | 'none';

type Common = {
  photos: TripPhoto[];
  dateRange: string;
  coverPhotoId?: string;
  groupShared: boolean;
  myName?: string;
  dateHint: DateHint;
  /** 그날(또는 날짜 모름) 자리에서 사진 모두 보기. key 없으면 맨 위 */
  onOpenAll: (sectionKey?: string) => void;
  /** "날짜 정하기"(모두 보기의 여러 장 고르기 — 59d) */
  onSetDates?: () => void;
};

/** 접은 화면 "첫째 날 사진 14장 모두 보기"가 한 줄에 안 들어갈 때(폭 360·글자 1.3배) 짧게 */
function useShortMore(width: number) {
  const { fontScale } = useWindowDimensions();
  return width * (1 / Math.max(1, fontScale)) < 340;
}

function DayHead({ section, first, dateHint, onSetDates, wide }: { section: PhotoDaySection; first: boolean; dateHint: DateHint; onSetDates?: () => void; wide?: boolean }) {
  const styles = usePhotoNoteStyles();
  return (
    <View style={[wide ? styles.wideDayHead : styles.dayHead, styles.bodyLeft, !wide && { marginTop: first ? NOTE.dayTitleFirstTop : NOTE.dayTitleTop }]}>
      <Text style={[styles.section, styles.textLeft]} accessibilityRole="header">{section.title}</Text>
      {section.subtitle ? <Text style={[styles.dayDate, styles.textLeft]}>{section.subtitle}</Text> : null}
      {section.kind === 'unknown' && dateHint === 'button' && onSetDates ? (
        <SmallAction label="날짜 정하기" accent floating={false} onPress={onSetDates} style={[styles.dayHint, styles.actionLeft]} />
      ) : section.kind === 'unknown' && dateHint !== 'none' ? (
        <Text style={[styles.small, styles.textLeft, styles.dayHint]}>날짜는 모임장이나 권한을 받은 멤버가 정할 수 있어요</Text>
      ) : null}
    </View>
  );
}

/** 사진 1장(화면 끝까지, 가로 1.85:1·세로 1:1) + 아래 한마디·쓴 사람 */
function Scene({ photo, width, dayTitle, groupShared, myName, onPress }: {
  photo: TripPhoto; width: number; dayTitle?: string; groupShared: boolean; myName?: string; onPress: () => void;
}) {
  const styles = usePhotoNoteStyles();
  const [ratio, setRatio] = useState<number | undefined>(photo.width && photo.height ? photo.height / photo.width : undefined);
  const height = Math.round(ratio !== undefined && ratio > 1 ? width : width / PHOTO.sceneAspect);
  const view = captionView(photo, groupShared, myName);
  return (
    <View style={styles.scene}>
      <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={photoAccessibilityLabel(dayTitle, view)} accessibilityHint="크게 보기">
        {photo.uri ? (
          <Image source={{ uri: photo.uri }} style={[styles.sceneImage, { width, height }]} resizeMode="cover" accessibilityIgnoresInvertColors
            onLoad={(event) => {
              const { width: w, height: h } = event.nativeEvent.source;
              if (w && h) setRatio(h / w);
            }} />
        ) : <View style={[styles.sceneImage, { width, height }]} />}
      </Pressable>
      {view.text ? (
        <View style={styles.sceneText} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Text style={[styles.caption, styles.textLeft]}>{view.text}</Text>
          {view.unsaved ? <Text style={[styles.unsaved, styles.textLeft]}>아직 모임에 저장 안 됨</Text> : view.author ? <Text style={[styles.author, styles.textLeft]}>{view.author}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * 접은 여행 상세(2-1): 날 제목 → 하루 3장 → 한마디·쓴 사람 → 그날 모두 보기 … 날짜 모름 → 맨 끝 모두 보기.
 * 모든 사진이 날짜 모름이면 지금 화면과 같다(대표 + 최근 2장, 제목 없음).
 */
export function TripPhotoDays({ photos, dateRange, coverPhotoId, groupShared, myName, dateHint, onOpenAll, onSetDates, width, onOpenPhoto }: Common & {
  width: number;
  onOpenPhoto: (photoId: string) => void;
}) {
  const styles = usePhotoNoteStyles();
  const groups = useMemo(() => groupTripPhotosByDate(dateRange, photos), [dateRange, photos]);
  const short = useShortMore(width);
  if (photos.length === 0) return null;
  const allMore = <SmallAction label={`사진 ${photos.length}장 모두 보기`} floating={false} onPress={() => onOpenAll()} style={styles.allMore} />;
  if (groups.hideTitles) {
    const cover = photos.find((photo) => photo.id === coverPhotoId) ?? photos[0];
    const scenes = [cover, ...photos.filter((photo) => photo.id !== cover.id).slice(-2).reverse()];
    return (
      <View style={{ marginTop: NOTE.dayTitleFirstTop }}>
        {scenes.map((photo) => <Scene key={photo.id} photo={photo} width={width} groupShared={groupShared} myName={myName} onPress={() => onOpenPhoto(photo.id)} />)}
        {allMore}
      </View>
    );
  }
  return (
    <View>
      {groups.sections.map((section, index) => {
        const { photos: picks, moreCount } = pickDayHighlights(section.photos, coverPhotoId);
        return (
          <View key={section.key}>
            <DayHead section={section} first={index === 0} dateHint={dateHint} onSetDates={onSetDates} />
            {picks.map((photo) => (
              <Scene key={photo.id} photo={photo} width={width} dayTitle={section.title} groupShared={groupShared} myName={myName} onPress={() => onOpenPhoto(photo.id)} />
            ))}
            {moreCount > 0 ? (
              <SmallAction label={dayMoreLabel(section.kind, section.title, section.photos.length, short)}
                accessibilityLabel={dayMoreLabel(section.kind, section.title, section.photos.length, false)}
                floating={false} onPress={() => onOpenAll(section.key)} style={styles.dayMore} />
            ) : null}
          </View>
        );
      })}
      {allMore}
    </View>
  );
}

/**
 * 펼친 여행 상세 오른쪽(2-3): 날 제목 → 3칸 작은 사진 → 4장부터 그날 모두 보기. 한마디는 쓰지 않는다.
 * 첫 누름 = 왼쪽에 보이기, 고른 사진을 다시 누르면 크게 보기.
 */
export function TripPhotoDaysWide({ photos, dateRange, coverPhotoId, groupShared, myName, dateHint, onOpenAll, onSetDates, thumbSize, selectedId, onSelect, onOpenPhoto }: Common & {
  thumbSize: number;
  selectedId?: string;
  onSelect: (photoId: string) => void;
  onOpenPhoto: (photoId: string) => void;
}) {
  const styles = usePhotoNoteStyles();
  const groups = useMemo(() => groupTripPhotosByDate(dateRange, photos), [dateRange, photos]);
  if (photos.length === 0) return null;
  const thumbs = (list: TripPhoto[], dayTitle?: string) => (
    <View style={styles.thumbGrid}>
      {list.map((photo) => {
        const selected = selectedId === photo.id;
        return (
          <Pressable key={photo.id} onPress={() => (selected ? onOpenPhoto(photo.id) : onSelect(photo.id))}
            style={[styles.thumb, { width: thumbSize, height: thumbSize }, selected && styles.thumbSelected]}
            accessibilityRole="imagebutton" accessibilityState={{ selected }}
            accessibilityLabel={photoAccessibilityLabel(dayTitle, captionView(photo, groupShared, myName))}
            accessibilityHint={selected ? '크게 보기' : '왼쪽에 보이기'}>
            {photo.uri ? <Image source={{ uri: photo.uri }} style={styles.thumbImage} /> : <View style={styles.thumbImage} />}
          </Pressable>
        );
      })}
    </View>
  );
  return (
    <View>
      {groups.hideTitles ? <View style={{ marginTop: NOTE.wideTitleTop }}>{thumbs(photos)}</View> : groups.sections.map((section) => {
        const { photos: picks, moreCount } = pickDayHighlights(section.photos, coverPhotoId);
        return (
          <View key={section.key}>
            <DayHead section={section} first={false} dateHint={dateHint} onSetDates={onSetDates} wide />
            {thumbs(picks, section.title)}
            {moreCount > 0 ? (
              <SmallAction label={dayMoreLabel(section.kind, section.title, section.photos.length, false)} floating={false}
                onPress={() => onOpenAll(section.key)} style={{ marginTop: NOTE.dayMoreTop }} />
            ) : null}
          </View>
        );
      })}
      <SmallAction label={`사진 ${photos.length}장 모두 보기`} floating={false} onPress={() => onOpenAll()} style={styles.allMore} />
    </View>
  );
}

/**
 * 펼친 여행 상세 왼쪽(2-3): 고른 사진 + (한마디가 있을 때만) 아래 글 자리. 사진과 글은 .28초에 함께 바뀐다.
 * 누르면 크게 보기.
 */
export function TripWidePhoto({ photo, groupShared, myName, statusTop, bottomInset, onOpen }: {
  photo?: TripPhoto; groupShared: boolean; myName?: string; statusTop: number; bottomInset: number; onOpen: (photoId: string) => void;
}) {
  const styles = usePhotoNoteStyles();
  const reduceMotion = useReduceMotion();
  const opacity = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduceMotion) { opacity.setValue(1); return; }
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: NOTE.fadeMs, useNativeDriver: true }).start();
  }, [photo?.id, reduceMotion, opacity]);
  const view = photo ? captionView(photo, groupShared, myName) : undefined;
  return (
    <View style={styles.widePane}>
      <Animated.View style={[styles.widePane, { opacity }]}>
        <PhotoOrSky uri={photo?.uri} style={styles.widePhoto} onPress={photo ? () => onOpen(photo.id) : undefined}
          accessibilityLabel={photo && view ? `${photoAccessibilityLabel(undefined, view)}, 크게 보기` : undefined} />
        {view?.text ? (
          <View style={[styles.wideText, styles.bodyLeft, { paddingBottom: NOTE.wideTextPadY + bottomInset }]}>
            <Text style={[styles.caption, styles.textLeft]}>{view.text}</Text>
            {view.unsaved ? <Text style={[styles.unsaved, styles.textLeft]}>아직 모임에 저장 안 됨</Text> : view.author ? <Text style={[styles.author, styles.textLeft]}>{view.author}</Text> : null}
          </View>
        ) : null}
      </Animated.View>
      <TopShade statusTop={statusTop} />
    </View>
  );
}
