import { useLocale } from "@/lib/locale";
import { PieChart, Pie, Tooltip, ResponsiveContainer } from "recharts";
import type { Campaign } from "@/lib/data";
import { money, sum, cents } from "@/lib/data";
import { Empty } from "./ui";
const palette = [
  "#09584f",
  "#f77543",
  "#8b80c6",
  "#6cbf9e",
  "#e6b34d",
  "#497eb1",
];
export default function Chart({
  campaigns,
  cpm,
}: {
  campaigns: Campaign[];
  cpm: string | null;
}) {
  const { t } = useLocale();
  const spent = campaigns.filter((c) => cents(c.spent_amount!) > 0n);
  const total = sum(spent.map((c) => c.spent_amount!));
  const rows = spent.map((c, i) => ({
    name: c.title,
    value: Number(c.spent_amount),
    fill: palette[i % palette.length],
  }));
  return (
    <section className="panel chart">
      <h2>{t("Spend by campaign")}</h2>
      {spent.length ? (
        <>
          <div className="spend-ring">
            <ResponsiveContainer width="100%" height={206}>
              <PieChart>
                <Pie
                  data={rows}
                  innerRadius={71}
                  outerRadius={94}
                  dataKey="value"
                  nameKey="name"
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                />
                <Tooltip
                  formatter={(value) => "$" + Number(value).toFixed(2)}
                />
              </PieChart>
            </ResponsiveContainer>
            <div>
              <small>{t("Total spend")}</small>
              <strong>{money(total)}</strong>
            </div>
          </div>
          <ul className="stack">
            {spent.map((c, i) => (
              <li className="row" key={c.id}>
                <i style={{ background: rows[i].fill }} />
                <span className="grow truncate">{c.title}</span>
                <b>{money(c.spent_amount!)}</b>
              </li>
            ))}
          </ul>
          <div className="spread cpm">
            <small>{t("Cost per 1,000 approved views")}</small>
            <strong>{cpm ? money(cpm) : "—"}</strong>
          </div>
        </>
      ) : (
        <Empty title={t("No spend yet")}>
          <p>{t("Approved videos will appear here.")}</p>
        </Empty>
      )}
    </section>
  );
}
