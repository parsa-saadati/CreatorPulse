import { Backpack, Coffee, LampDesk, Shirt, Film } from "lucide-react";
const themes = [
  ["Trail kit", Backpack, "#bfe1d7", "#17594f", "#e98042"],
  ["Morning pour", Coffee, "#ffe1c1", "#904327", "#d27643"],
  ["Studio lights", LampDesk, "#deddf8", "#52478c", "#928bca"],
  ["Winter layers", Shirt, "#d3e8f7", "#25597f", "#76afd2"],
] as const;
export function Art({
  title,
  large = false,
}: {
  title: string;
  large?: boolean;
}) {
  const match = themes.find(([name]) => name === title);
  const [, Icon, bg, fg, accent] = match ?? [
    "",
    Film,
    "#d9ebe7",
    "#16665c",
    "#77b4a6",
  ];
  return (
    <span
      className={large ? "cover" : "thumb"}
      aria-hidden
      style={{ background: bg, color: fg }}
    >
      {large ? (
        <svg
          className="scenery"
          viewBox="0 0 480 154"
          preserveAspectRatio="xMidYMid slice"
        >
          <circle cx="365" cy="48" r="32" fill="#fff6d3" />
          <path
            fill={accent}
            opacity=".35"
            d="M0 70Q55 36 146 90T300 80T490 56V160H0Z"
          />
          <path
            fill={fg}
            opacity=".28"
            d="M0 45L52 82 85 64 185 115 272 77 320 97 447 46 480 64V154H0Z"
          />
          <path
            fill={fg}
            opacity=".5"
            d="M0 70C96 76 120 161 290 114S460 100 500 100V160H0Z"
          />
          <path
            fill={fg}
            opacity=".9"
            d="M0 100C86 80 140 147 272 132S414 94 480 100V160H0Z"
          />
          <path
            d="M306 39q6-3 10 3 4-6 10-5m-42 13q4-2 8 2 3-4 7-3"
            stroke={fg}
            fill="none"
            strokeWidth="2"
          />
          {Icon === Backpack
            ? Array.from({ length: 24 }, (_, i) => (
                <path
                  key={i}
                  transform={
                    "translate(" +
                    i * 22 +
                    " " +
                    (i * 22 > 260 ? 124 - i : 94 + i * 3) +
                    ") scale(" +
                    (0.55 + (i % 4) * 0.13) +
                    ")"
                  }
                  fill={fg}
                  d="M0 -32l-9 17h4L-14 0h7l-10 15h15v16h4V15h15L7 0h7L5-15h4Z"
                />
              ))
            : null}
        </svg>
      ) : null}
      <span className="art-icon">
        <Icon />
      </span>
    </span>
  );
}
