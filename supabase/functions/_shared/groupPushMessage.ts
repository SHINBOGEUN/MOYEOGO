// Pure title/body builder for group notification pushes. Kept dependency-free so
// the app's Node test runner can import it directly.

export type GroupPushNotification = {
  type: string;
  groupName?: string | null;
  memberName?: string | null;
  tripName?: string | null;
};

export const groupNotificationChannel = 'group-updates';

function text(value: string | null | undefined, fallback: string): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed || fallback;
}

/** Returns null for an unknown type so the caller sends nothing. */
export function groupPushMessage(push: GroupPushNotification): { title: string; body: string } | null {
  const groupName = text(push.groupName, '모임');
  const memberName = text(push.memberName, '멤버');
  const tripName = text(push.tripName, '여행');
  switch (push.type) {
    case 'member_left':
      return { title: '모임 탈퇴', body: `${groupName}에서 ${memberName}님이 탈퇴했어요.` };
    case 'group_invitation':
      return { title: '모임 초대', body: `${groupName} 모임에 ${memberName} 이름으로 초대됐어요.` };
    case 'invitation_accepted':
      return { title: '초대 수락', body: `${groupName} 모임 초대를 ${memberName}님이 수락했어요.` };
    case 'trip_start_prompt':
      return { title: '여행 시작할까요?', body: `${tripName} 여행 예정일이에요. 앱에서 여행을 시작해 주세요.` };
    case 'trip_started':
      return { title: '여행 시작', body: `${tripName} 여행이 시작됐어요.` };
    case 'trip_created':
      return { title: '새 여행이 추가됐어요', body: `${groupName} 모임에 ${tripName} 여행이 추가됐어요.` };
    case 'settlement_requested':
      return { title: '정산 요청', body: `${memberName}님이 ${tripName} 정산을 요청했어요. 보낼 금액을 확인해 주세요.` };
    default:
      return null;
  }
}
