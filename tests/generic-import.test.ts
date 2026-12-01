import { describe, expect, it } from 'vitest';
import { decodeText, detectDelimiter, mapColumns, parseLooseDate, parseRating, parseShelf } from '@/lib/io/generic';
import { ImportError, parseImportFile } from '@/lib/io/importers';

const utf8 = (s: string) => new TextEncoder().encode(s);

const MOLY_CSV = [
  'Cím;Szerző;Kiadó;Kiadás éve;ISBN;Oldalszám;Polc;Értékelés;Olvasás vége;Megjegyzés',
  'Alapítvány;Isaac Asimov;Gabo;2009;9789633768853;320;Elolvasott;5;2023. 05. 14.;"Zseniális; újraolvasom"',
  'A Gyűrűk Ura;J. R. R. Tolkien;Európa;2002;;1200;"Olvasom, fantasy";;;',
  'Dűne;Frank Herbert;Szukits;2005;;;Várólista;;;',
  'Valami;Valaki;;;;;Félbehagyott;2;;',
  'Alapítvány;Isaac Asimov;Gabo;2009;9789633768853;320;Elolvasott;5;2023. 05. 14.;',
].join('\n');

describe('generic / Moly-style import', () => {
  it('reads a semicolon CSV with Hungarian headers, statuses, ratings and dates', () => {
    const out = parseImportFile('moly_export.csv', utf8(MOLY_CSV));
    expect(out.source).toBe('moly');
    expect(out.items).toHaveLength(4); // the repeated ISBN is collapsed
    const [a, b, c, d] = out.items;
    expect(a).toMatchObject({
      title: 'Alapítvány', creator: 'Isaac Asimov', category: 'book', status: 'completed', rating: 5, year: 2009,
      note: 'Zseniális; újraolvasom', finishedAt: Date.UTC(2023, 4, 14),
      details: { isbn: '9789633768853', publisher: 'Gabo', pages: 320 },
    });
    expect(a.coverUrl).toContain('/isbn/9789633768853-');
    expect(b).toMatchObject({ title: 'A Gyűrűk Ura', status: 'in_progress', tags: ['fantasy'] });
    expect(c).toMatchObject({ title: 'Dűne', status: 'queue' });
    expect(d).toMatchObject({ title: 'Valami', status: 'dropped', rating: 2 });
    expect(out.sample).toHaveLength(3);
    expect(out.columns).toContain('Cím → title');
  });

  it('decodes legacy Hungarian encodings (Windows-1250 / ISO-8859-2)', () => {
    const text = 'Cím;Szerző\nÁrvíztűrő tükörfúrógép;Ő Ű';
    const special: Record<string, number> = { ő: 0xf5, ű: 0xfb, Ő: 0xd5, Ű: 0xdb };
    const bytes = Uint8Array.from([...text].map((c) => special[c] ?? c.charCodeAt(0)));
    expect(decodeText(bytes)).toBe(text);
    const out = parseImportFile('lista.csv', bytes);
    expect(out.items[0]).toMatchObject({ title: 'Árvíztűrő tükörfúrógép', creator: 'Ő Ű' });
  });

  it('reads XML record lists, including CDATA, entities and attributes', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<konyvek>
  <konyv id="1"><cim>Alapítvány &amp; Birodalom</cim><szerzo>Isaac Asimov</szerzo><polc>Elolvasott</polc><ertekeles>5</ertekeles></konyv>
  <konyv id="2"><cim><![CDATA[Dűne & más]]></cim><szerzo>Frank Herbert</szerzo><polc>Várólista</polc></konyv>
</konyvek>`;
    const out = parseImportFile('moly.xml', utf8(xml));
    expect(out.items.map((i) => i.title)).toEqual(['Alapítvány & Birodalom', 'Dűne & más']);
    expect(out.items[0]).toMatchObject({ status: 'completed', rating: 5 });
    expect(out.items[1].status).toBe('queue');
  });

  it('reads JSON lists, also nested under a key, with 10-point ratings', () => {
    const json = JSON.stringify({ books: [{ title: 'Dune', author: { name: 'Frank Herbert' }, shelf: 'read', rating: 9 }, { title: 'Emma', author: 'Austen', shelf: 'to-read' }] });
    const out = parseImportFile('books.json', utf8(json));
    expect(out.source).toBe('generic');
    expect(out.items[0]).toMatchObject({ title: 'Dune', creator: 'Frank Herbert', status: 'completed', rating: 5 });
    expect(out.items[1].status).toBe('queue');
  });

  it('treats a read date or a rating as "read" when there is no shelf column', () => {
    const out = parseImportFile('x.csv', utf8('Title,Author,Rating,Date Read\nA,B,4,2024-01-02\nC,D,,\nE,F,3,'));
    expect(out.items.map((i) => i.status)).toEqual(['completed', 'queue', 'completed']);
  });

  it('explains which columns it found when there is no title column', () => {
    expect(() => parseImportFile('x.csv', utf8('foo;bar\n1;2\n'))).toThrow(ImportError);
    expect(() => parseImportFile('x.csv', utf8('foo;bar\n1;2\n'))).toThrow(/Columns in this file: foo, bar/);
  });

  it('leaves the dedicated importers alone', () => {
    const lb = 'Date,Name,Year,Letterboxd URI\n2024-01-02,Dune,2021,https://boxd.it/b\n';
    expect(parseImportFile('watchlist.csv', utf8(lb)).source).toBe('letterboxd');
  });
});

describe('generic helpers', () => {
  it('detects delimiters outside quotes', () => {
    expect(detectDelimiter('a;b;c')).toBe(';');
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(detectDelimiter('"a;b",c,d')).toBe(',');
    expect(detectDelimiter('single')).toBe(',');
  });

  it('maps Hungarian and English headers, exact names before fuzzy ones', () => {
    expect(mapColumns(['Könyv címe', 'Szerzők', 'Polcaim', 'Címkék', 'Pontszám', 'Olvasás kezdete'])).toMatchObject({
      title: 'Könyv címe', author: 'Szerzők', shelf: 'Polcaim', tags: 'Címkék', rating: 'Pontszám', dateStarted: 'Olvasás kezdete',
    });
    // "Címkék" (tags) must not be taken for the title when "Cím" exists
    expect(mapColumns(['Címkék', 'Cím']).title).toBe('Cím');
  });

  it('parses shelves, dates and ratings', () => {
    expect(parseShelf('Olvasom, scifi; kedvencek')).toEqual({ status: 'in_progress', tags: ['scifi', 'kedvencek'] });
    expect(parseShelf('Elolvasott / Várólista').status).toBe('completed');
    expect(parseShelf('kölcsönadva')).toEqual({ status: undefined, tags: ['kölcsönadva'] });
    expect(parseLooseDate('2023. 05. 14.')).toBe(Date.UTC(2023, 4, 14));
    expect(parseLooseDate('14.05.2023')).toBe(Date.UTC(2023, 4, 14));
    expect(parseLooseDate('2023/5/4')).toBe(Date.UTC(2023, 4, 4));
    expect(parseLooseDate('semmi')).toBeUndefined();
    expect(parseRating('4,5')).toBe(5);
    expect(parseRating('0')).toBeUndefined();
    expect(parseRating('8')).toBe(4);
  });
});
