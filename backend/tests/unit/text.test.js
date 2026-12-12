import test from 'node:test';
import assert from 'node:assert/strict';
import { extractHashtags, formatDateToDateTime } from '../../helpers/text.js';

test('extractHashtags lowercases tags and drops the #', () => {
  assert.deepEqual(extractHashtags('Finals are #Over, time to #sleep'), ['over', 'sleep']);
});

test('extractHashtags returns an empty list when there is nothing to find', () => {
  assert.deepEqual(extractHashtags('no tags here'), []);
  assert.deepEqual(extractHashtags(undefined), []);
});

test('formatDateToDateTime zero-pads every field', () => {
  assert.equal(formatDateToDateTime(new Date(2025, 4, 6, 3, 2, 1)), '2025-05-06 03:02:01');
});
