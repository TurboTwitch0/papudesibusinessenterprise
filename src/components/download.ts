export function downloadCsv(name: string, data: string) {
  const url = URL.createObjectURL(new Blob([data], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.download = `OrbitTrucks-${name}.csv`;
  a.href = url;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
