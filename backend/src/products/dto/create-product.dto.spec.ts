import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateProductDto } from './create-product.dto';

function buildDto(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    code: 'P001',
    name: 'Cafe Torrado',
    category: 'Bebidas',
    unit: 'UN',
    purchasePrice: 10,
    salePrice: 15.5,
    currentStock: 10,
    minStock: 2,
    ...overrides,
  };
}

async function validatePayload(payload: Record<string, unknown>): Promise<string[]> {
  const dto = plainToInstance(CreateProductDto, payload);
  const errors = await validate(dto);
  return errors.map((error) => error.property);
}

describe('CreateProductDto', () => {
  it('aceita payload valido e aplica trim nos textos', async () => {
    const dto = plainToInstance(
      CreateProductDto,
      buildDto({ code: '  P001  ', name: '  Cafe Torrado  ' }),
    );

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.code).toBe('P001');
    expect(dto.name).toBe('Cafe Torrado');
  });

  it('rejeita campos obrigatorios ausentes', async () => {
    const errors = await validatePayload({ code: 'P001' });

    expect(errors).toEqual(
      expect.arrayContaining(['name', 'category', 'unit', 'purchasePrice', 'salePrice']),
    );
  });

  it('rejeita precos negativos e estoque fracionado', async () => {
    const errors = await validatePayload(
      buildDto({ purchasePrice: -1, salePrice: 10.999, currentStock: 1.5 }),
    );

    expect(errors).toEqual(expect.arrayContaining(['purchasePrice', 'salePrice', 'currentStock']));
  });

  it('rejeita valores acima do limite maximo permitido', async () => {
    const errors = await validatePayload(
      buildDto({
        purchasePrice: 10000000000,
        salePrice: 10000000000,
        currentStock: 2147483648,
      }),
    );

    expect(errors).toEqual(expect.arrayContaining(['purchasePrice', 'salePrice', 'currentStock']));
  });
});
