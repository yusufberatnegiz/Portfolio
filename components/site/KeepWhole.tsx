import type { ReactNode } from "react";

/** Keeps hyphenated words ("15-minute", "monitoring-system") whole at line ends. */
export function keepWhole(text: string): ReactNode {
  return text.split(/(\S+-\S+)/).map((part, i) =>
    i % 2 ? (
      <span key={i} style={{ whiteSpace: "nowrap" }}>
        {part}
      </span>
    ) : (
      part
    ),
  );
}
