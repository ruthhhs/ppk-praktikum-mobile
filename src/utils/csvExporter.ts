
/**
 * Mengubah data berbentuk array object menjadi teks CSV.
 */
export function ubahKeCSV(
  data: Record<string, unknown>[],
  kolom: { key: string; label: string }[],
): string {
  const escapeCSV = (value: unknown): string => {
    const text = value === null || value === undefined
      ? ""
      : String(value);

    return `"${text.replace(/"/g, '""')}"`;
  };

  const header = kolom
    .map((item) => escapeCSV(item.label))
    .join(",");

  const rows = data.map((item) =>
    kolom
      .map((column) => escapeCSV(item[column.key]))
      .join(","),
  );

  // BOM membantu Excel mengenali UTF-8.
  return "\uFEFF" + [header, ...rows].join("\r\n");
}
