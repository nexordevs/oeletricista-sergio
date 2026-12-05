"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { assertFeature } from "@/lib/access";
import { parseForm, zText, zMoney, zOpt, type ActionState } from "@/lib/form";
import { custoViagem, consumoReal, litrosPorValor } from "@/lib/combustivel";
import { categoriaCombustivel } from "@/lib/combustivel-server";

const zNum = (msg: string) => zMoney.refine((n) => n > 0, msg);
const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida");
const dia = (d: string) => new Date(d + "T12:00:00-03:00");
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const refresh = () => { for (const p of ["/painel/combustivel", "/painel/financeiro", "/painel/gastos", "/painel"]) revalidatePath(p); };
async function ctx() { const user = await requireUser(); await assertFeature(user, "finance"); return user; }

export async function saveVehicle(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await ctx();
  const p = parseForm(z.object({ id: z.string().optional(), name: zText(2, 60, "Dê um nome ao veículo"), kmPerLiter: zNum("Informe quantos km ele faz por litro"), fuelPrice: zNum("Informe o preço do litro") }), fd);
  if (!p.ok) return p.error;
  const { id, ...d } = p.data;
  if (d.kmPerLiter > 80) return { error: "Confira os campos.", fields: { kmPerLiter: "Valor muito alto para km por litro" } };
  if (id) await prisma.vehicle.updateMany({ where: { id, userId: user.id }, data: d });
  else await prisma.vehicle.create({ data: { ...d, userId: user.id } });
  refresh();
  return { ok: true, message: "Veículo salvo." };
}

export async function deleteVehicle(fd: FormData) {
  const user = await ctx();
  // os abastecimentos somem junto (cascade); as despesas no financeiro continuam
  await prisma.vehicle.deleteMany({ where: { id: String(fd.get("id")), userId: user.id } });
  refresh();
}

/** Lança o custo de um deslocamento como despesa (categoria combustível), opcionalmente ligado a um orçamento. */
export async function addTrip(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await ctx();
  const p = parseForm(z.object({ km: zNum("Informe a distância em km"), kmPerLiter: zNum("Informe o consumo (km/l)"), fuelPrice: zNum("Informe o preço do litro"),
    viagens: z.string().optional(), idaVolta: z.string().optional(), quoteId: z.string().optional(), date: zDate, note: zOpt(80) }), fd);
  if (!p.ok) return p.error;
  const d = p.data;
  const r = custoViagem({ km: d.km, idaVolta: d.idaVolta === "on", viagens: Number(d.viagens) || 1, kmPorLitro: d.kmPerLiter, precoLitro: d.fuelPrice });
  if (r.custo <= 0) return { error: "O custo ficou zerado. Confira os campos." };
  let quote: { id: string; number: number; clientName: string } | null = null;
  if (d.quoteId) quote = await prisma.quote.findFirst({ where: { id: d.quoteId, userId: user.id }, select: { id: true, number: true, clientName: true } });
  const desc = `Combustível · ${String(r.kmTotal).replace(".", ",")} km${quote ? ` · #${String(quote.number).padStart(3, "0")} ${quote.clientName}` : ""}${d.note ? ` · ${d.note}` : ""}`.slice(0, 150);
  await prisma.financeEntry.create({ data: { userId: user.id, type: "EXPENSE", description: desc, amount: r.custo, date: dia(d.date), quoteId: quote?.id ?? null, autoKind: "combustivel", categoryId: await categoriaCombustivel(user.id) } });
  refresh();
  return { ok: true, message: `Despesa de ${brl(r.custo)} lançada no financeiro.` };
}

/** Abastecimento: vira despesa e atualiza o preço do litro do veículo. */
export async function addRefuel(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await ctx();
  const p = parseForm(z.object({ vehicleId: z.string().min(1, "Escolha o veículo"), date: zDate, total: zNum("Informe quanto você pagou"),
    liters: z.string().optional(), price: z.string().optional(), odometer: z.string().optional(), full: z.string().optional() }), fd);
  if (!p.ok) return p.error;
  const d = p.data;
  const v = await prisma.vehicle.findFirst({ where: { id: d.vehicleId, userId: user.id } });
  if (!v) return { error: "Veículo não encontrado.", fields: { vehicleId: "Escolha o veículo" } };
  const num = (s?: string) => Number(String(s ?? "").replace(/\./g, "").replace(",", ".")) || 0;
  const liters = num(d.liters) || litrosPorValor(d.total, num(d.price) || Number(v.fuelPrice));
  if (liters <= 0) return { error: "Confira os campos.", fields: { liters: "Informe os litros ou o preço do litro" } };
  const odo = d.odometer ? Math.round(num(d.odometer)) : null;
  const cat = await categoriaCombustivel(user.id);
  await prisma.$transaction(async (tx) => {
    const e = await tx.financeEntry.create({ data: { userId: user.id, type: "EXPENSE", description: `Abastecimento · ${v.name} · ${String(liters).replace(".", ",")} L`, amount: d.total, date: dia(d.date), auto: true, autoKind: "abastecimento", categoryId: cat } });
    await tx.refuel.create({ data: { userId: user.id, vehicleId: v.id, date: dia(d.date), liters, total: d.total, odometer: odo && odo > 0 ? odo : null, full: d.full === "on", entryId: e.id } });
    await tx.vehicle.update({ where: { id: v.id }, data: { fuelPrice: Math.round((d.total / liters) * 1000) / 1000 } });
  });
  refresh();
  return { ok: true, message: "Abastecimento registrado e lançado como despesa." };
}

export async function deleteRefuel(fd: FormData) {
  const user = await ctx();
  const r = await prisma.refuel.findFirst({ where: { id: String(fd.get("id")), userId: user.id } });
  if (!r) return;
  await prisma.$transaction([prisma.refuel.delete({ where: { id: r.id } }), ...(r.entryId ? [prisma.financeEntry.deleteMany({ where: { id: r.entryId, userId: user.id } })] : [])]);
  refresh();
}

/** Troca o km/l do veículo pelo consumo real medido nos abastecimentos. */
export async function applyRealConsumption(fd: FormData) {
  const user = await ctx();
  const v = await prisma.vehicle.findFirst({ where: { id: String(fd.get("id")), userId: user.id }, include: { refuels: true } });
  if (!v) return;
  const c = consumoReal(v.refuels.map((r) => ({ odometer: r.odometer, liters: Number(r.liters), full: r.full, date: r.date })));
  if (c) await prisma.vehicle.update({ where: { id: v.id }, data: { kmPerLiter: c.kmPorLitro } });
  refresh();
}
