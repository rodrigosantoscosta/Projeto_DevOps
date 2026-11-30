export interface MappedColumns {
  reference: string | null;
  description: string | null;
  unit: string | null;
  quantity: number | null;
  price: number | null;
  notes: string[];
}

const MAX_PRICE = 9999999999.99;
const MAX_QUANTITY = 999999999.999;

const UNIT_PATTERN = /^(UN|UND|UNID|UNIDADE|KG|G|MG|L|LT|ML|CX|PC|PCT|FD|DZ|M|M2|M3)$/i;
const UNIT_INLINE = /(?:^|[^A-Za-z])(UN|UND|UNID|KG|G|MG|LT?|ML|CX|PC|PCT|FD|DZ)\b/i;
const NUMERIC_CELL =
  /^\s*(?:R\$\s*)?-?\d[\d.,]*\s*(?:UN|UND|KG|G|MG|LT?|ML|CX|PC|PCT|FD|DZ)?\s*$/i;
const DECIMAL_CENTS_OR_CURRENCY = /(?:[,.]\d{2}$|R\$)/i;

export function parseDecimal(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) {
    return null;
  }

  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  } else if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length > 2 || (parts[1].length === 3 && parts[0].length <= 3)) {
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function mapColumns(columns: string[]): MappedColumns {
  const cells = columns.map((cell) => cell.trim());
  const notes: string[] = [];

  const firstTextIndex = cells.findIndex(
    (cell) => /[A-Za-z]/.test(cell) && !UNIT_PATTERN.test(cell) && !NUMERIC_CELL.test(cell),
  );

  let referenceIndex = cells.findIndex(
    (cell) =>
      /^[A-Za-z0-9][A-Za-z0-9./-]{1,19}$/.test(cell) && /\d/.test(cell) && !NUMERIC_CELL.test(cell),
  );

  if (referenceIndex === -1 && firstTextIndex > 0 && /^\d{2,14}$/.test(cells[0])) {
    referenceIndex = 0;
  }

  const reference = referenceIndex >= 0 ? cells[referenceIndex] : null;

  const numericCells = cells
    .map((cell, index) => ({
      index,
      value: index !== referenceIndex && NUMERIC_CELL.test(cell) ? parseDecimal(cell) : null,
    }))
    .filter(
      (entry): entry is { index: number; value: number } =>
        entry.value !== null && entry.value >= 0 && entry.value <= MAX_PRICE,
    );

  const priceCandidate =
    [...numericCells].reverse().find((entry) => /[,.]\d{2}$/.test(cells[entry.index])) ??
    numericCells[numericCells.length - 1];
  const price = priceCandidate ? priceCandidate.value : null;
  const priceIndex = priceCandidate ? priceCandidate.index : -1;

  const hasExplicitDecimalPrice =
    priceCandidate !== undefined && DECIMAL_CENTS_OR_CURRENCY.test(cells[priceCandidate.index]);

  const otherNumerics = numericCells.filter((entry) => entry.index !== priceIndex);
  const quantityCandidate = hasExplicitDecimalPrice
    ? otherNumerics
        .filter(
          (entry) =>
            !DECIMAL_CENTS_OR_CURRENCY.test(cells[entry.index]) && entry.value <= MAX_QUANTITY,
        )
        .pop()
    : undefined;

  const quantity = quantityCandidate ? quantityCandidate.value : null;
  const quantityIndex = quantityCandidate ? quantityCandidate.index : -1;

  if (
    !hasExplicitDecimalPrice &&
    otherNumerics.some((entry) => !DECIMAL_CENTS_OR_CURRENCY.test(cells[entry.index]))
  ) {
    notes.push('Multiplas colunas numericas detectadas; confirme preco e quantidade.');
  }

  const unitCell = cells.find((cell) => UNIT_PATTERN.test(cell));
  const inlineUnit = cells.join(' ').match(UNIT_INLINE);
  const unit = (unitCell ?? inlineUnit?.[1] ?? null)?.toUpperCase() ?? null;

  const descriptionCandidates = cells.filter(
    (cell, index) =>
      index !== referenceIndex &&
      index !== priceIndex &&
      index !== quantityIndex &&
      cell !== unit &&
      /[A-Za-z]/.test(cell) &&
      !NUMERIC_CELL.test(cell),
  );
  const description =
    descriptionCandidates.sort((left, right) => right.length - left.length)[0] ?? null;

  if (price === null) {
    notes.push('Preco nao identificado.');
  }
  if (reference === null) {
    notes.push('Referencia nao identificada.');
  }
  if (unit === null) {
    notes.push('Unidade nao identificada.');
  }

  return { reference, description, unit, quantity, price, notes };
}
