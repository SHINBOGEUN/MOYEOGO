import assert from 'node:assert/strict';
import test from 'node:test';
import { createAuthCallbackHandler } from '../src/domain/authCallback.ts';
import {
  formatGroupInvitationLink,
  GroupInvitationLinkSession,
  parseGroupInvitationLink,
} from '../src/domain/groupInvitationLink.ts';

const firstToken = 'a'.repeat(64);
const secondToken = 'b'.repeat(64);
const invite = (token = firstToken) => parseGroupInvitationLink(formatGroupInvitationLink(token));

test('shared invitation links parse separately from OAuth callbacks', async () => {
  const oauthCodes = [];
  const handleAuth = createAuthCallbackHandler('moyeogo://auth/callback', async (code) => oauthCodes.push(code));
  const sharedLink = formatGroupInvitationLink(firstToken);
  assert.deepEqual(parseGroupInvitationLink(sharedLink), { kind: 'valid', token: firstToken });
  assert.equal(handleAuth(sharedLink), null);
  const authLink = 'moyeogo://auth/callback?code=oauth-code';
  assert.equal(parseGroupInvitationLink(authLink), null);
  await handleAuth(authLink);
  assert.deepEqual(oauthCodes, ['oauth-code']);
});

test('malformed and unrelated links cannot supply an invitation token', () => {
  const link = formatGroupInvitationLink(firstToken);
  for (const malformed of [
    'moyeogo://group-invite',
    'moyeogo://group-invite?token=short',
    'moyeogo://group-invite?token=' + firstToken.toUpperCase(),
    link + '&token=' + secondToken,
    link + '#fragment',
    'moyeogo://group-invite:123?token=' + firstToken,
  ]) assert.deepEqual(parseGroupInvitationLink(malformed), { kind: 'invalid' });
  assert.equal(parseGroupInvitationLink(link.replace('moyeogo:', 'https:')), null);
  assert.equal(parseGroupInvitationLink(link.replace('group-invite', 'group-invite.example')), null);
  assert.throws(() => formatGroupInvitationLink('invalid'));
});

test('a link opened before sign-in follows the first account and requires separate acceptance', () => {
  const session = new GroupInvitationLinkSession();
  const link = session.receive(invite());
  assert.equal(session.beginAcceptance(link, 'first-user'), false);
  assert.equal(session.setUser('first-user'), link);
  assert.equal(session.isCurrent(link, 'first-user'), true);
  assert.equal(session.receive(invite()), link);
  assert.equal(session.beginAcceptance(link, 'first-user'), true);
  assert.equal(session.beginAcceptance(link, 'first-user'), false);
  session.finishAcceptance(link);
  assert.equal(session.beginAcceptance(link, 'first-user'), true);
});

test('account changes and newly opened links invalidate stale responses', () => {
  const session = new GroupInvitationLinkSession();
  session.setUser('first-user');
  const link = session.receive(invite());
  assert.equal(session.beginAcceptance(link, 'first-user'), true);
  assert.equal(session.setUser(null), null);
  assert.equal(session.setUser('first-user'), null);
  assert.equal(session.isCurrent(link, 'first-user'), false);
  assert.equal(session.setUser('second-user'), null);
  const newLink = session.receive(invite(secondToken));
  assert.equal(session.isCurrent(link, 'second-user'), false);
  session.finishAcceptance(link);
  assert.equal(session.beginAcceptance(newLink, 'second-user'), true);
  session.clear();
  assert.equal(session.isCurrent(newLink, 'second-user'), false);
});
