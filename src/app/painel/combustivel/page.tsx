import Link from "next/link";
import { prisma } from "@/lib/db";
import { panelContext } from "@/lib/panel";
import { hasFeature } from "@/lib/access";
import { brl, fmtDate } from "@/lib/money";
import { Locked } from "@/components/panel/Locked";
import { ConfirmButton } from "@/components/ConfirmButton";
import { consumoReal } from "@/lib/combustivel";
import { VehicleForm, TripCalc, RefuelForm } from "./forms";
import { deleteVehicle, deleteRefuel, applyRealConsumption } from "./actions";

export const metadata = { title: "Combustível" };
const n1 = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export default async function Combustivel() {
  const { user, access } = await panelContext();
  if (!hasFeature(access, "finance")) return <Locked feature="O controle de combustível" />;
  const now = new Date(Date.now() - 3 * 3600e3), today = now.toISOString().slice(0, 10);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 3));
  const [vehicles, refuels, monthEntries, quotes] = await Promise.all([
    prisma.vehicle.findMany({ where: { userId: user.id }, orderBy: { createdAt: "asc" }, include: { refuels: { select: { odometer: true, liters: true, full: true, date: true } } } }),
    prisma.refuel.findMany({ where: { userId: user.id }, orderBy: [{ date: "desc" }, { createdAt: "desc" }], take: 12, include: { vehicle: { select: { name: true } } } }),
    prisma.financeEntry.findMany({ where: { userId: user.id, type: "EXPENSE", date: { gte: start }, autoKind: { in: ["combustivel", "abastecimento"] } }, orderBy: { date: "desc" }, include: { quote: { select: { number: true, clientName: true } } } }),
    prisma.quote.findMany({ where: { userId: user.id, status: { in: ["APPROVED", "SENT", "VIEWED"] } }, orderBy: { createdAt: "desc" }, take: 30, select: { id: true, number: true, clientName: true } }),
  ]);
  const vs = vehicles.map((v) => ({ id: v.id, name: v.name, kmPerLiter: Number(v.kmPerLiter), fuelPrice: Number(v.fuelPrice),
    real: consumoReal(v.refuels.map((r) => ({ odometer: r.odometer, liters: Number(r.liters), full: r.full, date: r.date }))) }));
  const gastoMes = monthEntries.reduce((a, e) => a + Number(e.amount), 0);
  const abastMes = monthEntries.filter((e) => e.autoKind === "abastecimento"), viagensMes = monthEntries.filter((e) => e.autoKind === "combustivel");
  const ligado = viagensMes.filter((e) => e.quote).reduce((a, e) => a + Number(e.amount), 0);
  const plain = vs.map((v) => ({ id: v.id, name: v.name, kmPerLiter: v.kmPerLiter, fuelPrice: v.fuelPrice }));
  const mes = start.toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card border-l-4 border-l-brand"><p className="text-xs font-bold uppercase text-muted">Combustível em {mes}</p><p className="text-xl font-bold text-red-700">{brl(gastoMes)}</p><Link href="/painel/gastos" className="text-xs font-bold text-navy underline">ver no controle de gastos</Link></div>
        <div className="card"><p className="text-xs font-bold uppercase text-muted">Abastecimentos</p><p className="text-xl font-bold text-navy">{abastMes.length}</p><p className="text-xs text-muted">{brl(abastMes.reduce((a, e) => a + Number(e.amount), 0))} no mês</p></div>
        <div className="card"><p className="text-xs font-bold uppercase text-muted">Deslocamentos lançados</p><p className="text-xl font-bold text-navy">{viagensMes.length}</p><p className="text-xs text-muted">{brl(ligado)} ligados a orçamentos</p></div>
        <div className="card"><p className="text-xs font-bold uppercase text-muted">Consumo real</p><p className="text-xl font-bold text-navy">{vs.find((v) => v.real) ? `${n1(vs.find((v) => v.real)!.real!.kmPorLitro)} km/l` : "—"}</p><p className="text-xs text-muted">{vs.find((v) => v.real)?.name ?? "registre 2 tanques cheios com o km"}</p></div>
      </div>

      {vs.length === 0 ? (
        <section className="card mx-auto max-w-lg space-y-3">
          <p className="text-lg font-bold text-navy">Cadastre seu veículo</p>
          <p className="text-sm text-muted">Com o consumo e o preço do litro, a calculadora mostra quanto custa cada deslocamento e lança como despesa no financeiro.</p>
          <VehicleForm />
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
          <div className="space-y-5">
            <section className="card space-y-3">
              <p className="text-lg font-bold text-navy">Quanto custa ir até o cliente?</p>
              <TripCalc vehicles={plain} today={today} quotes={quotes.map((q) => ({ id: q.id, label: `#${String(q.number).padStart(3, "0")} ${q.clientName}` }))} />
            </section>
            <section className="card p-0">
              <p className="px-5 pt-4 text-lg font-bold text-navy">Combustível lançado em {mes}</p>
              {monthEntries.length === 0 ? <p className="px-5 pb-5 pt-2 text-sm text-muted">Nada lançado ainda neste mês.</p> : (
                <ul className="mt-2 divide-y divide-line">{monthEntries.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                    <span><b className="block text-navy">{e.description}</b><span className="text-xs text-muted">{fmtDate(e.date)} · <span className="badge bg-light text-navy">{e.autoKind === "abastecimento" ? "abastecimento" : "deslocamento"}</span></span></span>
                    <b className="shrink-0 text-red-700">− {brl(e.amount)}</b>
                  </li>))}</ul>
              )}
              <p className="border-t border-line px-5 py-3 text-xs text-muted">Tudo aqui entra no <Link href="/painel/financeiro" className="font-bold underline">Financeiro</Link> e na categoria “Combustível / transporte” do controle de gastos. Para apagar, exclua no Financeiro.</p>
            </section>
          </div>

          <aside className="space-y-5">
            <section className="card space-y-3">
              <p className="text-lg font-bold text-navy">Abasteci</p>
              <RefuelForm vehicles={plain} today={today} />
              <p className="text-xs text-muted">Vira despesa sozinho e atualiza o preço do litro. Se você registra os abastecimentos, use a calculadora para <b>cobrar</b> o deslocamento ou ligar o custo a um orçamento. Lançar os dois como despesa conta o combustível duas vezes.</p>
            </section>
            {refuels.length > 0 && (
              <section className="card p-0">
                <p className="px-5 pt-4 font-bold text-navy">Últimos abastecimentos</p>
                <ul className="mt-2 divide-y divide-line text-sm">{refuels.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 px-5 py-2.5">
                    <span><b className="text-navy">{brl(r.total)}</b> · {n1(Number(r.liters))} L<span className="block text-xs text-muted">{fmtDate(r.date)} · {r.vehicle.name}{r.odometer ? ` · ${r.odometer.toLocaleString("pt-BR")} km` : ""}{r.full ? "" : " · parcial"}</span></span>
                    <form action={deleteRefuel}><input type="hidden" name="id" value={r.id} /><ConfirmButton message="Excluir este abastecimento? A despesa sai do financeiro também." className="text-xs font-bold text-muted hover:text-red-700">excluir</ConfirmButton></form>
                  </li>))}</ul>
              </section>
            )}
            <section className="card space-y-3">
              <p className="font-bold text-navy">Meus veículos</p>
              {vs.map((v) => (
                <details key={v.id} className="rounded-xl border border-line p-3">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2"><span><b className="text-navy">{v.name}</b><span className="block text-xs text-muted">{n1(v.kmPerLiter)} km/l · {brl(v.fuelPrice)}/L{v.real ? ` · real: ${n1(v.real.kmPorLitro)} km/l` : ""}</span></span><span className="text-xs font-bold text-navy underline">editar</span></summary>
                  <div className="mt-3 space-y-2">
                    {v.real && Math.abs(v.real.kmPorLitro - v.kmPerLiter) >= 0.5 && <form action={applyRealConsumption}><input type="hidden" name="id" value={v.id} /><button className="btn-outline btn-sm w-full">Usar o consumo real ({n1(v.real.kmPorLitro)} km/l)</button></form>}
                    <VehicleForm v={{ id: v.id, name: v.name, kmPerLiter: v.kmPerLiter, fuelPrice: v.fuelPrice }} />
                    <form action={deleteVehicle}><input type="hidden" name="id" value={v.id} /><ConfirmButton message="Excluir este veículo e os abastecimentos dele? As despesas continuam no financeiro." className="text-xs font-bold text-muted hover:text-red-700">excluir veículo</ConfirmButton></form>
                  </div>
                </details>
              ))}
              <details className="rounded-xl border border-dashed border-line p-3"><summary className="cursor-pointer list-none text-sm font-bold text-navy">+ Adicionar outro veículo</summary><div className="mt-3"><VehicleForm /></div></details>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
