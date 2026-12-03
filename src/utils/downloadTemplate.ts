import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { CSV_TEMPLATES } from '@/services/bulk-import/csvValidator';
import type { ImportKind } from '@/services/bulk-import/csvValidator';

export type TemplateDownloadResult = 'android' | 'ios' | 'web' | 'cancelled';

function isPickerCancelled(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.toLocaleLowerCase().includes('cancelled by the user')
  );
}

export async function downloadCsvTemplate(
  kind: ImportKind,
): Promise<TemplateDownloadResult> {
  const template = CSV_TEMPLATES[kind];
  const content = `\uFEFF${template.headers.join(',')}\r\n`;

  if (Platform.OS === 'android') {
    let directory: Directory;
    try {
      directory = await Directory.pickDirectoryAsync();
    } catch (error) {
      if (isPickerCancelled(error)) return 'cancelled';
      throw error;
    }

    const existingFile = directory
      .list()
      .find(
        (item): item is File =>
          item instanceof File && item.name === template.filename,
      );
    const file =
      existingFile ?? directory.createFile(template.filename, 'text/csv');
    file.write(content);
    return 'android';
  }

  if (Platform.OS === 'ios') {
    const file = new File(Paths.document, template.filename);
    file.create({ overwrite: true });
    file.write(content);
    return 'ios';
  }

  if (Platform.OS === 'web') {
    const objectUrl = URL.createObjectURL(
      new Blob([content], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = template.filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    return 'web';
  }

  throw new Error('Unduhan template tidak didukung pada platform ini.');
}