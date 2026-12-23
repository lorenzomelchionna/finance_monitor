import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { View } from 'react-native';

import { messageOf } from '@/api/client';
import { useImport, type ImportResult } from '@/api/hooks';
import { haptic } from '@/lib/haptics';
import { useSheet } from './sheet';
import { T } from './text';
import { Button, Notice } from './ui';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function outcome({ imported, duplicates, created_instruments: created }: ImportResult): string {
  if (imported + duplicates === 0) {
    return "Nel file non ci sono acquisti o vendite riconosciuti. Controlla il periodo dell'export.";
  }
  const done =
    imported === 0
      ? 'Nessuna operazione nuova: erano già tutte presenti.'
      : `${imported === 1 ? 'Importata 1 operazione' : `Importate ${imported} operazioni`}${
          duplicates > 0 ? `, ${duplicates} erano già presenti` : ''
        }.`;
  return created.length > 0
    ? `${done} Strumenti nuovi: ${created.join(', ')}. Imposta il ticker in Altro, Strumenti, per avere i prezzi automatici.`
    : done;
}

function ImportBody() {
  const upload = useImport();

  async function choose() {
    const picked = await DocumentPicker.getDocumentAsync({ type: XLSX, copyToCacheDirectory: true });
    if (picked.canceled) return;
    upload.mutate(new File(picked.assets[0].uri), {
      onSuccess: () => haptic('confirm'),
      onError: () => haptic('reject'),
    });
  }

  return (
    <View style={{ gap: 16 }}>
      <T color="muted">
        Scegli l&apos;export «Movimenti Dossier Titoli» di Fineco, in formato .xlsx. Puoi ricaricare lo stesso periodo: le
        operazioni già presenti vengono saltate.
      </T>
      {upload.isError && <Notice tone="error">{`Import non riuscito: ${messageOf(upload.error)}`}</Notice>}
      {upload.data && (
        <Notice tone={upload.data.imported + upload.data.duplicates === 0 ? 'warn' : 'ok'}>{outcome(upload.data)}</Notice>
      )}
      <Button
        primary
        icon="upload_file"
        label={upload.isPending ? 'Importo i movimenti…' : 'Scegli il file'}
        disabled={upload.isPending}
        onPress={() => void choose()}
      />
    </View>
  );
}

export function useOpenImport() {
  const sheet = useSheet();
  return () => sheet.open('Importa movimenti', <ImportBody />);
}
