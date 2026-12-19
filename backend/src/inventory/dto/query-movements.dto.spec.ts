import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { QueryMovementsDto } from './query-movements.dto';

describe('QueryMovementsDto kind filter', () => {
  const errorsFor = (kind: string) =>
    validateSync(plainToInstance(QueryMovementsDto, { kind }));

  it.each([
    'production_consume',
    'production_output',
    'purchase',
    'field_service',
  ])('accepts %s', (kind) => {
    expect(errorsFor(kind)).toHaveLength(0);
  });

  it('rejects an unknown kind', () => {
    expect(errorsFor('teleport')).toHaveLength(1);
  });
});
