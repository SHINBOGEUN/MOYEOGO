import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { Alert, Image, Keyboard, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions, type LayoutChangeEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import Svg, { Path } from 'react-native-svg';
import type { TripPhoto } from '../domain/models';
import {
  captionConflict, checkPhotoCaption, effectivePhotoCaption, photoNoteAbilities, photoNoteSaveState, resolvePhotoNoteConflict,
  withPhotoCaption, type CaptionConflict, type PhotoNoteAbilities, type PhotoNoteContext,
} from '../domain/photoNote';
import { captionCountLabel, captionView, clearCaptionMessage, composeKeyboardPad, composePhotoHeight, nameWithSubject, photoAccessibilityLabel, photoStatusText, viewerPhotoSize } from '../domain/photoNoteView';
import { useTheme } from '../theme/ThemeContext';
import { LAYOUT, NOTE, PHOTO, STATE } from '../theme/typography';
import { ACTION } from './actionTokens';
import { BIconButton } from './BForm';
import { GlassText as Text } from './GlassText';
import { MoreSheet, PrimaryAction, SmallAction, type MoreSheetItem } from './ScreenActions';
import { Toast } from './Toast';
import { usePhotoNoteStyles } from './PhotoNote.styles';

// 크게 보기 + 한마디 쓰기 (작업지시 261223_59c, 구성안 3절). 사진 모두 보기(TripPhotos) 안에서 그린다.

/** App이 공유 사진의 저장 대기를 보낸 결과. conflict면 App이 스냅샷을 다시 읽어 고르는 화면 상태를 만든다. */
export type PhotoNoteSendOutcome = 'saved' | 'unsaved' | 'conflict' | 'notFound';

export type PhotoNoteHandlers = {
  context: PhotoNoteContext;
  /** 이 모임에서 내 멤버 행 ID(먼저 쓴 사람 판정) */
  myMemberId?: string;
  /** 내 닉네임(저장 대기 글의 쓴 사람 줄) */
  myName?: string;
  /** 사진 한 장의 저장 대기 보내기. photo = 방금 저장한 사진 객체(같은 pendingNote일 때만 결과를 덮는다) */
  send: (photo: TripPhoto) => Promise<PhotoNoteSendOutcome>;
  /** ⋯ "날짜 바꾸기" — 시트는 59d */
  onChangeDate?: (photoIds: string[]) => void;
  /** 화면 읽어 주기용 날 제목("첫째 날") */
  dayTitleOf?: (photo: TripPhoto) => string | undefined;
};

const NO_ABILITIES: PhotoNoteAbilities = { mode: 'unsupported', canWriteCaption: false, canEditCaption: false, canClearCaption: false, canEditDate: false, showAuthor: false, showDateHint: false };
const isSharedPhoto = (photo: TripPhoto) => Boolean(photo.storageKey) && photo.version !== undefined;
const isDraftPhoto = (photo: TripPhoto) => photo.version === undefined && !photo.storageKey && Boolean(photo.uri);
const NEWLINES = /\r\n|[\r\n\u2028\u2029]/g;

type Compose = { photoId: string; text: string; initial: string; saving: boolean };

/** 키보드 높이와 위 끝(화면 좌표). 닫히면 height 0·top 없음 */
function useKeyboard() {
  const [state, setState] = useState<{ height: number; top?: number }>({ height: 0 });
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (event) => setState({ height: event.endCoordinates.height, top: event.endCoordinates.screenY }));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setState({ height: 0 }));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return state;
}

