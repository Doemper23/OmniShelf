import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Muted } from '@/components/ui';
import { t } from '@/i18n';
import { track } from '@/lib/analytics';
import { runEnrichment, useEnrichment } from '@/lib/enrich';
import { buildCsv, buildJsonBackup, exportFileName } from '@/lib/io/exporters';
import { pickImportFile, saveExport } from '@/lib/io/files';
import { ImportError, ParsedImport, parseImportFile } from '@/lib/io/importers';
import { needsReview } from '@/lib/review';
import { ImportSummary, useShelf } from '@/store/shelf';
import { space, type, useTheme } from '@/theme';

export default function ImportExportScreen() {
  const p = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedImport | null>(null);
  const [result, setResult] = useState<ImportSummary | null>(null);
  const enrichment = useEnrichment();
  const itemCount = useShelf((s) => Object.keys(s.items).length);
  const reviewCount = useShelf((s) => Object.values(s.items).filter(needsReview).length);

  const choose = async () => {
    setError(null);
    setResult(null);
    setPreview(null);
    try {
      setBusy(true);
      const file = await pickImportFile();
      if (file) setPreview(parseImportFile(file.name, file.bytes));
    } catch (e) {
      setError(e instanceof ImportError ? e.message : t('io.unreadable'));
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = () => {
    if (!preview) return;
    const summary = useShelf.getState().importItems(preview.items, preview.collections);
    setResult(summary);
    track('import_completed', { source: preview.source, count: summary.added });
    setPreview(null);
    void runEnrichment(); // covers & title variants for the new items, in the background
  };

  const doExport = async (kind: 'json' | 'csv') => {
    setError(null);
    try {
      const state = useShelf.getState();
      if (kind === 'json') await saveExport(exportFileName('json'), buildJsonBackup(state), 'application/json');
      else await saveExport(exportFileName('csv'), buildCsv(Object.values(state.items)), 'text/csv');
      track('export_completed', { source: kind });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('io.exportFailed'));
    }
  };

  const count = (s: string) => preview?.items.filter((i) => i.status === s).length ?? 0;

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(12), gap: space(3) }}>
      <Text style={{ ...type.overline, color: p.textMuted }}>{t('io.import')}</Text>
      <Muted>{t('io.importHelp')}</Muted>
      <Muted style={{ fontSize: 13 }}>{t('io.importSources')}</Muted>
      <Button label={t('io.chooseFile')} icon="document-outline" onPress={choose} loading={busy} />

      {preview ? (
        <Card style={{ gap: space(2) }}>
          <Text style={{ ...type.heading, color: p.text }}>{t(`source.${preview.source}` as 'source.moly')}</Text>
          <Muted>
            {t('io.found', { total: preview.items.length, queue: count('queue'), progress: count('in_progress'), done: count('completed'), dropped: count('dropped') })}
          </Muted>
          {preview.sample?.length ? (
            <View style={{ gap: 2 }}>
              {preview.sample.map((x) => (
                <Text key={x} numberOfLines={1} style={{ ...type.caption, color: p.textMuted }}>
                  • {x}
                </Text>
              ))}
            </View>
          ) : null}
          {preview.files ? <Text style={{ ...type.caption, color: p.textFaint }}>{t('io.readFiles', { files: preview.files })}</Text> : null}
          {preview.columns ? <Text style={{ ...type.caption, color: p.textFaint }}>{t('io.columnsUsed', { columns: preview.columns })}</Text> : null}
          {preview.warnings.map((w) => (
            <Text key={w} style={{ ...type.caption, color: p.warning }}>
              {w}
            </Text>
          ))}
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <Button label={t('io.import')} small onPress={confirmImport} />
            <Button label={t('common.cancel')} small variant="secondary" onPress={() => setPreview(null)} />
          </View>
        </Card>
      ) : null}

      {result ? <Text style={{ ...type.label, color: p.success }}>✓ {t('io.result', { ...result })}</Text> : null}
      {!enrichment.running && reviewCount ? <Button label={t('review.count', { count: reviewCount })} icon="alert-circle-outline" variant="secondary" small onPress={() => router.push('/review')} /> : null}
      {enrichment.running ? <Muted style={{ fontSize: 13 }}>{t('io.enriching', { done: enrichment.done, total: enrichment.total })}</Muted> : null}

      <Text style={{ ...type.overline, color: p.textMuted, marginTop: space(6) }}>{t('io.export')}</Text>
      <Muted>{t('io.exportHelp', { count: itemCount })}</Muted>
      <View style={{ flexDirection: 'row', gap: space(2), flexWrap: 'wrap' }}>
        <Button label={t('io.exportJson')} variant="secondary" icon="code-download-outline" onPress={() => void doExport('json')} />
        <Button label={t('io.exportCsv')} variant="secondary" icon="grid-outline" onPress={() => void doExport('csv')} />
      </View>

      {error ? <Text style={{ ...type.label, color: p.danger }}>{error}</Text> : null}
    </ScrollView>
  );
}
