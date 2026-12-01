const LG_COLUMNS = [
  'lg:grid-cols-1',
  'lg:grid-cols-2',
  'lg:grid-cols-3',
  'lg:grid-cols-4',
  'lg:grid-cols-5',
]

// Up to 5 columns; fewer items share the full width, more wrap into new rows
export const lgColumns = (count: number) =>
  LG_COLUMNS[Math.min(Math.max(count, 1), LG_COLUMNS.length) - 1]
