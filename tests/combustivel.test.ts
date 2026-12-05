import { test } from "node:test";
import assert from "node:assert/strict";
import { custoViagem, consumoReal, litrosPorValor } from "../src/lib/combustivel";

test("custo da viagem: ida e volta, várias viagens", () => {
  // 12 km de ida, ida e volta, moto 35 km/l, gasolina R$ 6,29
  const r = custoViagem({ km: 12, idaVolta: true, viagens: 1, kmPorLitro: 35, precoLitro: 6.29 });
  assert.equal(r.kmTotal, 24); assert.equal(r.litros, 0.69); assert.equal(r.custo, 4.31);
  const carro = custoViagem({ km: 20, idaVolta: true, viagens: 3, kmPorLitro: 10, precoLitro: 6 });
  assert.equal(carro.kmTotal, 120); assert.equal(carro.litros, 12); assert.equal(carro.custo, 72);
  assert.equal(custoViagem({ km: 10, idaVolta: false, viagens: 1, kmPorLitro: 0, precoLitro: 6 }).custo, 0);
});

test("consumo real pelo método do tanque cheio", () => {
  const d = (n: number) => new Date(2026, 11, n);
  const r = consumoReal([
    { odometer: 10000, liters: 10, full: true, date: d(1) },
    { odometer: 10150, liters: 2, full: false, date: d(5) }, // parcial: soma no próximo
    { odometer: 10350, liters: 8, full: true, date: d(9) },
    { odometer: null, liters: 5, full: true, date: d(10) }, // sem hodômetro: ignora
  ])!;
  assert.equal(r.km, 350); assert.equal(r.litros, 10); assert.equal(r.kmPorLitro, 35);
  assert.equal(consumoReal([{ odometer: 1, liters: 5, full: true, date: d(1) }]), null, "precisa de dois tanques cheios");
  assert.equal(litrosPorValor(50, 6.25), 8);
});
