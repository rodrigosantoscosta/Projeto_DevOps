import { mapColumns, parseDecimal } from './column-mapper';

describe('parseDecimal', () => {
  it.each([
    ['10,50', 10.5],
    ['1.234,56', 1234.56],
    ['R$ 4,99', 4.99],
    ['1.234', 1234],
    ['12.5', 12.5],
    ['0', 0],
  ])('converte %s em %s', (raw, expected) => {
    expect(parseDecimal(raw)).toBe(expected);
  });

  it('retorna null para celulas sem numero', () => {
    expect(parseDecimal('Cafe Torrado')).toBeNull();
  });
});

describe('mapColumns', () => {
  it('mapeia referencia, descricao, unidade, quantidade e preco', () => {
    const result = mapColumns(['REF123', 'Cafe Torrado 500g', 'UN', '2', '10,50']);

    expect(result).toEqual({
      reference: 'REF123',
      description: 'Cafe Torrado 500g',
      unit: 'UN',
      quantity: 2,
      price: 10.5,
      notes: [],
    });
  });

  it('usa a ultima celula numerica com duas casas como preco', () => {
    const result = mapColumns(['ACUCAR', 'KG', '5', '4,25']);

    expect(result.quantity).toBe(5);
    expect(result.price).toBe(4.25);
  });

  it('sinaliza preco ausente em linhas de cabecalho', () => {
    const result = mapColumns(['Referencia', 'Descricao', 'Un', 'Qtd', 'Preco']);

    expect(result.price).toBeNull();
    expect(result.notes).toContain('Preco nao identificado.');
  });

  it('reconhece unidade embutida na descricao', () => {
    const result = mapColumns(['Arroz 5kg', '25,90']);

    expect(result.unit).toBe('KG');
    expect(result.price).toBe(25.9);
  });

  it('mapeia linha no formato Fornecedor_1 com referencia numerica e duas colunas de preco', () => {
    const result = mapColumns(['1076', 'ACUCAR DE COCO', 'KG', '32', '32']);

    expect(result.reference).toBe('1076');
    expect(result.description).toBe('ACUCAR DE COCO');
    expect(result.unit).toBe('KG');
    expect(result.price).toBe(32);
    expect(result.quantity).toBeNull();
    expect(result.notes).toContain(
      'Multiplas colunas numericas detectadas; confirme preco e quantidade.',
    );
  });

  it('mapeia linha no formato Fornecedor_2 sem referencia nem unidade', () => {
    const result = mapColumns(['ACUCAR DE COCO', '32', '32']);

    expect(result.reference).toBeNull();
    expect(result.description).toBe('ACUCAR DE COCO');
    expect(result.price).toBe(32);
    expect(result.quantity).toBeNull();
    expect(result.notes).toContain('Referencia nao identificada.');
    expect(result.notes).toContain('Unidade nao identificada.');
  });

  it('trata EAN-13 na primeira coluna como referencia sem overflow de preco', () => {
    const result = mapColumns(['7891234567890', 'Cafe 500g', 'UN', '12,50']);

    expect(result.reference).toBe('7891234567890');
    expect(result.description).toBe('Cafe 500g');
    expect(result.price).toBe(12.5);
    expect(result.quantity).toBeNull();
  });

  it('rejeita preco negativo na extracao', () => {
    const result = mapColumns(['REF1', 'Produto Teste', 'UN', '-10,50']);

    expect(result.price).toBeNull();
    expect(result.notes).toContain('Preco nao identificado.');
  });
});