function CheckMark({ color }: { color: string }) {
  return (
    <Svg width={NOTE.choiceCheck} height={NOTE.choiceCheck} viewBox="0 0 24 24" accessible={false}>
      <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function PhotoViewer({ photos, photoId, onPhotoIdChange, onBack, shared, coverPhotoId, busy, onSetCover, onRemove, onChange, notes, backRef }: {
  /** 모두 보기와 같은 순서(날짜별) */
  photos: TripPhoto[];
  photoId: string;
  onPhotoIdChange: (photoId: string) => void;
  /** 크게 보기를 닫는다(모두 보기 또는 여행 상세로) */
  onBack: () => void;
  shared: boolean;
  coverPhotoId?: string;
  busy: boolean;
  onSetCover: (photo: TripPhoto) => void;
  onRemove: (photo: TripPhoto) => void;
  onChange: (update: (current: TripPhoto[]) => TripPhoto[]) => boolean;
  notes?: PhotoNoteHandlers;
  /** 기기 뒤로 가기: 쓰는 중·고르는 중이면 여기서 처리하고 true */
  backRef?: MutableRefObject<(() => boolean) | null>;
}) {
  const styles = usePhotoNoteStyles();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const keyboardState = useKeyboard();
  const keyboard = keyboardState.height;
  const [moreOpen, setMoreOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [compose, setCompose] = useState<Compose | null>(null);
  const [sending, setSending] = useState(false);
  const [choice, setChoice] = useState<'mine' | 'server' | null>(null);
  const [loadedRatio, setLoadedRatio] = useState<Record<string, number>>({});
  const [textHeights, setTextHeights] = useState<Record<string, number>>({});
  const [rootHeight, setRootHeight] = useState(0);
  const [composeParts, setComposeParts] = useState({ field: 0, bar: 0 });
  const rootRef = useRef<ViewInstance>(null);
  const [rootTop, setRootTop] = useState(0);
  const pager = useRef<ScrollViewInstance>(null);
  const [inputFocused, setInputFocused] = useState(false);

  const index = Math.max(0, photos.findIndex((item) => item.id === photoId));
  const photo = photos[index] as TripPhoto | undefined;
  const groupShared = notes?.context.groupShared ?? shared;
  const abilitiesOf = (item: TripPhoto) => notes ? photoNoteAbilities(item, notes.context) : NO_ABILITIES;
  const conflict: CaptionConflict | undefined = photo && notes ? captionConflict(photo, notes.myMemberId) : undefined;
  const composing = compose !== null && compose.photoId === photo?.id;

  useEffect(() => { pager.current?.scrollTo({ x: index * width, animated: false }); }, [index, width]);
  useEffect(() => { setChoice(null); }, [photo?.id, conflict?.kind]);
  // 뿌리의 화면 위치: 키보드 위 끝과 같은 좌표로 비교한다(60b-1)
  useEffect(() => { rootRef.current?.measureInWindow((_x, y) => setRootTop((current) => current === Math.round(y) ? current : Math.round(y))); }, [keyboardState.top, rootHeight]);

  const replacePhoto = (next: TripPhoto) => onChange((current) => current.map((item) => item.id === next.id ? { ...next, uri: item.uri } : item));
  const ratioOf = (item: TripPhoto) => loadedRatio[item.id] ?? (item.width && item.height ? item.height / item.width : undefined);

  const outcomeNotice = (outcome: PhotoNoteSendOutcome, kind: 'save' | 'retry' | 'clear', text?: string | null) => {
    if (outcome === 'notFound') {
      const buttons = text
        ? [{ text: '복사하기', onPress: () => { void Clipboard.setStringAsync(text).catch(() => undefined); onBack(); } }, { text: '닫기', onPress: onBack }]
        : [{ text: '닫기', onPress: onBack }];
      Alert.alert('이 사진은 삭제됐어요', text ? '쓴 글을 복사할 수 있어요' : undefined, buttons, { cancelable: false });
      return;
    }
    if (kind === 'clear') {
      if (outcome === 'saved') setToast('한마디를 지웠어요');
      else setToast('지우지 못했어요. 인터넷 연결을 확인해 주세요');
      return;
    }
    if (kind === 'retry' && outcome === 'unsaved') setToast('아직 저장하지 못했어요. 쓴 글은 이 폰에 있어요');
  };

  const sendNow = async (next: TripPhoto, kind: 'save' | 'retry' | 'clear', text?: string | null): Promise<PhotoNoteSendOutcome> => {
    if (!notes || !groupShared || !isSharedPhoto(next)) return 'saved';
    setSending(true);
    try {
      const outcome = await notes.send(next);
      outcomeNotice(outcome, kind, text);
      return outcome;
    } finally {
      setSending(false);
    }
  };

  // ── 쓰기 ──
  const startCompose = (item: TripPhoto) => {
    const initial = effectivePhotoCaption(item) ?? '';
    setCompose({ photoId: item.id, text: initial, initial, saving: false });
  };
  const closeCompose = () => {
    if (!compose || compose.saving) return;
    if (compose.text === compose.initial) { Keyboard.dismiss(); setCompose(null); return; }
    Alert.alert('쓰던 한마디를 버릴까요?', undefined, [
      { text: '계속 쓰기', style: 'cancel' },
      { text: '버리기', style: 'destructive', onPress: () => { Keyboard.dismiss(); setCompose(null); } },
    ]);
  };
  const saveCompose = async () => {
    if (!compose || !photo || compose.saving) return;
    const check = checkPhotoCaption(compose.text);
    if (!check.ok) return;
    const next = withPhotoCaption(photo, check.caption, groupShared);
    if (!replacePhoto(next)) return;
    setCompose({ ...compose, saving: true });
    await sendNow(next, 'save', check.caption);
    Keyboard.dismiss();
    setCompose(null);
  };

  // ── 지우기 ──
  const clearCaption = (item: TripPhoto) => {
    Alert.alert('한마디를 지울까요?', clearCaptionMessage(item, groupShared, notes?.myMemberId), [
      { text: '취소', style: 'cancel' },
      { text: '지우기', style: 'destructive', onPress: () => { void (async () => {
        const next = withPhotoCaption(item, null, groupShared);
        if (!replacePhoto(next)) return;
        if (!groupShared || !isSharedPhoto(next)) { setToast('한마디를 지웠어요'); return; }
        const outcome = await sendNow(next, 'clear');
        if (outcome === 'unsaved' || outcome === 'conflict') {
          // 지우기 실패: 글은 그대로(지우기 대기를 원래 상태로 되돌림)
          onChange((current) => current.map((photoItem) => {
            if (photoItem.id !== item.id || photoItem.pendingNote?.caption?.text !== null) return photoItem;
            const restored = { ...photoItem };
            if (item.pendingNote) restored.pendingNote = item.pendingNote; else delete restored.pendingNote;
            return restored;
          }));
        }
      })(); } },
    ]);
  };

  // ── 먼저 쓴 사람 / 다른 폰 ──
  const dropMine = () => {
    if (!photo) return;
    onChange((current) => current.map((item) => item.id === photo.id ? resolvePhotoNoteConflict(item, 'caption', 'server') : item));
  };
  const confirmDropMine = () => {
    Alert.alert('내 글을 버릴까요?', undefined, [
      { text: '취소', style: 'cancel' },
      { text: '버리기', style: 'destructive', onPress: dropMine },
    ]);
  };
  const copyMine = async () => {
    if (conflict?.mine) await Clipboard.setStringAsync(conflict.mine).catch(() => undefined);
    setToast('복사했어요');
    dropMine();
  };
  const saveChoice = async () => {
    if (!photo || !choice) return;
    if (choice === 'server') { dropMine(); return; }
    const next = resolvePhotoNoteConflict(photo, 'caption', 'mine');
    if (!replacePhoto(next)) return;
    await sendNow(next, 'save', conflict?.mine);
  };

  const handleBack = () => {
    if (composing) {
      if (keyboard > 0) Keyboard.dismiss();
      else closeCompose();
      return true;
    }
    if (conflict?.kind === 'other') { confirmDropMine(); return true; }
    return false;
  };
  if (backRef) backRef.current = handleBack;

  if (!photo) return null;

  const headerTop = insets.top + LAYOUT.headerBar;
  const viewBar = LAYOUT.barTop + ACTION.smallHeight + LAYOUT.barBottom + insets.bottom;
  const screenHeight = rootHeight || height;

  const renderImage = (item: TripPhoto, size: { width: number; height: number }) => item.uri ? (
    <Image
      source={{ uri: item.uri }}
      style={{ width: size.width, height: size.height }}
      resizeMode="contain"
      accessibilityIgnoresInvertColors
      onLoad={(event) => {
        const { width: w, height: h } = event.nativeEvent.source;
        if (!w || !h) return;
        const next = h / w;
        setLoadedRatio((current) => (current[item.id] !== undefined && Math.abs(current[item.id] - next) < 0.001 ? current : { ...current, [item.id]: next }));
      }}
    />
  ) : (
    <View style={[styles.wait, { width: size.width, height: size.height }]}><Text style={styles.small}>사진 다운로드 대기 중</Text></View>
  );

  // 3-1 보기: 한마디 자리
  const renderNoteArea = (item: TripPhoto) => {
    const view = captionView(item, groupShared, notes?.myName);
    const abilities = abilitiesOf(item);
    const save = photoNoteSaveState(item);
    const draft = isDraftPhoto(item);
    const itemConflict = notes ? captionConflict(item, notes.myMemberId) : undefined;
    const retry = () => { void sendNow(item, 'retry'); };
    if (itemConflict) return renderConflict(itemConflict);
    return (
      <>
        {view.text ? <Text style={styles.caption}>{view.text}</Text> : null}
        {view.text && view.unsaved ? <Text style={styles.unsaved}>아직 모임에 저장 안 됨</Text>
          : view.author && abilities.showAuthor ? <Text style={styles.author}>{view.author}</Text> : null}
        <View style={styles.noteActions}>
          {!view.text && abilities.canWriteCaption ? <SmallAction label="한마디 쓰기" accent floating={false} disabled={busy || sending} onPress={() => startCompose(item)} /> : null}
          {view.text && view.unsaved && !draft ? <SmallAction label={sending ? '저장 중…' : '다시 저장'} accent floating={false} disabled={sending} onPress={retry} /> : null}
          {view.text && abilities.canEditCaption ? <SmallAction label="고치기" floating={false} disabled={busy || sending} onPress={() => startCompose(item)} /> : null}
        </View>
        <Text style={styles.statusLine}>{photoStatusText(item, groupShared)}</Text>
        {groupShared && !draft && save.date === 'unsaved' ? (
          <>
            <Text style={styles.warnLine}>바꾼 날짜가 아직 모임에 저장 안 됨</Text>
            {!view.unsaved ? <SmallAction label={sending ? '저장 중…' : '다시 저장'} accent floating={false} disabled={sending} onPress={retry} /> : null}
          </>
        ) : null}
      </>
    );
  };

  // 3-3 먼저 쓴 사람 · 3-4 다른 폰에서 고침
  const renderConflict = (item: CaptionConflict) => {
    if (item.kind === 'other') {
      return (
        <>
          <Text style={styles.section} accessibilityRole="header">{item.serverMemberName ? `${nameWithSubject(item.serverMemberName)} 먼저 썼어요` : '다른 멤버가 먼저 썼어요'}</Text>
          {item.server ? <Text style={styles.conflictText}>{item.server}</Text> : null}
          <Text style={styles.conflictMineLabel}>내가 쓴 글</Text>
          <Text style={styles.conflictMine}>{item.mine ?? '한마디 없음'}</Text>
        </>
      );
    }
    const rows: Array<{ key: 'server' | 'mine'; title: string; text: string }> = [
      { key: 'server', title: '모임에 저장된 글', text: item.server ?? '한마디 없음' },
      { key: 'mine', title: '이 폰에서 쓴 글', text: item.mine ?? '한마디 없음' },
    ];
    return (
      <>
        <Text style={styles.section} accessibilityRole="header">다른 폰에서 고친 글이 있어요</Text>
        <View style={styles.choices} accessibilityRole="radiogroup">
          {rows.map((row) => {
            const selected = choice === row.key;
            return (
              <Pressable key={row.key} onPress={() => setChoice(row.key)} style={styles.choice} disabled={sending}
                accessibilityRole="radio" accessibilityState={{ checked: selected, disabled: sending }} accessibilityLabel={`${row.title}, ${row.text}`}>
                <View style={styles.choiceMain}>
                  <Text style={styles.choiceTitle}>{row.title}</Text>
                  <Text style={styles.choiceSub}>{row.text}</Text>
                </View>
                <View style={styles.choiceCheck}>{selected ? <CheckMark color={theme.accent} /> : null}</View>
              </Pressable>
            );
          })}
        </View>
      </>
    );
  };

  const moreItems: MoreSheetItem[] = [];
  const abilities = abilitiesOf(photo);
  if (abilities.canEditDate && notes?.onChangeDate) moreItems.push({ key: 'date', label: '날짜 바꾸기', onPress: () => notes.onChangeDate?.([photo.id]) });
  if (abilities.canClearCaption) moreItems.push({ key: 'clear', label: '한마디 지우기', danger: true, onPress: () => clearCaption(photo) });
  moreItems.push({ key: 'remove', label: '사진 삭제…', icon: 'trash', danger: true, onPress: () => onRemove(photo) });

  const onRootLayout = (event: LayoutChangeEvent) => setRootHeight(Math.round(event.nativeEvent.layout.height));

  // ── 3-2 쓰기 화면 (같은 화면이 바뀜, 옆으로 밀기 잠금) ──
  if (composing && compose) {
    const check = checkPhotoCaption(compose.text);
    const count = captionCountLabel(check.length, NOTE.countFrom);
    // 키보드 높이 대신 뿌리 아래 끝 − 키보드 위 끝(내비게이션 줄 포함, 창이 줄었으면 0). 키보드가 있으면 버튼 아래 = 줄 아래 여백 12만(버튼 자체 아래 간격은 뺌)
    const keyboardPad = keyboard > 0 ? composeKeyboardPad({ keyboardTop: keyboardState.top, rootTop, rootHeight: screenHeight }) : 0;
    const available = screenHeight - keyboardPad - headerTop - composeParts.field - composeParts.bar - NOTE.composeGap;
    const ratio = ratioOf(photo);
    const photoHeight = composePhotoHeight({ width, available, ratio, pad: NOTE.composePhotoPad, minHeight: NOTE.composeMinPhoto });
    const photoWidth = ratio ? Math.min(width, Math.round(photoHeight / ratio)) : width;
    return (
      <View ref={rootRef} style={styles.viewerRoot} onLayout={onRootLayout}>
        <View style={[styles.header, { paddingTop: insets.top }]}>
          <BIconButton icon="close" label="닫기" disabled={compose.saving} onPress={closeCompose} />
          <View style={styles.headerSpacer} />
        </View>
        <View style={{ flex: 1 }}>
          {photoHeight > 0 ? (
            <View style={[styles.page, { marginVertical: NOTE.composePhotoPad / 2 }]}>{renderImage(photo, { width: photoWidth, height: photoHeight })}</View>
          ) : null}
          <View style={styles.composeField} onLayout={(event) => { const field = Math.round(event.nativeEvent.layout.height); setComposeParts((current) => current.field === field ? current : { ...current, field }); }}>
            <Text style={styles.composeLabel}>한마디</Text>
            <TextInput
              value={compose.text}
              onChangeText={(value) => setCompose((current) => current && { ...current, text: value.replace(NEWLINES, ' ') })}
              placeholder="이 사진에 한마디"
              placeholderTextColor={theme.placeholder}
              selectionColor={theme.accent}
              cursorColor={theme.accent}
              keyboardAppearance={theme.keyboardAppearance}
              multiline
              submitBehavior="blurAndSubmit"
              returnKeyType="done"
              editable={!compose.saving}
              autoFocus
              textAlignVertical="top"
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              style={[styles.composeInput, inputFocused ? styles.composeFocused : styles.composeIdle]}
              accessibilityLabel="한마디"
            />
            <View style={styles.composeFoot}>
              {count ? <Text style={[styles.countText, count.over && styles.countOver]} accessibilityLiveRegion="polite">{count.text}</Text> : null}
            </View>
            {compose.initial && !check.ok && check.reason === 'empty' ? <Text style={styles.composeHint}>지우려면 ⋯의 '한마디 지우기'를 눌러 주세요</Text> : null}
          </View>
        </View>
        <View
          style={[styles.composeBar, { marginBottom: keyboardPad, paddingBottom: LAYOUT.barTop + (keyboard > 0 ? 0 : insets.bottom) }]}
          onLayout={(event) => { const bar = Math.round(event.nativeEvent.layout.height); setComposeParts((current) => current.bar === bar ? current : { ...current, bar }); }}
        >
          <PrimaryAction label={compose.saving ? '저장 중…' : '저장'} busy={compose.saving} disabled={!check.ok} onPress={() => { void saveCompose(); }} style={keyboard > 0 ? styles.composeSaveOverKeyboard : undefined} />
        </View>
      </View>
    );
  }

  // ── 3-1 보기 ──
  const available = screenHeight - headerTop - viewBar;
  return (
    <View ref={rootRef} style={styles.viewerRoot} onLayout={onRootLayout}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <BIconButton icon="back" label="뒤로" onPress={() => { if (!handleBack()) onBack(); }} />
        <View style={styles.headerSpacer} />
        {conflict ? null : <BIconButton icon="more" label="더 보기" disabled={busy} onPress={() => setMoreOpen(true)} />}
      </View>
      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        scrollEnabled={!conflict && !sending}
        showsHorizontalScrollIndicator={false}
        contentOffset={{ x: index * width, y: 0 }}
        onMomentumScrollEnd={(event) => {
          const next = photos[Math.max(0, Math.min(photos.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)))];
          if (next && next.id !== photoId) onPhotoIdChange(next.id);
        }}
      >
        {photos.map((item) => {
          const size = viewerPhotoSize({
            width, screenHeight, available, textHeight: textHeights[item.id] ?? 0, ratio: ratioOf(item),
            maxRatio: PHOTO.viewerMaxRatio, minRatio: NOTE.viewerMinRatio,
          });
          const label = photoAccessibilityLabel(notes?.dayTitleOf?.(item), captionView(item, groupShared, notes?.myName));
          return (
            <ScrollView key={item.id} style={{ width }} contentContainerStyle={styles.page}>
              <View accessible accessibilityLabel={label}>{renderImage(item, size)}</View>
              <View style={styles.noteArea} onLayout={(event) => {
                const measured = Math.round(event.nativeEvent.layout.height);
                setTextHeights((current) => current[item.id] === measured ? current : { ...current, [item.id]: measured });
              }}>
                {renderNoteArea(item)}
              </View>
            </ScrollView>
          );
        })}
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: insets.bottom + LAYOUT.barBottom }]}>
        {conflict?.kind === 'other' ? (
          <>
            <PrimaryAction label="내 글 복사하기" onPress={() => { void copyMine(); }} />
            <SmallAction label="내 글 버리기" danger floating={false} onPress={confirmDropMine} />
          </>
        ) : conflict ? (
          <PrimaryAction label={sending ? '저장 중…' : '이 글로 저장'} busy={sending} disabled={!choice} onPress={() => { void saveChoice(); }} />
        ) : coverPhotoId === photo.id ? (
          <SmallAction label="대표로 표시 중" floating={false} disabled onPress={() => undefined} />
        ) : !shared || photo.storageKey ? (
          <SmallAction label="대표로 설정" floating={false} disabled={busy} onPress={() => onSetCover(photo)} />
        ) : null}
      </View>
      <MoreSheet visible={moreOpen} items={moreItems} onClose={() => setMoreOpen(false)} />
      {toast ? <Toast key={toast} message={toast} onHide={() => setToast(null)} style={{ bottom: viewBar + STATE.toastGap }} /> : null}
    </View>
  );
}
