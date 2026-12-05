// Cálculos de combustível (puros, testados em tests/combustivel.test.ts)
const r2 = (n: number) => Math.round(n * 100) / 100;

export const VEICULOS_MODELO = [
  { name: "Moto", kmPerLiter: 35 },
  { name: "Carro popular", kmPerLiter: 12 },
  { name: "Utilitário / Saveiro / Strada", kmPerLiter: 9 },
] as const;

/** Custo de um deslocamento: km da ida, ida e volta, número de viagens. */
export function custoViagem(o: { km: number; idaVolta: boolean; viagens: number; kmPorLitro: number; precoLitro: number }) {
  const kmTotal = Math.max(0, o.km) * (o.idaVolta ? 2 : 1) * Math.max(1, Math.round(o.viagens || 1));
  const litros = o.kmPorLitro > 0 ? kmTotal / o.kmPorLitro : 0;
  return { kmTotal: r2(kmTotal), litros: r2(litros), custo: r2(litros * Math.max(0, o.precoLitro)) };
}

/** Consumo real (km/l) pelo método tanque cheio: km rodados entre dois abastecimentos completos ÷ litros do segundo.
 *  Abastecimentos parciais entre eles somam os litros. Precisa de hodômetro. */
export function consumoReal(abast: { odometer: number | null; liters: number; full: boolean; date: Date }[]): { kmPorLitro: number; km: number; litros: number } | null {
  const lista = abast.filter((a) => a.odometer != null).sort((a, b) => a.odometer! - b.odometer! || a.date.getTime() - b.date.getTime());
  let km = 0, litros = 0, inicio: number | null = null, acum = 0;
  for (const a of lista) {
    if (inicio == null) { if (a.full) inicio = a.odometer!; continue; }
    acum += a.liters;
    if (a.full) { const d = a.odometer! - inicio; if (d > 0 && acum > 0) { km += d; litros += acum; } inicio = a.odometer!; acum = 0; }
  }
  return litros > 0 ? { kmPorLitro: r2(km / litros), km, litros: r2(litros) } : null;
}

/** Litros a partir do valor pago e do preço do litro (quando a pessoa só sabe quanto pagou). */
export const litrosPorValor = (total: number, preco: number) => (preco > 0 ? r2(total / preco) : 0);
