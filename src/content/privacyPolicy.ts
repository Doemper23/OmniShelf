export interface PolicySection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

/** Adatvédelmi tájékoztató. A `{operator}` és `{email}` a build beállításaiból töltődik ki. Jogász általi átnézés kell az éles indulás előtt. */
export const PRIVACY_POLICY: PolicySection[] = [
  {
    heading: 'Ki az adatkezelő',
    paragraphs: ['Az OmniShelf üzemeltetője {operator} (az „adatkezelő”). Az adataiddal kapcsolatos kérdéseket és kéréseket ide küldheted: {email}.'],
  },
  {
    heading: 'Milyen adatot kezelünk',
    bullets: [
      'Fiók: az e-mail-címed, a jelszavad (csak sózott lenyomatként tárolja a hitelesítési szolgáltatónk), a neved, valamint ha megadod, a felhasználóneved és egy rövid bemutatkozás. Ha Google- vagy Apple-fiókkal lépsz be, megkapjuk az azonosítódat, valamint az általuk megosztott nevet és e-mail-címet.',
      'Könyvtár: a mentett címek és minden, amit hozzájuk adsz: kategória, állapot, haladás, megnézett epizódok, értékelés, jegyzet, címke, lista, és hogy megvan-e fizikai példányban, időbélyegekkel.',
      'Technikai adatok: az IP-címedet és a kérések adatait a tárhely- és háttérszolgáltatóink dolgozzák fel a szolgáltatás nyújtásához és biztonságához.',
      'Önkéntes használati statisztika: csak akkor, ha a Profil → Adatvédelem és adatok oldalon bekapcsolod. Véletlenszerű telepítési azonosító, eseménynevek (például „tétel hozzáadva”) és a platform. Soha nem küldünk címeket, jegyzeteket, e-mail-címet vagy fiókazonosítót.',
      'Keresések: a keresett szavak a katalógus-szolgáltatókhoz kerülnek, hogy találatokat és borítókat adjanak (lásd lent).',
    ],
  },
  {
    heading: 'Miért és milyen jogalappal kezeljük',
    bullets: [
      'Az alkalmazás működtetéséhez, a könyvtárad tárolásához és az eszközeid közötti szinkronhoz: a veled kötött szerződés teljesítése (GDPR 6. cikk (1) b)).',
      'A szolgáltatás védelméhez, visszaélések megelőzéséhez és hibák javításához: jogos érdekünk (GDPR 6. cikk (1) f)).',
      'A használati statisztikához: a hozzájárulásod (GDPR 6. cikk (1) a)), amelyet az alkalmazásban bármikor visszavonhatsz.',
    ],
    paragraphs: ['Az adataidat nem adjuk el, és nem használjuk reklámra vagy profilalkotásra.'],
  },
  {
    heading: 'Kik kapnak adatot',
    bullets: [
      'Supabase: adatbázis, hitelesítés és szerverfüggvények. A projektünk az EU-ban (Frankfurt) fut.',
      'Cloudflare: a webalkalmazás tárhelye és kiszolgálása.',
      'Katalógus-szolgáltatók a címek és borítók megtalálásához: TMDB, Twitch/IGDB, Steam, Apple (iTunes), Deezer, Open Library, Google Books, AniList, TVmaze, MusicBrainz a Cover Art Archive-val, valamint a Wikimedia (Wikidata, Wikipedia). A TMDB, IGDB, Steam, iTunes, Deezer, valamint a címváltozatok, könyvborítók és sorozat-epizódlisták lekérdezése (Wikidata, Open Library, Google Books, TVmaze) a mi szerverünkön keresztül történik, ezért ezek nem látják az IP-címedet. A kereséseid egy része (Open Library, AniList, TVmaze, MusicBrainz, Wikimedia) közvetlenül az eszközödről indul. A borítóképeket a szolgáltatók képszerverei közvetlenül szolgálják ki.',
      'Google vagy Apple, csak ha általuk választod a bejelentkezést.',
    ],
    paragraphs: ['A szerverünk közös gyorsítótárat és sorozatkatalógust tart a katalógusok válaszairól (például „keresőszöveg → találatok”, „sorozat → epizódlista”). Ezek nincsenek felhasználóhoz kötve.'],
  },
  {
    heading: 'Az EU/EGT-n kívüli adattovábbítás',
    paragraphs: ['Egyes szolgáltatók az EU/EGT-n kívül működnek. Ahol személyes adat kerül oda, ott a szolgáltatók által nyújtott garanciákra, például az EU általános szerződési feltételeire (SCC) támaszkodunk.'],
  },
  {
    heading: 'Meddig őrizzük',
    bullets: [
      'Fiók és könyvtár: a fiókod törléséig. Az alkalmazásban: Profil → Adatvédelem és adatok → Fiókom törlése. Ez a felhőben lévő adataidat eltávolítja.',
      'Az eszközödön lévő adatok: amíg nem törlöd (Adatvédelem és adatok → Az eszközön lévő adatok törlése), nem jelentkezel ki, vagy nem távolítod el az alkalmazást.',
      'Gyorsítótárazott katalógusválaszok: legfeljebb 30 napig; a követett sorozatok epizódlistáját addig frissítjük, amíg valaki követi őket.',
    ],
  },
  {
    heading: 'Jogaid',
    paragraphs: [
      'Kérhetsz hozzáférést az adataidhoz, helyesbítést, törlést, az adatkezelés korlátozását és hordozható másolatot, továbbá tiltakozhatsz a jogos érdeken alapuló adatkezelés ellen. A hozzájárulásodat bármikor visszavonhatod.',
      'Ennek nagy részét magad is elvégezheted az alkalmazásban: szerkesztheted a profilodat, mindent exportálhatsz (Profil → Import és export, JSON vagy CSV), törölheted a fiókodat, és kikapcsolhatod a használati statisztikát. Minden másért írj ide: {email}.',
      'Panasszal fordulhatsz az országod adatvédelmi hatóságához is (Magyarországon a Nemzeti Adatvédelmi és Információszabadság Hatóság, NAIH).',
    ],
  },
  {
    heading: 'Böngészőtárolás',
    paragraphs: ['A webalkalmazás a bejelentkezési munkamenetedet és a könyvtáradat a böngésződben tárolja (helyi vagy munkamenet-tárhely). Ez a szolgáltatás működéséhez feltétlenül szükséges. Nem használunk reklám- vagy nyomkövető sütiket.'],
  },
  {
    heading: 'Biztonság',
    paragraphs: ['Az adatok titkosított kapcsolaton keresztül jutnak el hozzánk. Az adatbázisban minden könyvtár- és profilsort sorszintű védelem (row-level security) véd, így egy fiók csak a saját adatait olvashatja.'],
  },
  {
    heading: 'Gyermekek',
    paragraphs: ['Az OmniShelf nem 16 év alatti gyermekeknek készült.'],
  },
  {
    heading: 'Változások',
    paragraphs: ['Ha megváltoztatjuk az adatkezelést, frissítjük ezt az oldalt és a fenti dátumot. Jelentős változásról az alkalmazásban is értesítünk.'],
  },
];
