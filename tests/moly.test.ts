import { zipSync, strToU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { molyRating, parseMolyDate, splitBook } from '@/lib/io/moly';
import { parseImportFile } from '@/lib/io/importers';

// Synthetic data in the structure of a Moly.hu export (invented entries).
const wrap = (inner: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<xml>\n${inner}\n</xml>`;
const READINGS = wrap(`
<reading><book>Frank Herbert: Dűne</book><publisher>Szukits</publisher><year_of_publication>2005</year_of_publication><created_at>2013. május 19., 01:44</created_at><start_time>2013. május 19., 01:44</start_time><end_time>2013. június  2., 08:29</end_time><earlier>false</earlier><stopped>false</stopped><pages>640</pages><note></note></reading>
<reading><book>Jane Austen: Büszkeség és balítélet</book><created_at>2013. június  2., 08:11</created_at><start_time>2013. június  2., 08:11</start_time><end_time>2013. június  9., 00:38</end_time><earlier>false</earlier><stopped>true</stopped><pages></pages><note></note></reading>
<reading><book>Jane Austen: Büszkeség és balítélet</book><created_at>2014. január  3., 04:57</created_at><start_time>2014. január  3., 04:57</start_time><end_time>2014. február  4., 03:51</end_time><earlier>false</earlier><stopped>false</stopped><pages></pages><note>Újraolvasás</note></reading>
<reading><book>Karel Čapek: Rabló</book><created_at>2015. március 1., 10:00</created_at><start_time>2015. március 1., 10:00</start_time><end_time></end_time><earlier>false</earlier><stopped>false</stopped></reading>
<reading><book>Egy Korábbi: Könyv</book><created_at>2013. április 1., 10:00</created_at><start_time></start_time><end_time></end_time><earlier>true</earlier><stopped>false</stopped></reading>`);
const REVIEWS = wrap(`
<review><book>Frank Herbert: Dűne</book><created_at>2013. június  2., 08:29</created_at><rating>9</rating><review>Klasszikus.</review></review>
<review><book>Valaki: Csak értékelt</book><created_at>2013. június  9., 11:13</created_at><rating>7</rating><review></review></review>`);
const COPIES = wrap(`
<copy><id>1</id><book>Frank Herbert: Dűne</book><created_at>2013. május 19., 01:44</created_at><note></note><to_sell>false</to_sell><to_swap>false</to_swap><price></price></copy>
<copy><id>2</id><book>Birtokolt: Olvasatlan</book><created_at>2013. május 20., 01:44</created_at><note></note><to_sell>false</to_sell><to_swap>false</to_swap><price></price></copy>`);
const WISHES = wrap(`<wish><book>Kívánt: Könyv</book><created_at>2013. április  9., 20:29</created_at><note></note></wish>`);
const SHELVES = wrap(`<shelf><title>Olvasnivaló</title><created_at>2013. április  9., 20:29</created_at><books><book>Kívánt: Könyv</book></books></shelf>`);
const PRIVATE = wrap(`<profile><login>x</login><email>secret@example.test</email></profile>`);

const zip = () =>
  zipSync({ 'readings.xml': strToU8(READINGS), 'reviews.xml': strToU8(REVIEWS), 'copies.xml': strToU8(COPIES), 'wishes.xml': strToU8(WISHES), 'shelves.xml': strToU8(SHELVES), 'profile.xml': strToU8(PRIVATE), 'messages.xml': strToU8(wrap('<thread></thread>')) });

describe('Moly.hu export', () => {
  const out = parseImportFile('dome-20261201.zip', zip());
  const by = (title: string) => out.items.find((i) => i.title === title)!;

  it('is recognised and merges all files into one library', () => {
    expect(out.source).toBe('moly');
    expect(out.items).toHaveLength(7);
    expect(out.files).toBe('readings 5 · reviews 2 · copies 2 · wishes 1 · shelves 1');
  });

  it('splits "Author: Title" and reads reading data (status, dates, publisher, pages)', () => {
    expect(by('Dűne')).toMatchObject({
      creator: 'Frank Herbert', category: 'book', status: 'completed', year: 2005, details: { publisher: 'Szukits', pages: 640 },
      startedAt: Date.UTC(2013, 4, 19, 1, 44), finishedAt: Date.UTC(2013, 5, 2, 8, 29), importedFrom: 'moly',
    });
  });

  it('lets a later finished reading win over an earlier dropped one', () => {
    expect(by('Büszkeség és balítélet')).toMatchObject({ status: 'completed', finishedAt: Date.UTC(2014, 1, 4, 3, 51), note: 'Újraolvasás' });
  });

  it('treats an open reading as in progress and "earlier" as read', () => {
    expect(by('Rabló').status).toBe('in_progress');
    expect(by('Könyv')).toMatchObject({ status: 'completed', creator: 'Egy Korábbi' });
  });

  it('converts the 1–10 rating to stars, keeps the review as a note, and a rating alone means read', () => {
    expect(by('Dűne')).toMatchObject({ rating: 5, note: 'Klasszikus.' });
    expect(by('Csak értékelt')).toMatchObject({ rating: 4, status: 'completed' });
  });

  it('marks owned copies, queues unread copies and wishes, and turns shelves into tags', () => {
    expect(by('Dűne').owned).toBe(true);
    expect(by('Olvasatlan')).toMatchObject({ owned: true, status: 'queue' });
    expect(by('Könyv')).toBeDefined();
    const wish = out.items.find((i) => i.creator === 'Kívánt')!;
    expect(wish).toMatchObject({ status: 'queue', tags: ['olvasnivaló'] });
  });

  it('never reads private files', () => {
    const json = JSON.stringify(out);
    expect(json).not.toContain('secret@example.test');
    expect(out.warnings[0]).toMatch(/Not read \(private\): profile, messages/);
  });

  it('also accepts a single Moly XML file', () => {
    const single = parseImportFile('readings.xml', strToU8(READINGS));
    expect(single.source).toBe('moly');
    expect(single.items).toHaveLength(4);
  });
});

describe('Moly helpers', () => {
  it('parses Hungarian dates with padded days and optional time', () => {
    expect(parseMolyDate('2013. június  2., 08:11')).toBe(Date.UTC(2013, 5, 2, 8, 11));
    expect(parseMolyDate('2017. január 16., 18:09')).toBe(Date.UTC(2017, 0, 16, 18, 9));
    expect(parseMolyDate('2013. szeptember 1.')).toBe(Date.UTC(2013, 8, 1));
    expect(parseMolyDate('2013. május 19., 01:44')).toBe(Date.UTC(2013, 4, 19, 1, 44));
    expect(parseMolyDate('2013. március  6., 19:02')).toBe(Date.UTC(2013, 2, 6, 19, 2));
    expect(parseMolyDate('')).toBeUndefined();
  });

  it('splits only the first colon and handles books without an author', () => {
    expect(splitBook('Umberto Eco: A rózsa neve: regény')).toEqual({ creator: 'Umberto Eco', title: 'A rózsa neve: regény' });
    expect(splitBook('Önálló cím')).toEqual({ title: 'Önálló cím' });
  });

  it('halves 10-point ratings', () => {
    expect([molyRating('10'), molyRating('7'), molyRating('1'), molyRating('4'), molyRating('0'), molyRating('')]).toEqual([5, 4, 1, 4, undefined, undefined]);
  });
});
