export const statuses = [
  ["ongoing", "Em publicação"],
  ["completed", "Concluído"],
  ["hiatus", "Em hiato"],
  ["cancelled", "Cancelado"],
] as const;

export function statusLabel(status: string) {
  return statuses.find(([value]) => value === status)?.[1] ?? status;
}
