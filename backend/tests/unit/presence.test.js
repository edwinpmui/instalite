import test from 'node:test';
import assert from 'node:assert/strict';
import { connectSocket, disconnectSocket, socketIdFor, markOnline, markOffline, listOnline } from '../../helpers/presence.js';

test('a socket is tracked until it disconnects', () => {
  connectSocket(7, 'socket-a');
  assert.equal(socketIdFor(7), 'socket-a');
  assert.equal(disconnectSocket('socket-a'), 7);
  assert.equal(socketIdFor(7), undefined);
  assert.equal(disconnectSocket('socket-a'), undefined);
});

test('logging out removes only that user', () => {
  markOnline(1);
  markOnline(2);
  markOffline(1);
  assert.deepEqual(listOnline(), [2]);
});
