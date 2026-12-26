import type { Statement } from './types'

export const insert = (table: string, row: Record<string, unknown>): Statement =>
  ({ statement: `INSERT INTO ${table}(${Object.keys(row)}) VALUES(${Object.keys(row).map(() => '?')})`, values: Object.values(row) })

