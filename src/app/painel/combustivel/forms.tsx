"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useStickyAction, StickyForm } from "@/components/form-kit";
import { Submit, FormMessage, Field } from "@/components/ui";
import { custoViagem, litrosPorValor, VEICULOS_MODELO } from "@/lib/combustivel";
import { saveVehicle, addTrip, addRefuel } from "./actions";

type V = { id: string; name: string; kmPerLiter: number; fuelPrice: number };
const num = (s: string) => Number(String(s).replace(/\./g, "").replace(",", ".")) || 0;
const fmt = (n: number, d = 2) => n.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export function VehicleForm({ v, onDone }: { v?: V; onDone?: () => void }) {
  const [s, a, pending] = useStickyAction(saveVehicle);
  const ref = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(v?.name ?? ""); const [kml, setKml] = useState(v ? fmt(v.kmPerLiter, 1) : "");
  useEffect(() => { if (s?.ok) { if (!v) { ref.current?.reset(); setName(""); setKml(""); } onDone?.(); } }, [s]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = v?.id ?? "novo";
  return (
    <StickyForm ref={ref} pending={pending} onSubmit={a} className="space-y-3" noValidate>
      {v && <input type="hidden" name="id" value={v.id} />}
      <FormMessage state={s} />
      {!v && <div className="flex flex-wrap gap-2">{VEICULOS_MODELO.map((m) => <button key={m.name} type="button" className="rounded-full border border-line px-3 py-1.5 text-sm font-bold text-navy" onClick={() => { setName(m.name); setKml(String(m.kmPerLiter)); }}>{m.name} · {m.kmPerLiter} km/l</button>)}</div>}
      <Field label="Nome do veículo" name="name" id={`name-${k}`} state={s}><input id={`name-${k}`} name="name" value={name} onChange={(e) => setName(e.target.value)} className="input" placeholder="Ex.: Moto CG 160, Strada" /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Faz quantos km/l?" name="kmPerLiter" id={`kml-${k}`} state={s}><input id={`kml-${k}`} name="kmPerLiter" inputMode="decimal" value={kml} onChange={(e) => setKml(e.target.value)} className="input text-right" placeholder="35" /></Field>
        <Field label="Preço do litro (R$)" name="fuelPrice" id={`price-${k}`} state={s}><input id={`price-${k}`} name="fuelPrice" inputMode="decimal" defaultValue={v ? fmt(v.fuelPrice, 2) : ""} className="input text-right" placeholder="6,29" /></Field>
      </div>
      <Submit className="btn-navy w-full">{v ? "Salvar veículo" : "Adicionar veículo"}</Submit>
    </StickyForm>
  );
}

export function TripCalc({ vehicles, quotes, today }: { vehicles: V[]; quotes: { id: string; label: string }[]; today: string }) {
  const router = useRouter();
  const [s, a, pending] = useStickyAction(addTrip);
  const [vid, setVid] = useState(vehicles[0]?.id ?? "");
  const v = vehicles.find((x) => x.id === vid);
  const [kml, setKml] = useState(v ? fmt(v.kmPerLiter, 1) : ""); const [price, setPrice] = useState(v ? fmt(v.fuelPrice) : "");
  const [km, setKm] = useState(""); const [idaVolta, setIdaVolta] = useState(true); const [viagens, setViagens] = useState("1");
  useEffect(() => { if (v) { setKml(fmt(v.kmPerLiter, 1)); setPrice(fmt(v.fuelPrice)); } }, [vid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (s?.ok) setKm(""); }, [s]);
  const r = useMemo(() => custoViagem({ km: num(km), idaVolta, viagens: num(viagens) || 1, kmPorLitro: num(kml), precoLitro: num(price) }), [km, idaVolta, viagens, kml, price]);
  const cobrar = () => { try { sessionStorage.setItem("calc-deslocamento", fmt(r.custo)); } catch { /* sem storage */ } router.push("/painel/orcamentos/novo?de=deslocamento"); };
  return (
    <StickyForm pending={pending} onSubmit={a} className="space-y-3" noValidate>
      <FormMessage state={s} />
      {vehicles.length > 0 && (
        <Field label="Veículo" name="vehicleId" id="t-vehicleId" state={s}><select id="t-vehicleId" className="input" value={vid} onChange={(e) => setVid(e.target.value)}>{vehicles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Distância da ida (km)" name="km" state={s}><input id="km" name="km" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} className="input text-right text-lg font-bold" placeholder="12" /></Field>
        <Field label="Nº de viagens" name="viagens" state={s}><input id="viagens" name="viagens" inputMode="numeric" value={viagens} onChange={(e) => setViagens(e.target.value)} className="input text-right" /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm font-bold text-navy"><input type="checkbox" name="idaVolta" checked={idaVolta} onChange={(e) => setIdaVolta(e.target.checked)} className="h-4 w-4 accent-navy" /> Ida e volta</label>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Consumo (km/l)" name="kmPerLiter" state={s}><input id="kmPerLiter" name="kmPerLiter" inputMode="decimal" value={kml} onChange={(e) => setKml(e.target.value)} className="input text-right" /></Field>
        <Field label="Preço do litro (R$)" name="fuelPrice" state={s}><input id="fuelPrice" name="fuelPrice" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="input text-right" /></Field>
      </div>
      <div className="rounded-2xl bg-navy p-4 text-white" aria-live="polite">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div><p className="text-[11px] font-bold uppercase text-navy-soft">Rodando</p><p className="text-lg font-bold">{fmt(r.kmTotal, 1)} km</p></div>
          <div><p className="text-[11px] font-bold uppercase text-navy-soft">Gasta</p><p className="text-lg font-bold">{fmt(r.litros)} L</p></div>
          <div><p className="text-[11px] font-bold uppercase text-navy-soft">Custo</p><p className="text-2xl font-bold text-brand" data-custo>{brl(r.custo)}</p></div>
        </div>
      </div>
      {quotes.length > 0 && (
        <Field label="Ligar a um orçamento (opcional)" name="quoteId" state={s}><select id="quoteId" name="quoteId" className="input" defaultValue=""><option value="">—</option>{quotes.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}</select></Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Data" name="date" state={s}><input id="date" name="date" type="date" defaultValue={today} className="input" /></Field>
        <Field label="Observação" name="note" state={s}><input id="note" name="note" className="input" placeholder="Ex.: buscar material" /></Field>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <Submit className="btn-primary w-full" pending="Lançando...">Lançar como despesa</Submit>
        <button type="button" onClick={cobrar} disabled={r.custo <= 0} className="btn-outline w-full disabled:opacity-50">Cobrar no orçamento</button>
      </div>
      <p className="text-xs text-muted">“Cobrar no orçamento” abre um orçamento novo com esse valor em <b>Deslocamento</b> (dá para ajustar antes de enviar).</p>
    </StickyForm>
  );
}

export function RefuelForm({ vehicles, today }: { vehicles: V[]; today: string }) {
  const [s, a, pending] = useStickyAction(addRefuel);
  const ref = useRef<HTMLFormElement>(null);
  const [vid, setVid] = useState(vehicles[0]?.id ?? "");
  const [total, setTotal] = useState(""); const [liters, setLiters] = useState(""); const [price, setPrice] = useState("");
  useEffect(() => { if (s?.ok) { ref.current?.reset(); setTotal(""); setLiters(""); setPrice(""); } }, [s]);
  const v = vehicles.find((x) => x.id === vid);
  const est = !num(liters) && num(total) > 0 ? litrosPorValor(num(total), num(price) || v?.fuelPrice || 0) : 0;
  return (
    <StickyForm ref={ref} pending={pending} onSubmit={a} className="space-y-3" noValidate>
      <FormMessage state={s} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Veículo" name="vehicleId" id="r-vehicleId" state={s}><select id="r-vehicleId" name="vehicleId" className="input" value={vid} onChange={(e) => setVid(e.target.value)}>{vehicles.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Data" name="date" id="r-date" state={s}><input id="r-date" name="date" type="date" defaultValue={today} className="input" /></Field>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Pagou (R$)" name="total" id="r-total" state={s}><input id="r-total" name="total" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} className="input text-right font-bold" placeholder="50,00" /></Field>
        <Field label="Litros" name="liters" id="r-liters" state={s}><input id="r-liters" name="liters" inputMode="decimal" value={liters} onChange={(e) => setLiters(e.target.value)} className="input text-right" placeholder={est ? fmt(est) : "8,00"} /></Field>
        <Field label="R$/litro" name="price" id="r-price" state={s}><input id="r-price" name="price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className="input text-right" placeholder={v ? fmt(v.fuelPrice) : "6,29"} /></Field>
      </div>
      <div className="grid grid-cols-2 items-end gap-2">
        <Field label="Hodômetro (km)" name="odometer" id="r-odometer" state={s} hint="Para medir o consumo real"><input id="r-odometer" name="odometer" inputMode="numeric" className="input text-right" placeholder="opcional" /></Field>
        <label className="flex items-center gap-2 pb-3 text-sm font-bold text-navy"><input type="checkbox" name="full" defaultChecked className="h-4 w-4 accent-navy" /> Encheu o tanque</label>
      </div>
      {est > 0 && <p className="text-xs text-muted">Sem os litros, calculo pelo preço: ≈ <b>{fmt(est)} L</b>.</p>}
      <Submit className="btn-navy w-full">Registrar abastecimento</Submit>
    </StickyForm>
  );
}
