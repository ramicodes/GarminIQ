export function averageAvailable(values: readonly (number | null)[]): number | null {
  const available = values.filter((value): value is number => value !== null && Number.isFinite(value));
  return available.length
    ? available.reduce((total, value) => total + value, 0) / available.length
    : null;
}
