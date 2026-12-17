import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseGlassBackgroundPhotoUri } from '../src/domain/glassBackgroundChoice.ts';

const photo = (id) => ({ id, uri: `file:///${id}.jpg`, addedAt: '2026-10-01T00:00:00.000Z' });
const homeTrip = { id: 'home', photos: [photo('home-a'), photo('home-b')], coverPhotoId: 'home-b' };
const otherTrip = { id: 'other', photos: [photo('other-a')] };
const bareTrip = { id: 'bare', photos: [] };

test('signed out screens never show a photo, even when trips have photos', () => {
  assert.equal(chooseGlassBackgroundPhotoUri({ signedIn: false, insideTrip: false, tripsInHomeOrder: [homeTrip] }), undefined);
  assert.equal(chooseGlassBackgroundPhotoUri({ signedIn: false, insideTrip: true, currentTrip: otherTrip, tripsInHomeOrder: [homeTrip] }), undefined);
});

test('inside a trip uses that trip cover photo', () => {
  assert.equal(chooseGlassBackgroundPhotoUri({ signedIn: true, insideTrip: true, currentTrip: otherTrip, tripsInHomeOrder: [homeTrip, otherTrip] }), 'file:///other-a.jpg');
});

test('inside a trip without photos stays plain and does not borrow another trip photo', () => {
  assert.equal(chooseGlassBackgroundPhotoUri({ signedIn: true, insideTrip: true, currentTrip: bareTrip, tripsInHomeOrder: [homeTrip, bareTrip] }), undefined);
});

test('every other screen uses the home trip cover photo', () => {
  assert.equal(chooseGlassBackgroundPhotoUri({ signedIn: true, insideTrip: false, currentTrip: otherTrip, tripsInHomeOrder: [homeTrip, otherTrip] }), 'file:///home-b.jpg');
});

test('every other screen stays plain when the home trip has no photo or there are no trips', () => {
  assert.equal(chooseGlassBackgroundPhotoUri({ signedIn: true, insideTrip: false, tripsInHomeOrder: [bareTrip, homeTrip] }), undefined);
  assert.equal(chooseGlassBackgroundPhotoUri({ signedIn: true, insideTrip: false, tripsInHomeOrder: [] }), undefined);
});
