import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sortChatsByCreatedAtDesc } from './sortChats';

describe('sortChatsByCreatedAtDesc', () => {
  it('puts newest chats first even when the database order is scrambled', () => {
    const fourMinutes = new Date('2026-12-03T12:10:00+08:00').toString();
    const thirtySixMinutes = new Date('2026-12-03T11:38:00+08:00').toString();
    const fortySevenMinutes = new Date('2026-12-03T11:27:00+08:00').toString();
    const twentyHours = new Date('2026-12-02T16:14:00+08:00').toString();
    const twentyOneHours = new Date('2026-12-02T15:14:00+08:00').toString();
    const oneDay = new Date('2026-12-02T12:14:00+08:00').toString();
    const fiveDays = new Date('2026-11-28T12:14:00+08:00').toString();
    const sixDays = new Date('2026-11-27T12:14:00+08:00').toString();

    const chats = [
      { id: '4min', createdAt: fourMinutes },
      { id: '20h', createdAt: twentyHours },
      { id: '21h', createdAt: twentyOneHours },
      { id: '1d', createdAt: oneDay },
      { id: '5d', createdAt: fiveDays },
      { id: '36min', createdAt: thirtySixMinutes },
      { id: '47min', createdAt: fortySevenMinutes },
      { id: '6d', createdAt: sixDays },
    ];

    expect(sortChatsByCreatedAtDesc(chats).map((chat) => chat.id)).toEqual([
      '4min',
      '36min',
      '47min',
      '20h',
      '21h',
      '1d',
      '5d',
      '6d',
    ]);
  });

  it('parses Date.toString timestamps instead of sorting them as text', () => {
    const wednesday = 'Wed Dec 03 2026 12:00:00 GMT+0800';
    const tuesday = 'Tue Dec 02 2026 12:00:00 GMT+0800';
    const monday = 'Mon Nov 30 2026 12:00:00 GMT+0800';

    expect(
      sortChatsByCreatedAtDesc([
        { id: 'mon', createdAt: monday },
        { id: 'wed', createdAt: wednesday },
        { id: 'tue', createdAt: tuesday },
      ]).map((chat) => chat.id),
    ).toEqual(['wed', 'tue', 'mon']);
  });
});

describe('history chat list wiring', () => {
  it('sorts GET /api/chats by createdAt instead of reversing the query', () => {
    const route = readFileSync(
      path.join(__dirname, '../../app/api/chats/route.ts'),
      'utf8',
    );
    expect(route).toMatch(/sortChatsByCreatedAtDesc/);
    expect(route).not.toMatch(/chatList\s*=\s*chatList\.reverse\(\)/);
  });
});
