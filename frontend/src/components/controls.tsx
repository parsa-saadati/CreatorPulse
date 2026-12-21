import { useState, type Ref } from "react";
import * as Select from "@radix-ui/react-select";
import * as Popover from "@radix-ui/react-popover";
import { DayPicker } from "react-day-picker";
import { DayPicker as PersianDayPicker } from "react-day-picker/persian";
import { CalendarDays, ChevronDown, Check, Clock3 } from "lucide-react";
import { useLocale } from "@/lib/locale";

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  ref?: Ref<HTMLButtonElement>;
  label?: string;
};
export function Choice({
  id,
  value,
  onChange,
  options,
  ref,
  label,
}: Props & { options: [string, string][] }) {
  const { dir } = useLocale();
  return (
    <Select.Root dir={dir} value={value} onValueChange={onChange}>
      <Select.Trigger
        type="button"
        className="choice"
        id={id}
        ref={ref}
        aria-label={label}
      >
        <Select.Value />
        <Select.Icon asChild>
          <ChevronDown />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content
          className="choices"
          position="popper"
          sideOffset={5}
          collisionPadding={10}
        >
          <Select.Viewport>
            {options.map(([v, name]) => (
              <Select.Item className="choice-item" key={v} value={v}>
                <Select.ItemText>{name}</Select.ItemText>
                <Select.ItemIndicator>
                  <Check />
                </Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
const pad = (n: number) => String(n).padStart(2, "0");
function dayKey(day: Date) {
  return [day.getFullYear(), pad(day.getMonth() + 1), pad(day.getDate())].join(
    "-",
  );
}
export function Deadline({ id, value, onChange, ref }: Props) {
  const { fa, dir, t, date, count } = useLocale();
  const Calendar = fa ? PersianDayPicker : DayPicker;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [day, time] = draft.split("T");
  const [hh, mm] = (time || "18:00").split(":");
  const times = (size: number): [string, string][] =>
    Array.from({ length: size }, (_, i) => [
      pad(i),
      count(i).padStart(2, count(0)),
    ]);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return (
    <Popover.Root
      modal
      open={open}
      onOpenChange={(v) => {
        if (v) setDraft(value || dayKey(today) + "T18:00");
        setOpen(v);
      }}
    >
      <Popover.Trigger id={id} ref={ref} type="button" className="choice">
        <CalendarDays />
        {value ? (
          <span>
            {date(value)} ·{" "}
            <bdi dir="ltr">
              {new Date(value).toLocaleTimeString(fa ? "fa-IR" : "en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                hourCycle: "h23",
              })}
            </bdi>
          </span>
        ) : (
          t("Select date and time")
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          dir={dir}
          className="calendar"
          sideOffset={6}
          collisionPadding={10}
          aria-label={t("Deadline")}
        >
          <Calendar
            mode="single"
            defaultMonth={day ? new Date(draft) : today}
            selected={day ? new Date(draft) : undefined}
            disabled={{ before: today }}
            onSelect={(d) => {
              if (d) setDraft(dayKey(d) + "T" + hh + ":" + mm);
            }}
          />
          <div className="spread time-row">
            <span className="row">
              <Clock3 />
              {t("Local time")}
            </span>
            <div className="row" dir="ltr">
              <Choice
                id="hours"
                label={t("Hour")}
                value={hh}
                options={times(24)}
                onChange={(h) => setDraft(day + "T" + h + ":" + mm)}
              />
              :
              <Choice
                id="minutes"
                label={t("Minute")}
                value={mm}
                options={times(60)}
                onChange={(m) => setDraft(day + "T" + hh + ":" + m)}
              />
            </div>
          </div>
          <button
            className="btn w-full"
            type="button"
            onClick={() => {
              onChange(draft);
              setOpen(false);
            }}
          >
            {t("Set deadline")}
            <Check />
          </button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
