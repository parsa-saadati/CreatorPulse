import { RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ConfirmAction } from "./earnings";
import { useLocale } from "@/lib/locale";
import { resetDemo } from "@/lib/sandbox";
import { toast } from "sonner";
export function Guide({ brand, live }: { brand: boolean; live: boolean }) {
  const { fa, t } = useLocale();
  const [confirm, setConfirm] = useState(false);
  const cache = useQueryClient();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <section className="visitor-guide">
      <div>
        <strong>
          {live
            ? fa
              ? "دموی اختصاصی شما"
              : "Your private demo"
            : fa
              ? "دموی مستقل در این تب"
              : "Interactive demo in this tab"}
        </strong>
        <p>
          {brand
            ? fa
              ? "دو ویدیوی Trail kit را بررسی کن. بودجه فقط برای تأیید یکی کافی است."
              : "Review both Trail kit videos. Only one fee fits the budget."
            : fa
              ? "یک کمپین را باز کن و با لینک نمونه ویدیو بفرست. سپس در نقش برند بررسی‌اش کن."
              : "Open a brief and use the sample video. Switch to the brand to review it."}
        </p>
        <small>
          {live
            ? fa
              ? "این دمو تا ۸ ساعت روی سرور در دسترس است. برای شروع دوباره خارج شو. فقط دادهٔ آزمایشی وارد کن. پولی جابه‌جا نمی‌شود."
              : "Available for up to 8 hours on the server. Sign out to start over. Use sample data only. No money moves."
            : fa
              ? "داده‌ها آزمایشی‌اند و به سرور ارسال نمی‌شوند."
              : "Simulated data stays in this tab. No live API or transfers."}
        </small>
      </div>
      {!live && (
        <button
          className="text-btn"
          ref={button}
          onClick={() => setConfirm(true)}
        >
          <RotateCcw />
          {fa ? "بازنشانی دمو" : "Reset demo"}
        </button>
      )}
      {confirm ? (
        <ConfirmAction
          title={fa ? "دمو از اول شروع شود؟" : "Start over?"}
          action={fa ? "بازنشانی" : "Reset changes"}
          cancel={t("Cancel")}
          close={() => setConfirm(false)}
          restoreFocus={() => button.current?.focus()}
          confirm={() => {
            resetDemo();
            cache.invalidateQueries({ queryKey: ["workspace"] });
            toast.success(fa ? "دمو بازنشانی شد" : "Demo reset");
          }}
        >
          {fa
            ? "تغییرات هر دو نقش در این تب پاک می‌شود و مثال اولیه برمی‌گردد."
            : "This restores the original briefs, videos and payouts for both roles in this tab."}
        </ConfirmAction>
      ) : null}
    </section>
  );
}
