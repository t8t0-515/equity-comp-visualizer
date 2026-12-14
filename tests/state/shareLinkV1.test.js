// Version 1 of the share link is fixed (CLAUDE.md section 6): the site has
// been published, so links are out in the world. The fixture freezes the
// state's key tree and a set of links written by version 1. A change to the
// shape fails the first test until STATE_VERSION is bumped and a migration
// added; the links must open after that change too.

import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/share-links-v1.json';
import { defaults, STATE_VERSION } from '../../src/state/defaults.js';
import { decodeHash } from '../../src/state/urlSync.js';

const tree = (v) =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? Object.fromEntries(Object.keys(v).map((k) => [k, tree(v[k])])) : typeof v;

describe('share link version 1 is fixed', () => {
  it('keeps the version 1 shape while STATE_VERSION is 1', () => {
    if (STATE_VERSION !== 1) return; // a new version brings its own migration and fixture
    expect(tree(defaults)).toEqual(fixture.shape);
  });

  it.each(fixture.links.map((link) => [link.label, link]))('opens a version 1 link: %s', (_, link) => {
    const { state, notice } = decodeHash(link.hash);
    expect(notice).toBeNull();
    const { selection, ...ui } = state.ui;
    expect(selection).toBeNull();
    // After a bump, compare with the migrated link.state instead.
    expect({ ...state, ui }).toEqual(link.state);
  });
});
