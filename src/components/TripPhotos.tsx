import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { Alert, Image, Modal, Platform, Pressable, ScrollView, StatusBar, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import type { TripPhoto } from '../domain/models';
import { coordinatesFromExif } from '../domain/photoLocation';
import { groupTripPhotosByDate, photoDateTimeLabel, takenAtFromExif } from '../domain/photoDate';
import { effectivePhotoTakenOn, effectivePhotoTakenTime, photoNoteAbilities, withFileTakenAt, type PhotoNoteContext } from '../domain/photoNote';
import { photoGridBadge, photoSelectTitle } from '../domain/photoDateSheet';
import { appendTripPhotos, copyTripPhotoBatch, isTripPhotoDraft, removeTripPhoto, TripPhotoBatchError } from '../data/localGroupPhotos';
import { createIdempotencyKey } from '../data/remoteTripSync';
import { useTheme } from '../theme/ThemeContext';
import { LAYOUT, PHOTO, SPACE } from '../theme/typography';
import { useTripPhotosStyles } from './TripPhotos.styles';
import { GlassText as Text } from './GlassText';
import { BadgeShade, ScreenGradient } from './BParts';
import { BIconButton } from './BForm';
import { ActionIcon, MoreSheet, PrimaryAction, SmallAction } from './ScreenActions';
import { PhotoDateSheet, type PhotoDateSave } from './PhotoDateSheet';
import { Toast } from './Toast';

/** 261222_53 B안: 여행 상세 아래 버튼 줄 "사진"이 이 부품의 사진 추가(위치 확인 포함)를 그대로 부른다 */
export type TripPhotosControl = { addPhotos: () => void };
/** 261223_59d: 모두 보기를 특정 날(묶음 키 'YYYY-MM-DD' | 'unknown')로 연다. select = 여러 장 고르기로 시작 */
export type TripPhotosFocus = { sectionKey: string; select?: boolean };

/** 크게 보기 아래 줄: 공유·위치 상태 (문구는 예전 사진 카드 그대로) */
const photoStatusLine = (photo: TripPhoto, shared: boolean) => {
  const location = photo.latitude !== undefined && photo.longitude !== undefined ? `${photo.latitude.toFixed(3)}, ${photo.longitude.toFixed(3)}` : '위치 정보 없음';
  const draft = shared && isTripPhotoDraft(photo)
    ? photo.latitude === undefined || photo.longitude === undefined ? '미공유 · 위치 정보 없음' : photo.shareLocation ? '미공유 · 공유 시 위치 포함' : '미공유 · 공유 시 위치 제외'
    : null;
  // 261223_59d 구성안 0-6: 넣은 날(addedAt) 대신 찍은 날, 모르면 "날짜 모름"
  return [photoDateTimeLabel(effectivePhotoTakenOn(photo), effectivePhotoTakenTime(photo)), draft ?? location].join(' · ');
};

export function TripPhotos({ accountId, groupId, tripId, photos, coverPhotoId, shared, onChange, onCoverPhotoChange, onSharePhotos, onRemovePhoto, controlRef, collapsed = false, inlineShare = false, onClose,
  dateRange = '', photoNoteTrip, onSetPhotoDates, onKeepServerDates, focus }: {
  /** 261223_59d 날짜별 묶기·날짜 바꾸기 시트의 여행 기간 */
  dateRange?: string;
  /** 서버 지원·날짜 권한(Trip.photoNotesSupported·canEditPhotoDates). 기기 전용 모임은 shared=false로 판단 */
  photoNoteTrip?: PhotoNoteContext['trip'];
  /** 날짜 저장(App). 없으면 날짜 정하기를 숨긴다 */
  onSetPhotoDates?: PhotoDateSave;
  onKeepServerDates?: (photoIds: string[]) => void;
  /** 열 때 이 날 제목이 머리줄 바로 아래에 오게(구성안 5-1·5-2) */
  focus?: TripPhotosFocus;
  /** 접혀 있을 때도 "미공유 사진 N장 모임에 공유" 글자 버튼을 그린다(여행 상세 사진 자리, 261223_55 기능 점검 중간 1). 조건·동작은 모두 보기 안과 같음 */
  inlineShare?: boolean;
  /** 바깥 버튼에서 사진 추가를 부를 때 */
  controlRef?: Ref<TripPhotosControl>;
  /** true면 화면을 그리지 않는다(사진 추가 동작만 살아 있음). B안(261222_54b 규격 8-3): false = 전체 화면 "사진 모두 보기" */
  collapsed?: boolean;
  /** 모두 보기 화면의 뒤로(머리줄·기기 뒤로 가기) */
  onClose?: () => void;
  accountId: string;
  groupId: string;
  tripId: string;
  photos: TripPhoto[];
  coverPhotoId?: string;
  shared: boolean;
  onChange: (update: (current: TripPhoto[]) => TripPhoto[]) => boolean;
  onCoverPhotoChange: (photoId?: string) => void | Promise<void>;
  onSharePhotos: (photos: TripPhoto[]) => Promise<void>;
  /** Return false to keep the photo visible when a remote deletion fails. */
  onRemovePhoto?: (photo: TripPhoto) => void | boolean | Promise<void | boolean>;
}) {
  const styles = useTripPhotosStyles();
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const drafts = photos.filter(isTripPhotoDraft);

  const runPhotoAction = async (work: () => Promise<void>) => {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try { await work(); } finally {
      operation.current = false;
      setBusy(false);
    }
  };

  const addPhotos = () => runPhotoAction(async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 20,
        quality: 0.9,
        exif: true,
      });
      if (result.canceled) return;

      const assetCoordinates = new Map(result.assets.map((asset) => [asset, coordinatesFromExif(asset.exif, Platform.OS)]));
      // 찍은 날은 위치 제외(파일 EXIF 삭제)와 상관없이 따로 보관한다(261223_59b).
      const assetTakenAt = new Map(result.assets.map((asset) => [asset, takenAtFromExif(asset.exif)]));
      const locatedSelected = [...assetCoordinates.values()].filter((coordinates) => coordinates !== undefined).length;
      const shareLocation = shared ? await new Promise<boolean | undefined>((resolve) => {
        Alert.alert('공유할 때 사진 위치를 포함할까요?', `선택한 ${result.assets.length}장 중 ${locatedSelected}장에 위치 정보가 있어요. 위치 정보를 포함하면 모임 멤버가 지도와 사진 파일에서 확인할 수 있어요. 사진은 먼저 이 기기에 저장돼요. HEIC·HEIF는 위치를 포함할 때 공유할 수 있어요.`, [
          { text: '취소', style: 'cancel', onPress: () => resolve(undefined) },
          { text: '위치 제외', onPress: () => resolve(false) },
          { text: '위치 포함', onPress: () => resolve(true) },
        ], { cancelable: false });
      }) : false;
      if (shareLocation === undefined) return;

      const directory = new Directory(Paths.document, 'moyeogo-trip-photos', 'accounts', accountId, groupId, tripId);
      directory.create({ intermediates: true, idempotent: true });
      const nextPhotos = await copyTripPhotoBatch(result.assets, async (asset) => {
        const id = createIdempotencyKey();
        const extension = (asset.fileName?.match(/\.([a-zA-Z0-9]+)$/)?.[1] ?? asset.uri.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1] ?? 'jpg').toLowerCase();
        const destination = new File(directory, `${id}.${extension}`);
        const coordinates = assetCoordinates.get(asset);
        try { new File(asset.uri).copy(destination); } catch (error) {
          try {
            if (destination.exists) destination.delete();
          } catch {
            throw new TripPhotoBatchError(1);
          }
          throw error;
        }
        const photo: TripPhoto = withFileTakenAt({
          id,
          uri: destination.uri,
          addedAt: new Date().toISOString(),
          ...(shareLocation ? { shareLocation } : {}),
          ...(coordinates ?? {}),
          fileDateRead: true,
        }, assetTakenAt.get(asset), shared);
        return { value: photo, uri: destination.uri };
      }, (uri) => new File(uri).delete());
      if (nextPhotos.length && !onChange((current) => appendTripPhotos(current, nextPhotos))) {
        for (const photo of nextPhotos) new File(photo.uri).delete();
        return;
      }
      const located = nextPhotos.filter((photo) => photo.latitude !== undefined).length;
      const notices: string[] = [];
      if (nextPhotos.length && located < nextPhotos.length) {
        notices.push(`위치 정보가 없는 사진 ${nextPhotos.length - located}장은 여행 사진에 저장하고 지도에는 표시하지 않았어요.`);
      }
      if (shared && !shareLocation && located > 0) {
        notices.push('위치를 제외했으니 공유하면 모임 멤버의 지도에는 표시되지 않아요.');
      }
      if (notices.length) Alert.alert('사진을 추가했어요', notices.join(' '));
    } catch (error) {
      const cleanupFailures = error instanceof TripPhotoBatchError ? error.cleanupFailures : 0;
      Alert.alert(
        '사진을 추가하지 못했어요',
        cleanupFailures
          ? `일부 파일을 정리하지 못했어요(${cleanupFailures}개). 기기의 사진 폴더를 확인한 뒤 다시 시도해 주세요.`
          : '사진을 다시 선택해 주세요.',
      );
    }
  });

  const removePhoto = (photo: TripPhoto) => runPhotoAction(async () => {
    const confirmed = await new Promise<boolean>((resolve) => {
      const message = photo.storageKey ? '모임과 이 기기의 여행 기록에서 삭제합니다.'
        : shared ? '이 기기에서 삭제합니다. 이전에 공유된 경우 모임에서도 삭제합니다.'
        : '이 기기의 여행 기록에서 삭제합니다.';
      Alert.alert('사진을 삭제할까요?', message, [
        { text: '취소', style: 'cancel', onPress: () => resolve(false) },
        { text: '삭제', style: 'destructive', onPress: () => resolve(true) },
      ], { cancelable: false });
    });
    if (!confirmed) return;
    try {
      const mayRemoveLocally = await onRemovePhoto?.(photo);
      if (mayRemoveLocally === false) return;
      // onChange가 false이면 계정·세션이 바뀐 것입니다. 바뀐 계정 화면에 이전 계정의 안내를 띄우지 않고,
      // 원격 삭제가 끝난 사진은 원래 계정의 다음 동기화에서 목록과 기기 사본이 정리됩니다.
      if (!onChange((current) => removeTripPhoto(current, photo.id))) return;
      if (photo.uri.startsWith(Paths.document.uri) || photo.uri.startsWith(Paths.cache.uri)) {
        try {
          const file = new File(photo.uri);
          if (file.exists) file.delete();
        } catch {
          Alert.alert('기기 파일 정리 실패', '여행에서는 사진을 삭제했지만 기기에 남은 사진 파일은 정리하지 못했어요.');
        }
      }
    } catch {
      Alert.alert('사진을 삭제하지 못했어요', '삭제를 완료하지 못해 여행 목록에 그대로 두었어요. 다시 시도해 주세요.');
    }
  });

  useImperativeHandle(controlRef, () => ({ addPhotos: () => { void addPhotos(); } }));

  // ── B안 규격 8-3: 모두 보기(3칸 격자, 펼침 5칸) → 크게 보기(좌우로 밀어 다음 사진) ──
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // 261223_55: 크게 보기 비율은 불러온 이미지의 실제 크기(높이/폭)로 다시 정한다. 저장된 width·height는 바꾸지 않음
  const [loadedRatio, setLoadedRatio] = useState<Record<string, number>>({});
  const columns = width >= LAYOUT.twoColumnMinWidth ? PHOTO.gridColsWide : PHOTO.gridCols;
  const cell = Math.floor((width - PHOTO.gridGap * (columns - 1)) / columns);
  const viewerPhoto = viewerIndex !== null ? photos[Math.min(viewerIndex, photos.length - 1)] : undefined;

  // 크게 보는 사진이 지워져 목록이 줄면 범위 안으로, 다 지워지면 격자로
  useEffect(() => {
    if (viewerIndex === null) return;
    if (photos.length === 0) setViewerIndex(null);
    else if (viewerIndex > photos.length - 1) setViewerIndex(photos.length - 1);
  }, [photos.length, viewerIndex]);
  useEffect(() => { if (collapsed) { setViewerIndex(null); setMoreOpen(false); } }, [collapsed]);

  // ── 261223_59d 구성안 5절: 날짜별 격자 · 여러 장 고르기(날짜 정하기) · 날짜 바꾸기 시트 ──
  const groups = useMemo(() => groupTripPhotosByDate(dateRange, photos), [dateRange, photos]);
  const noteContext: PhotoNoteContext = { groupShared: shared, trip: photoNoteTrip ?? {} };
  const canEditDates = Boolean(onSetPhotoDates) && photos.some((photo) => photoNoteAbilities(photo, noteContext).canEditDate);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [dateSheetIds, setDateSheetIds] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sectionY = useRef(new Map<string, number>());
  const pendingFocus = useRef<string | null>(null);
  const exitSelect = () => { setSelecting(false); setSelected(new Set()); };
  const startSelect = (sectionKey?: string) => {
    setSelecting(true);
    setSelected(new Set());
    if (sectionKey) scrollToSection(sectionKey);
  };
  const scrollToSection = (key: string) => {
    const y = sectionY.current.get(key);
    if (y === undefined) { pendingFocus.current = key; return; }
    pendingFocus.current = null;
    scrollRef.current?.scrollTo({ y, animated: false });
  };
  // 열 때 특정 날로(5-1), 여행 상세 "날짜 정하기"는 고르기 + 날짜 모르는 사진 자리로(5-2)
  useEffect(() => {
    if (collapsed) { exitSelect(); setDateSheetIds([]); return; }
    if (!focus) return;
    if (focus.select && canEditDates) startSelect(focus.sectionKey);
    else scrollToSection(focus.sectionKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collapsed, focus?.sectionKey, focus?.select]);
  // 고른 사진이 지워지면 고르기에서 뺀다
  useEffect(() => {
    if (!selected.size) return;
    const live = new Set(photos.map((photo) => photo.id));
    if ([...selected].some((id) => !live.has(id))) setSelected(new Set([...selected].filter((id) => live.has(id))));
  }, [photos, selected]);
  const toggleSelected = (ids: string[], on: boolean) => setSelected((current) => {
    const next = new Set(current);
    for (const id of ids) { if (on) next.add(id); else next.delete(id); }
    return next;
  });

  const back = () => {
    if (viewerIndex !== null) setViewerIndex(null);
    else if (selecting) exitSelect();
    else onClose?.();
  };

  const shareDraftsButton = shared && drafts.length > 0 ? (
    <SmallAction label={`미공유 사진 ${drafts.length}장 모임에 공유`} accent floating={false} disabled={busy} onPress={() => runPhotoAction(() => onSharePhotos(drafts))} style={styles.share} />
  ) : null;

  if (collapsed) return inlineShare ? shareDraftsButton : null;

  const header = (
    <View style={[styles.header, { paddingTop: insets.top }]}>
      {selecting && viewerIndex === null
        ? <BIconButton icon="close" label="고르기 닫기" onPress={exitSelect} />
        : <BIconButton icon="back" label={viewerIndex !== null ? '사진 모두 보기로' : '뒤로'} onPress={back} />}
      <View style={styles.headerSpacer} />
      {viewerIndex !== null
        ? <BIconButton icon="more" label="더 보기" disabled={busy || !viewerPhoto} onPress={() => setMoreOpen(true)} />
        : selecting ? null : <BIconButton icon="plus" label="사진 추가" disabled={busy} onPress={() => { void addPhotos(); }} />}
    </View>
  );

  const unknownHint = groups.sections.some((section) => section.kind === 'unknown'
    && section.photos.some((photo) => photoNoteAbilities(photo, noteContext).showDateHint));

  const grid = (
    <ScrollView ref={scrollRef} contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + SPACE.endWithBar }]}>
      <View style={styles.col}>
        <Text style={styles.title} accessibilityRole="header">{selecting ? photoSelectTitle(selected.size) : `사진 ${photos.length}장`}</Text>
        {selecting ? null : (
          <>
            <Text style={styles.meta} numberOfLines={2}>위치가 있는 사진은 지도에 표시돼요. 대표를 정하지 않으면 첫 사진을 보여 줘요.</Text>
            <View style={styles.actionRow}>
              {shareDraftsButton}
              {canEditDates && photos.length > 0 ? <SmallAction label="날짜 정하기" floating={false} disabled={busy} onPress={() => startSelect()} style={styles.share} /> : null}
            </View>
          </>
        )}
      </View>
      {photos.length === 0 && !busy ? (
        <Text style={[styles.meta, styles.col, styles.empty]}>아직 추가한 사진이 없어요</Text>
      ) : (
        <View style={styles.sections}>
          {groups.sections.map((section) => {
            const ids = section.photos.map((photo) => photo.id);
            const allPicked = ids.every((id) => selected.has(id));
            return (
              <View key={section.key} onLayout={(event) => {
                sectionY.current.set(section.key, event.nativeEvent.layout.y);
                if (pendingFocus.current === section.key) scrollToSection(section.key);
              }}>
                {groups.hideTitles ? null : (
                  <View style={styles.dayHead}>
                    <View style={styles.dayHeadText}>
                      <Text style={styles.dayTitle} accessibilityRole="header">{section.title}</Text>
                      {section.subtitle ? <Text style={styles.daySub}>{section.subtitle}</Text> : null}
                    </View>
                    {selecting ? (
                      <SmallAction label={allPicked ? '모두 빼기' : '모두 고르기'} floating={false} onPress={() => toggleSelected(ids, !allPicked)}
                        accessibilityLabel={`${section.title} ${allPicked ? '모두 빼기' : '모두 고르기'}`} />
                    ) : null}
                  </View>
                )}
                {!groups.hideTitles && !selecting && section.kind === 'unknown' ? (
                  canEditDates ? (
                    <View style={styles.unknownAction}><SmallAction label="날짜 정하기" floating={false} disabled={busy} onPress={() => startSelect('unknown')} /></View>
                  ) : unknownHint ? <Text style={[styles.small, styles.unknownHint]}>날짜는 모임장이나 권한을 받은 멤버가 정할 수 있어요</Text> : null
                ) : null}
                <View style={styles.grid}>
                  {section.photos.map((photo) => {
                    const isCover = coverPhotoId === photo.id;
                    const mine = shared && isTripPhotoDraft(photo);
                    const badge = photoGridBadge(isCover, mine);
                    const picked = selected.has(photo.id);
                    const label = `${groups.hideTitles ? '' : `${section.title} `}사진${badge ? `, ${badge}` : ''}`;
                    return (
                      <Pressable key={photo.id} style={{ width: cell, height: cell }}
                        onPress={() => selecting ? toggleSelected([photo.id], !picked) : setViewerIndex(photos.indexOf(photo))}
                        accessibilityRole={selecting ? 'checkbox' : 'imagebutton'}
                        accessibilityState={selecting ? { checked: picked } : undefined}
                        accessibilityLabel={selecting ? label : `${label} 크게 보기`}>
                        {photo.uri ? <Image source={{ uri: photo.uri }} style={styles.cellImage} />
                          : <View style={[styles.cellImage, styles.skeleton, styles.cellWait]}><Text style={styles.small}>사진 다운로드 대기 중</Text></View>}
                        {badge ? (
                          <>
                            <BadgeShade />
                            <Text style={styles.badge}>{badge}</Text>
                          </>
                        ) : null}
                        {selecting ? (
                          <>
                            {picked ? <View style={styles.pickedEdge} pointerEvents="none" /> : null}
                            <View style={[styles.pickMark, picked && styles.pickMarkOn]} pointerEvents="none">
                              {picked ? <ActionIcon name="check" size={PHOTO.pickMark - 8} color={theme.onPrimary} /> : null}
                            </View>
                          </>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })}
          {/* 추가 중: 새로 들어올 칸 skeleton */}
          {busy ? <View style={[styles.skeleton, styles.busyCell, { width: cell, height: cell }]} accessibilityLabel="사진 처리 중" /> : null}
        </View>
      )}
    </ScrollView>
  );

  const selectBar = selecting && viewerIndex === null ? (
    <View style={[styles.bar, { paddingBottom: insets.bottom + LAYOUT.barBottom }]}>
      <PrimaryAction label="날짜 고르기" disabled={selected.size === 0} onPress={() => setDateSheetIds(photos.filter((photo) => selected.has(photo.id)).map((photo) => photo.id))} />
    </View>
  ) : null;

  const viewer = viewerIndex !== null ? (
    <View style={styles.viewer}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: viewerIndex * width, y: 0 }}
        onMomentumScrollEnd={(event) => setViewerIndex(Math.max(0, Math.min(photos.length - 1, Math.round(event.nativeEvent.contentOffset.x / width))))}
      >
        {photos.map((photo) => {
          const maxHeight = Math.round(height * PHOTO.viewerMaxRatio);
          const ratio = loadedRatio[photo.id] ?? (photo.width && photo.height ? photo.height / photo.width : undefined);
          const natural = ratio ? Math.round(width * ratio) : maxHeight;
          return (
            <View key={photo.id} style={{ width }}>
              {photo.uri ? <Image
                source={{ uri: photo.uri }}
                style={{ width, height: Math.min(maxHeight, natural) }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
                onLoad={(event) => {
                  const { width: w, height: h } = event.nativeEvent.source;
                  if (!w || !h) return;
                  const next = h / w;
                  setLoadedRatio((current) => (current[photo.id] !== undefined && Math.abs(current[photo.id] - next) < 0.001 ? current : { ...current, [photo.id]: next }));
                }}
              />
                : <View style={[styles.skeleton, styles.cellWait, { width, height: maxHeight }]}><Text style={styles.small}>사진 다운로드 대기 중</Text></View>}
              <Text style={[styles.meta, styles.col, styles.viewerMeta]}>{photoStatusLine(photo, shared)}</Text>
            </View>
          );
        })}
      </ScrollView>
      {viewerPhoto ? (
        <View style={[styles.bar, { paddingBottom: insets.bottom + LAYOUT.barBottom }]}>
          {coverPhotoId === viewerPhoto.id ? (
            <SmallAction label="대표로 표시 중" floating={false} disabled onPress={() => undefined} />
          ) : !shared || viewerPhoto.storageKey ? (
            <SmallAction label="대표로 설정" floating={false} disabled={busy} onPress={() => runPhotoAction(async () => { await onCoverPhotoChange(viewerPhoto.id); })} />
          ) : null}
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <Modal visible transparent={false} animationType="fade" statusBarTranslucent onRequestClose={back}>
      <View style={styles.screen}>
        <StatusBar barStyle={theme.statusBar === 'light' ? 'light-content' : 'dark-content'} />
        <ScreenGradient />
        {header}
        {viewer ?? grid}
        {selectBar}
        {toast ? <Toast message={toast} onHide={() => setToast(null)} style={{ bottom: insets.bottom + SPACE.endWithBar }} /> : null}
      </View>
      {onSetPhotoDates ? (
        <PhotoDateSheet
          photoIds={dateSheetIds}
          photos={photos}
          dateRange={dateRange}
          onSave={onSetPhotoDates}
          onKeepServer={onKeepServerDates}
          onDone={({ toast: message, remaining }) => {
            setDateSheetIds([]);
            if (message) setToast(message);
            if (remaining.length) setSelected(new Set(remaining));
            else exitSelect();
          }}
        />
      ) : null}
      <MoreSheet
        visible={moreOpen && viewerPhoto !== undefined}
        items={viewerPhoto ? [{ key: 'remove', label: '사진 삭제…', icon: 'trash', danger: true, onPress: () => { void removePhoto(viewerPhoto); } }] : []}
        onClose={() => setMoreOpen(false)}
      />
    </Modal>
  );
}
