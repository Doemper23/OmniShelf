import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { runEnrichment, useEnrichment } from '@/lib/enrich';
import { buildCsv, buildJsonBackup, exportFileName } from '@/lib/io/exporters';
import { pickImportFile } from '@/lib/io/files';
import { ImportError, ParsedImport, parseImportFile } from '@/lib/io/importers';
import { saveExport } from '@/lib/io/files';
import { TITLE_LANGUAGES } from '@/lib/languages';
import { canUse } from '@/lib/monetization';
import { useSettings } from '@/store/settings';
import { ImportSummary, useShelf } from '@/store/shelf';
import { colors, fonts, space } from '@/theme';
import { CATEGORY_META } from '@/types';

const SOURCE_NAMES = { letterboxd: 'Letterboxd', goodreads: 'Goodreads', omnishelf: 'OmniShelf backup' } as const;

export default function SettingsScreen() {
  const { titleLanguage, setTitleLanguage } = useSettings();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedImport | null>(null);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const enrichment = useEnrichment();
  const itemCount = useShelf((s) => Object.keys(s.items).length);

  const choose = async () => {
    setError(null);
    setResult(null);
    setPreview(null);
    try {
      setBusy(true);
      const file = await pickImportFile();
      if (file) setPreview(parseImportFile(file.name, file.bytes));
    } catch (e) {
      setError(e instanceof ImportError ? e.message : 'Could not read that file.');
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = () => {
    if (!preview) return;
    setResult(useShelf.getState().importItems(preview.items, preview.topLists));
    setPreview(null);
    runEnrichment(); // covers & title variants for the new items, in the background
  };

  const doExport = async (kind: 'json' | 'csv') => {
    setError(null);
    try {
      const state = useShelf.getState();
      if (kind === 'json') await saveExport(exportFileName('json'), buildJsonBackup(state), 'application/json');
      else await saveExport(exportFileName('csv'), buildCsv(Object.values(state.items)), 'text/csv');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    }
  };

  const counts = preview
    ? {
        want: preview.items.filter((i) => i.status === 'want').length,
        done: preview.items.filter((i) => i.status === 'done').length,
        cats: Array.from(new Set(preview.items.map((i) => CATEGORY_META[i.category].plural))).join(', '),
      }
    : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.h}>Title language</Text>
      <Text style={styles.p}>
        Titles are shown in this language when a translation is known; otherwise the catalogue title is used. Search
        works in any language.
      </Text>
      <View style={styles.langs}>
        {TITLE_LANGUAGES.map((l) => (
          <Pressable
            key={l.code}
            onPress={() => setTitleLanguage(l.code)}
            style={[styles.lang, titleLanguage === l.code && styles.langActive]}
            accessibilityRole="radio"
            accessibilityState={{ selected: titleLanguage === l.code }}
          >
            <Text style={[styles.langText, titleLanguage === l.code && styles.langTextActive]}>{l.name}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.h}>Import</Text>
      <Text style={styles.p}>
        Bring your lists from other apps. Duplicates are merged, even if the title is in another language.{'\n'}•
        Letterboxd: Settings → Data → Export your data (pick the ZIP){'\n'}• Goodreads: My Books → Import and export →
        Export Library (CSV){'\n'}• An OmniShelf backup (JSON or CSV)
      </Text>
      <Pressable style={styles.primary} onPress={choose} disabled={busy}>
        {busy ? <ActivityIndicator color={colors.wall} /> : <Text style={styles.primaryText}>Choose file…</Text>}
      </Pressable>

      {preview && counts ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{SOURCE_NAMES[preview.source]}</Text>
          <Text style={styles.p}>
            {preview.items.length} item(s) found{counts.cats ? ` (${counts.cats})` : ''}: {counts.want} for the shelf,{' '}
            {counts.done} finished.
          </Text>
          {preview.warnings.map((w) => (
            <Text key={w} style={styles.warn}>
              {w}
            </Text>
          ))}
          <View style={styles.row}>
            <Pressable style={styles.primarySmall} onPress={confirmImport}>
              <Text style={styles.primaryText}>Import</Text>
            </Pressable>
            <Pressable style={styles.secondary} onPress={() => setPreview(null)}>
              <Text style={styles.secondaryText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {result ? (
        <Text style={styles.ok}>
          ✓ {result.added} added, {result.updated} updated, {result.unchanged} already on your shelf.
        </Text>
      ) : null}
      {enrichment.running ? (
        <Text style={styles.p}>
          Fetching covers & translated titles… {enrichment.done}/{enrichment.total}
        </Text>
      ) : null}

      <Text style={styles.h}>Export</Text>
      <Text style={styles.p}>
        {itemCount} item(s). JSON is a full backup (re-importable, includes Top 10s); CSV opens in any spreadsheet.
      </Text>
      <View style={styles.row}>
        <Pressable style={styles.secondary} onPress={() => doExport('json')} disabled={!canUse('export')}>
          <Text style={styles.secondaryText}>Export backup (JSON)</Text>
        </Pressable>
        <Pressable style={styles.secondary} onPress={() => doExport('csv')} disabled={!canUse('export')}>
          <Text style={styles.secondaryText}>Export CSV</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: space(5), paddingBottom: space(12), gap: space(3) },
  h: { color: colors.paperDim, fontSize: 12, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: space(4) },
  p: { color: colors.paperDim, lineHeight: 20 },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  lang: { paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: 999, borderWidth: 1, borderColor: colors.cardBorder },
  langActive: { backgroundColor: colors.brass, borderColor: colors.brass },
  langText: { color: colors.paperDim },
  langTextActive: { color: colors.wall, fontWeight: '700' },
  primary: { backgroundColor: colors.brass, padding: space(3.5), borderRadius: 8, alignItems: 'center' },
  primarySmall: { backgroundColor: colors.brass, paddingVertical: space(2.5), paddingHorizontal: space(5), borderRadius: 8 },
  primaryText: { color: colors.wall, fontWeight: '700' },
  secondary: { borderWidth: 1, borderColor: colors.cardBorder, paddingVertical: space(2.5), paddingHorizontal: space(4), borderRadius: 8 },
  secondaryText: { color: colors.paper },
  row: { flexDirection: 'row', gap: space(2), flexWrap: 'wrap' },
  card: { backgroundColor: colors.card, borderColor: colors.cardBorder, borderWidth: 1, borderRadius: 8, padding: space(4), gap: space(2) },
  cardTitle: { color: colors.paper, fontFamily: fonts.serif, fontSize: 18, fontWeight: '700' },
  warn: { color: colors.brass, fontSize: 13 },
  ok: { color: colors.success, fontWeight: '600' },
  error: { color: colors.danger },
});
