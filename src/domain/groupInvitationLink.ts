const invitationAddress = 'moyeogo://group-invite';
const tokenPattern = /^[0-9a-f]{64}$/;

export type GroupInvitationLink = { kind: 'valid'; token: string } | { kind: 'invalid' };

export function formatGroupInvitationLink(token: string): string {
  if (!tokenPattern.test(token)) throw new Error('invitation_invalid');
  return `${invitationAddress}?token=${token}`;
}

export function parseGroupInvitationLink(value: string): GroupInvitationLink | null {
  const address = value.trim();
  if (!/^moyeogo:\/\/group-invite(?=[/?#:]|$)/i.test(address)) return null;
  const match = /^moyeogo:\/\/group-invite\/?\?token=([0-9a-f]{64})$/i.exec(address);
  return match && tokenPattern.test(match[1]) ? { kind: 'valid', token: match[1] } : { kind: 'invalid' };
}

/** Keeps one incoming link in memory, bound to the first signed-in account that sees it. */
export class GroupInvitationLinkSession {
  private userId: string | null = null;
  private link: GroupInvitationLink | null = null;
  private accepting: GroupInvitationLink | null = null;

  setUser(userId: string | null) {
    if (this.userId !== null && userId !== this.userId) this.clear();
    this.userId = userId;
    return this.link;
  }

  receive(link: GroupInvitationLink) {
    if (link.kind === 'valid' && this.link?.kind === 'valid' && this.link.token === link.token) return this.link;
    this.link = link;
    return link;
  }

  clear() {
    this.link = null;
  }

  isCurrent(link: GroupInvitationLink, userId: string) {
    return this.link === link && this.userId === userId;
  }

  beginAcceptance(link: GroupInvitationLink, userId: string) {
    if (this.accepting || link.kind !== 'valid' || !this.isCurrent(link, userId)) return false;
    this.accepting = link;
    return true;
  }

  finishAcceptance(link: GroupInvitationLink) {
    if (this.accepting === link) this.accepting = null;
  }
}
