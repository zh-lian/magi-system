import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Deliberation = ApiResponse<
  typeof api,
  "getDeliberation"
>["deliberation"];
type PersonaResult = Deliberation["personas"][number];
type PersonaId = PersonaResult["persona"];
type Phase = "idle" | "round1" | "round2" | "verdict";

const PERSONA_ORDER: PersonaId[] = ["melchior", "balthasar", "casper"];

const PERSONA_META: Record<
  PersonaId,
  {
    code: string;
    role: string;
    kanji: string;
    jp: string;
    color: string;
    creed: string;
    thinking: string;
  }
> = {
  melchior: {
    code: "MELCHIOR-1",
    role: "科學家",
    kanji: "科學者",
    jp: "科学者としての直子",
    color: "var(--accent)",
    creed: "證據・邏輯・機率・成本效益",
    thinking: "計算期望值與機率分布",
  },
  balthasar: {
    code: "BALTHASAR-2",
    role: "母親",
    kanji: "母親",
    jp: "母としての直子",
    color: "var(--amber)",
    creed: "保護・責任・倫理・長遠後果",
    thinking: "評估風險與長遠後果",
  },
  casper: {
    code: "CASPER-3",
    role: "女人",
    kanji: "女人",
    jp: "女としての直子",
    color: "var(--rose)",
    creed: "慾望・感情・吸引力・真心想要",
    thinking: "探測內心真正的慾望",
  },
};

function stanceColor(stance: string): string {
  switch (stance) {
    case "贊成":
      return "var(--accent)";
    case "附條件贊成":
      return "#a3e635";
    case "附條件反對":
      return "var(--warn)";
    default:
      return "var(--alert)";
  }
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("zh-TW", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/* ── NERV logo, redrawn after the original emblem (user reference):
   all-red serif "NE / RV" in two offset rows, a red half fig leaf
   silhouette diagonally covering the right side (stem upper-left,
   clean straight diagonal cut to the lower-right tip), and the motto
   in small red serif along an upward-opening arc underneath.
   `compact` omits the motto for small sizes, keeping leaf + NE/RV. ── */
function NervLogo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  const arcId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const serif = "Georgia, 'Times New Roman', Times, serif";
  return (
    <svg
      viewBox={compact ? "0 8 260 218" : "0 8 260 252"}
      className={className}
      role="img"
      aria-label="NERV 標誌：半片無花果葉斜切 NE、RV，God's in his heaven. All's right with the world."
    >
      {/* NE / RV, two offset serif rows */}
      <g fill="var(--nerv)" fontFamily={serif} fontWeight="600">
        <text x="20" y="138" fontSize="78">
          NE
        </text>
        <text x="58" y="198" fontSize="78">
          RV
        </text>
      </g>
      {/* Half fig leaf: stem to the upper-left, lobed outer edge on the
          right, straight diagonal cut back from the lower-right tip.
          Same red as the letters, so it swallows the right of E and V. */}
      <path
        d="M44 54 L56 38 C72 50 88 59 102 64 C106 42 124 25 150 20 C168 16 182 24 196 29 C210 32 224 38 234 48 L227 57 C240 61 248 71 246 83 C244 93 236 97 230 101 C242 107 250 117 244 127 C238 135 230 135 228 143 C236 153 238 165 233 177 C229 191 228 203 222 216 L76 70 C64 63 53 58 44 54 Z"
        fill="var(--nerv)"
      />
      {!compact && (
        <>
          <defs>
            <path
              id={arcId}
              d="M18 200 A147 147 0 0 0 242 200"
              fill="none"
            />
          </defs>
          <text
            fill="var(--nerv)"
            fontFamily={serif}
            fontSize="11"
            letterSpacing="0.2"
          >
            <textPath
              href={`#${arcId}`}
              startOffset="50%"
              textAnchor="middle"
              textLength="238"
              lengthAdjust="spacingAndGlyphs"
            >
              GOD'S IN HIS HEAVEN. ALL'S RIGHT WITH THE WORLD.
            </textPath>
          </text>
        </>
      )}
    </svg>
  );
}

/* ── EVA title-card text wall: Mincho kanji/kana around the perimeter
   of the terminal. Every word owns a disjoint zone (checked at phone
   and desktop sizes): font sizes are in vw so each word's box scales
   with the viewport, secondary words only appear on md+, and nothing
   sits in the centre where the boot lines / heading live. ── */
const EVA_WALL_WORDS: { text: string; className: string }[] = [
  {
    // Right edge, vertical. Desktop box ≈ x92–99% / y13–55%.
    text: "使徒襲来",
    className:
      "vertical-rl right-[1.5%] top-[13%] text-[14vw] text-white opacity-[0.05] md:text-[6.2vw]",
  },
  {
    // Phone: upper-left. Desktop: empty zone above the MAGI panel.
    text: "決戦",
    className:
      "left-[3%] top-[12%] text-[12vw] text-[var(--nerv)] opacity-[0.1] md:left-[63%] md:top-[11%] md:text-[4.6vw]",
  },
  {
    // Left edge, vertical, below 決戦's phone zone.
    text: "第三新東京市",
    className:
      "vertical-rl left-[1%] top-[24%] text-[5.5vw] text-white opacity-[0.06] md:left-[1.5%] md:top-[42%] md:text-[2vw]",
  },
  {
    // Bottom-right corner, clear of 使徒襲来 above it.
    text: "補完計画",
    className:
      "bottom-[6%] right-[4%] text-[8vw] text-white opacity-[0.05] md:text-[2.8vw]",
  },
  {
    // Vertical, left of 使徒襲来 with a clear gap.
    text: "シンクロ率",
    className:
      "vertical-rl right-[13%] top-[44%] hidden text-white opacity-[0.08] md:block md:text-[1.5vw]",
  },
  {
    // Lower-left, right of 第三新東京市's column.
    text: "暴走",
    className:
      "bottom-[15%] left-[9%] text-[15vw] text-[var(--nerv)] opacity-[0.07] md:text-[4.2vw]",
  },
  {
    // Top centre band.
    text: "ATフィールド",
    className:
      "left-[38%] top-[6%] text-[3vw] tracking-[0.3em] text-[var(--warn)] opacity-[0.13] md:text-[1vw]",
  },
  {
    // Top-right corner, above 使徒襲来.
    text: "緊急事態宣言",
    className:
      "right-[3%] top-[5%] hidden tracking-[0.3em] text-[var(--alert)] opacity-[0.14] md:block md:text-[1.15vw]",
  },
  {
    // Bottom centre strip, below 三賢人.
    text: "NEON GENESIS EVANGELION",
    className:
      "bottom-[2%] left-1/2 -translate-x-1/2 text-[2.3vw] tracking-[0.35em] text-white opacity-[0.09] md:text-[0.75vw]",
  },
  {
    // Bottom-left corner, below 暴走.
    text: "中央作戦司令室",
    className:
      "bottom-[3%] left-[3%] hidden tracking-[0.35em] text-white opacity-[0.08] md:block md:text-[1vw]",
  },
  {
    // Vertical column between 決戦 (phone) and ATフィールド.
    text: "残酷な天使のテーゼ",
    className:
      "vertical-rl left-[15%] top-[10%] hidden text-white opacity-[0.06] md:block md:text-[0.95vw]",
  },
  {
    // Vertical, right of 暴走, left of 三賢人.
    text: "魂のルフラン",
    className:
      "vertical-rl bottom-[12%] left-[29%] hidden text-white opacity-[0.07] md:block md:text-[1.1vw]",
  },
  {
    // Bottom band between 中央作戦司令室 and 魂のルフラン.
    text: "作戦開始",
    className:
      "bottom-[4%] left-[19%] hidden text-[var(--warn)] opacity-[0.08] md:block md:text-[1.9vw]",
  },
  {
    // Bottom centre, above the NEON GENESIS strip.
    text: "三賢人",
    className:
      "bottom-[7%] left-[42%] hidden text-white opacity-[0.04] md:block md:text-[3.6vw]",
  },
  {
    // Mid-right, left of シンクロ率 / above MAGI SYSTEM.
    text: "覚醒",
    className:
      "right-[30%] top-[66%] hidden text-white opacity-[0.05] md:block md:text-[2.2vw]",
  },
  {
    // Above 補完計画, right of 覚醒.
    text: "MAGI SYSTEM",
    className:
      "bottom-[19%] right-[17%] hidden tracking-[0.4em] text-[var(--accent)] opacity-[0.12] md:block md:text-[0.85vw]",
  },
];

function EvaTextWall({ className = "fixed inset-0 z-0" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`pointer-events-none overflow-hidden ${className}`}>
      {EVA_WALL_WORDS.map((word) => (
        <span
          key={word.text}
          className={`font-eva absolute select-none whitespace-nowrap leading-none ${word.className}`}
        >
          {word.text}
        </span>
      ))}
    </div>
  );
}

/* ── AT FIELD: concentric octagons ── */
function AtField({ className }: { className?: string }) {
  const oct = (r: number, rot = 0) =>
    Array.from({ length: 8 }, (_, i) => {
      const a = ((i * 45 + rot) * Math.PI) / 180;
      return `${100 + r * Math.cos(a)},${100 + r * Math.sin(a)}`;
    }).join(" ");
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden="true">
      <g fill="none" stroke="var(--warn)">
        <polygon points={oct(96, 22.5)} strokeWidth="1.6" opacity="0.9" />
        <polygon points={oct(80, 22.5)} strokeWidth="1.2" opacity="0.65" />
        <polygon points={oct(63, 22.5)} strokeWidth="1" opacity="0.45" />
        <polygon points={oct(46, 22.5)} strokeWidth="0.9" opacity="0.3" />
      </g>
    </svg>
  );
}

/* ── MAGI three-brain structure diagram ── */
function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((i * 60 - 90) * Math.PI) / 180;
    return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a) * 0.82}`;
  }).join(" ");
}

function MagiDiagram({
  current,
  phase,
}: {
  current: Deliberation | null;
  phase: Phase;
}) {
  const pos: Record<PersonaId, { x: number; y: number }> = {
    melchior: { x: 170, y: 64 },
    balthasar: { x: 66, y: 216 },
    casper: { x: 274, y: 216 },
  };
  const nodeStatus = (id: PersonaId): string => {
    const result = current?.personas.find((p) => p.persona === id);
    const stance = result?.debate?.revisedStance ?? result?.analysis?.stance;
    const conf =
      result?.debate?.revisedConfidence ?? result?.analysis?.confidence;
    if (stance && conf != null) return `${stance} ${conf}%`;
    if (phase === "round1") return "分析中";
    if (phase === "round2") return "辯論中";
    if (phase === "verdict") return "投票中";
    return "待機中";
  };
  const active = phase !== "idle";
  return (
    <svg
      viewBox="0 0 340 288"
      className="w-full"
      role="img"
      aria-label="MAGI 三賢人結構圖：MELCHIOR、BALTHASAR、CASPER 三角排列"
    >
      {/* connecting lines */}
      <g
        stroke={active ? "var(--warn)" : "var(--border)"}
        strokeWidth="1.4"
        strokeDasharray={active ? "5 4" : undefined}
        opacity="0.9"
      >
        <line x1={pos.melchior.x} y1={pos.melchior.y} x2={pos.balthasar.x} y2={pos.balthasar.y} />
        <line x1={pos.melchior.x} y1={pos.melchior.y} x2={pos.casper.x} y2={pos.casper.y} />
        <line x1={pos.balthasar.x} y1={pos.balthasar.y} x2={pos.casper.x} y2={pos.casper.y} />
        <line x1={170} y1={165} x2={pos.melchior.x} y2={pos.melchior.y} />
        <line x1={170} y1={165} x2={pos.balthasar.x} y2={pos.balthasar.y} />
        <line x1={170} y1={165} x2={pos.casper.x} y2={pos.casper.y} />
      </g>
      {/* core */}
      <polygon
        points={hexPoints(170, 165, 30)}
        fill="var(--surface)"
        stroke="var(--warn)"
        strokeWidth="1.4"
      />
      <text
        x="170"
        y="162"
        textAnchor="middle"
        fill="var(--warn)"
        fontSize="13"
        fontWeight="bold"
        fontFamily="var(--mono)"
        letterSpacing="2"
      >
        MAGI
      </text>
      <text
        x="170"
        y="178"
        textAnchor="middle"
        fill="var(--dim)"
        fontSize="9"
        fontFamily="var(--serif)"
      >
        三賢人
      </text>
      {PERSONA_ORDER.map((id) => {
        const meta = PERSONA_META[id];
        const { x, y } = pos[id];
        const result = current?.personas.find((p) => p.persona === id);
        const lit = active || Boolean(result?.analysis);
        return (
          <g key={id}>
            <polygon
              points={hexPoints(x, y, 56)}
              fill={lit ? "var(--surface-2)" : "var(--surface)"}
              stroke={meta.color}
              strokeWidth={lit ? 2 : 1.2}
              opacity={lit ? 1 : 0.75}
            />
            <polygon
              points={hexPoints(x, y, 49)}
              fill="none"
              stroke={meta.color}
              strokeWidth="0.7"
              opacity="0.45"
            />
            <text
              x={x}
              y={y - 16}
              textAnchor="middle"
              fill={meta.color}
              fontSize="11.5"
              fontWeight="bold"
              fontFamily="var(--mono)"
              letterSpacing="1"
            >
              {meta.code}
            </text>
            <text
              x={x}
              y={y + 6}
              textAnchor="middle"
              fill="var(--text)"
              fontSize="17"
              fontWeight="900"
              fontFamily="var(--serif)"
            >
              {meta.kanji}
            </text>
            <text
              x={x}
              y={y + 24}
              textAnchor="middle"
              fill={lit ? meta.color : "var(--dim)"}
              fontSize="10.5"
              fontFamily="var(--mono)"
            >
              {nodeStatus(id)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/* ── Boot self-check overlay ── */
const BOOT_LINES = [
  "MAGI SYSTEM — 起動シーケンス",
  "MELCHIOR-1 ............ OK",
  "BALTHASAR-2 ........... OK",
  "CASPER-3 .............. OK",
  "人格移植OS 同期率 ....... 正常",
  "AT FIELD 中和 ......... 準備完了",
  "全系統 正常 — 審議開始可能",
];

function BootOverlay({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    const t1 = setTimeout(() => setLeaving(true), 2100);
    const t2 = setTimeout(onDone, 2600);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [onDone]);
  return (
    <button
      type="button"
      aria-label="略過啟動畫面"
      onClick={onDone}
      className={`fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center bg-black px-6 text-left ${
        leaving ? "boot-out" : ""
      }`}
    >
      <EvaTextWall className="absolute inset-0 opacity-70" />
      <NervLogo className="relative w-60 max-w-[72vw] sm:w-72" />
      <span className="font-term relative mt-8 block w-full max-w-sm text-[13px] leading-6 text-[var(--accent)]">
        {BOOT_LINES.map((line, i) => (
          <span
            key={line}
            className="boot-line block"
            style={{ animationDelay: `${0.15 + i * 0.22}s` }}
          >
            <span className="text-[var(--warn)]">&gt;</span> {line}
          </span>
        ))}
      </span>
      <span className="font-eva relative mt-8 block text-2xl text-[var(--warn)] glow-warn">
        起動
      </span>
    </button>
  );
}

/* ── Live clock, NERV operations style ── */
function OpsClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="font-term tabular-nums">
      {pad(now.getHours())}:{pad(now.getMinutes())}:{pad(now.getSeconds())}
    </span>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [booted, setBooted] = useState(false);
  const [question, setQuestion] = useState("");
  const [context, setContext] = useState("");
  const [showContext, setShowContext] = useState(false);
  const [questionError, setQuestionError] = useState("");
  const [notice, setNotice] = useState("");
  const [current, setCurrent] = useState<Deliberation | null>(null);
  const [pendingQuestion, setPendingQuestion] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [modalOpen, setModalOpen] = useState(false);
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const history = useQuery({
    queryKey: ["deliberations"],
    queryFn: () => api.listDeliberations({ limit: 30 }),
  });
  const invalidateHistory = () =>
    queryClient.invalidateQueries({ queryKey: ["deliberations"] });

  const onStageError = () =>
    setNotice("終端連線異常，該階段未能完成。請稍後再試一次。");

  const startMutation = useMutation({
    mutationFn: (args: { question: string; context?: string }) =>
      api.startDeliberation(args),
    onError: onStageError,
    onSettled: invalidateHistory,
  });
  const debateMutation = useMutation({
    mutationFn: (id: number) => api.runDebate({ id }),
    onError: onStageError,
    onSettled: invalidateHistory,
  });
  const verdictMutation = useMutation({
    mutationFn: (id: number) => api.runVerdict({ id }),
    onError: onStageError,
    onSettled: invalidateHistory,
  });
  const loadMutation = useMutation({
    mutationFn: (id: number) => api.getDeliberation({ id }),
    onSuccess: ({ deliberation }) => {
      setCurrent(deliberation);
      setPendingQuestion("");
      setNotice("");
      setModalOpen(true);
    },
    onError: onStageError,
  });
  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.deleteDeliberation({ id }),
    onSuccess: (_data, id) => {
      setConfirmDeleteId(null);
      if (current?.id === id) {
        setCurrent(null);
        setModalOpen(false);
      }
    },
    onError: onStageError,
    onSettled: invalidateHistory,
  });

  const running = phase !== "idle";

  // Lock body scroll + Escape to close while the modal is up.
  useEffect(() => {
    if (!modalOpen) return;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [modalOpen]);

  async function continueFrom(d: Deliberation) {
    // Advance an existing deliberation through its remaining stages.
    let latest = d;
    setRunStartedAt(Date.now());
    try {
      if (latest.status === "round1") {
        setPhase("round2");
        latest = (await debateMutation.mutateAsync(latest.id)).deliberation;
        setCurrent(latest);
        if (latest.status !== "round2") {
          setNotice(latest.error ?? "辯論階段未能完成，可再試一次。");
          return;
        }
      }
      if (latest.status === "round2") {
        setPhase("verdict");
        latest = (await verdictMutation.mutateAsync(latest.id)).deliberation;
        setCurrent(latest);
        if (latest.status !== "done") {
          setNotice(latest.error ?? "裁決階段未能完成，可再試一次。");
        }
      }
    } catch {
      // onError on the mutations already surfaced the notice.
    } finally {
      setPhase("idle");
      setRunStartedAt(null);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const q = question.trim();
    if (!q) {
      setQuestionError("請先輸入要交給三賢人裁決的問題。");
      return;
    }
    setQuestionError("");
    setNotice("");
    setCurrent(null);
    setPendingQuestion(q);
    setPhase("round1");
    setRunStartedAt(Date.now());
    setModalOpen(true);
    try {
      const { deliberation } = await startMutation.mutateAsync({
        question: q,
        context: context.trim() ? context.trim() : undefined,
      });
      setCurrent(deliberation);
      setPendingQuestion("");
      if (deliberation.status !== "round1") {
        setNotice(deliberation.error ?? "隔離分析未能完成，可重新啟動審議。");
        setPhase("idle");
        setRunStartedAt(null);
        return;
      }
      await continueFrom(deliberation);
    } catch {
      setPendingQuestion("");
      setPhase("idle");
      setRunStartedAt(null);
    }
  }

  return (
    <div className="scanlines hex-bg relative min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <EvaTextWall />
      {!booted && <BootOverlay onDone={() => setBooted(true)} />}

      {/* ── NERV header ─────────────────────────────────── */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/95 pt-safe backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2">
          <NervLogo compact className="h-12 w-auto shrink-0" />
          <div className="flex items-center gap-3 sm:gap-5">
            <div className="hidden text-right leading-tight md:block">
              <p className="font-term text-[9px] tracking-[0.25em] text-[var(--dim)]">
                内部電源 INTERNAL
              </p>
              <div className="mt-1 flex items-center gap-2">
                <div className="relative h-2.5 w-24 border border-[var(--border)]">
                  <div
                    className={`seg-bar h-full ${running ? "bg-[var(--warn)]" : "bg-[var(--accent)]"}`}
                    style={{ width: running ? "72%" : "100%" }}
                  />
                </div>
                <span className="font-term text-[11px] text-[var(--dim)]">
                  {running ? "作戰中" : "外部電源"}
                </span>
              </div>
            </div>
            <div className="text-right leading-tight">
              <p className="font-term text-[9px] tracking-[0.25em] text-[var(--dim)]">
                中央作戰司令室
              </p>
              <p className="text-sm text-[var(--accent)] glow-green">
                <OpsClock />
              </p>
            </div>
            <div
              className={`font-eva border px-2.5 py-1 text-sm ${
                running
                  ? "border-[var(--nerv)] text-[var(--alert)] glow-alert"
                  : "border-[var(--border)] text-[var(--dim)]"
              }`}
            >
              {running ? "審議中" : "待機"}
            </div>
          </div>
        </div>
        <div className="hazard-thin h-1.5" aria-hidden="true" />
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-16">
        {/* ── Title block ────────────────────────────────── */}
        <section aria-label="提出問題" className="relative pt-7">
          <p className="font-term text-xs tracking-[0.35em] text-[var(--warn)] glow-warn">
            DELIBERATION REQUEST // 審議要請
          </p>
          <h1 className="font-eva eva-flicker mt-3 max-w-3xl text-3xl leading-tight text-white sm:text-5xl sm:leading-tight">
            把糾結的問題，
            <br />
            交給<span className="text-[var(--accent)] glow-green">三賢人</span>
            吵一架
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--dim)]">
            科學家、母親、女人——赤木直子的心智拆成三種立場。
            思考回路各自隔離分析，辯論交鋒互相反駁拆台，最終裁決投票定案。
            輸入一個你正在猶豫的決定，作戰記録將分三頁展開。
          </p>

          <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1fr_360px]">
            {/* Input terminal */}
            <form
              onSubmit={onSubmit}
              className="corners border border-[var(--border)] bg-[var(--surface)]/90 px-4 py-4 sm:px-5"
            >
              <label
                htmlFor="magi-question"
                className="font-term text-xs tracking-[0.25em] text-[var(--dim)]"
              >
                &gt; 待裁決命題 <span className="text-[var(--warn)]">PROPOSITION</span>
              </label>
              <textarea
                id="magi-question"
                {...FIELDS.startDeliberation.question}
                aria-label="待裁決的問題"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                rows={2}
                placeholder="輸入待裁決命題，MAGI 將開始合議。"
                className="mt-2 w-full resize-none border border-[var(--border)] bg-black/50 px-4 py-3 text-base leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--dim)]/60 focus:border-[var(--accent)]"
              />
              {questionError && (
                <p role="alert" className="mt-2 text-sm text-[var(--alert)]">
                  {questionError}
                </p>
              )}

              {showContext ? (
                <div className="mt-3">
                  <label
                    htmlFor="magi-context"
                    className="font-term text-xs tracking-[0.25em] text-[var(--dim)]"
                  >
                    &gt; 背景情報（選填）<span className="text-[var(--warn)]">INTEL</span>
                  </label>
                  <textarea
                    id="magi-context"
                    {...FIELDS.startDeliberation.context}
                    aria-label="背景情報"
                    value={context}
                    onChange={(e) => setContext(e.target.value)}
                    rows={3}
                    placeholder="補充你的處境、限制、已經考慮過的選項，三賢人會納入判斷。"
                    className="mt-2 w-full resize-none border border-[var(--border)] bg-black/50 px-4 py-3 text-base leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--dim)]/60 focus:border-[var(--accent)]"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowContext(true)}
                  className="mt-3 font-term text-xs tracking-widest text-[var(--dim)] underline decoration-dotted underline-offset-4"
                >
                  + 補充背景情報
                </button>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={running}
                  className="font-eva border border-[var(--nerv)] bg-[var(--nerv)] px-7 py-3 text-base text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {running ? "審議進行中…" : "審議開始"}
                </button>
                <span className="font-term text-[11px] tracking-widest text-[var(--dim)]">
                  MAGI 起動 — 三系統同時運算
                </span>
              </div>
            </form>

            {/* MAGI structure panel */}
            <div className="corners border border-[var(--border)] bg-[var(--surface)]/90 px-4 py-3">
              <div className="flex items-baseline justify-between">
                <p className="font-term text-[11px] tracking-[0.3em] text-[var(--dim)]">
                  MAGI SYSTEM // 構成図
                </p>
                <p
                  className={`font-term text-[11px] tracking-widest ${
                    running ? "text-[var(--warn)]" : "text-[var(--accent)]"
                  }`}
                >
                  {running ? "● 運算中" : "● 全系統正常"}
                </p>
              </div>
              <MagiDiagram current={current} phase={phase} />
              <p className="border-t border-[var(--border)] pt-2 text-center font-term text-[10px] leading-relaxed tracking-wider text-[var(--dim)]">
                人格移植OS — 科学者・母・女
                <br />
                三系統合議，多數決裁定
              </p>
            </div>
          </div>

          {notice && !modalOpen && (
            <p
              role="alert"
              className="mt-4 border border-[var(--alert)]/60 bg-[var(--alert)]/10 px-4 py-3 text-sm text-[#ffb4a2]"
            >
              {notice}
            </p>
          )}

          {/* Current deliberation strip (reopen modal) */}
          {current && !modalOpen && (
            <div className="mt-5 flex flex-wrap items-center gap-3 border border-[var(--warn)]/60 bg-[var(--surface)] px-4 py-3">
              <span className="font-eva text-[var(--warn)]">審議記録</span>
              <span className="min-w-0 flex-1 truncate text-sm">
                {current.question}
              </span>
              {current.tally && (
                <span
                  className="font-term border px-2 py-1 text-[11px] font-bold tracking-wider"
                  style={{
                    color: stanceColor(current.tally.outcome),
                    borderColor: stanceColor(current.tally.outcome),
                  }}
                >
                  {current.tally.outcome}
                </span>
              )}
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="font-term border border-[var(--warn)] px-4 py-2 text-xs font-bold tracking-[0.2em] text-[var(--warn)]"
              >
                開啟作戰記録
              </button>
            </div>
          )}
        </section>

        {/* ── History ────────────────────────────────────── */}
        <section aria-label="審議紀錄" className="mt-14">
          <div className="flex items-baseline justify-between">
            <h2 className="font-eva text-xl text-white">
              審議記録
              <span className="font-term ml-3 text-[11px] font-normal tracking-[0.3em] text-[var(--dim)]">
                ARCHIVE
              </span>
            </h2>
            {history.data && (
              <span className="font-term text-xs text-[var(--dim)]">
                {history.data.items.length} 件
              </span>
            )}
          </div>
          <div className="hazard-thin mt-3 h-1.5" aria-hidden="true" />
          <div>
            {history.isPending && (
              <p className="py-6 text-sm text-[var(--dim)]">讀取紀錄中…</p>
            )}
            {history.error && (
              <p className="py-6 text-sm text-[var(--alert)]">
                紀錄讀取失敗，請重新整理。
              </p>
            )}
            {history.data?.items.length === 0 && (
              <p className="py-6 text-sm leading-relaxed text-[var(--dim)]">
                尚無審議紀錄。提出第一個問題，讓三賢人開吵。
              </p>
            )}
            {history.data?.items.map((item) => (
              <div
                key={item.id}
                className={`flex items-center gap-3 border-b border-[var(--border)] py-3 ${
                  current?.id === item.id ? "bg-[var(--surface)] px-3" : "px-1"
                }`}
              >
                <button
                  type="button"
                  disabled={running}
                  onClick={() => loadMutation.mutate(item.id)}
                  aria-label={`開啟審議：${item.question}`}
                  className="min-w-0 flex-1 text-left disabled:opacity-50"
                >
                  <span className="block truncate text-sm font-medium">
                    {item.question}
                  </span>
                  <span className="font-term mt-0.5 block text-[11px] tracking-wider text-[var(--dim)]">
                    記録 #{item.id} · {formatDate(item.createdAt)}
                    {item.status !== "done" && (
                      <span className="ml-2 text-[var(--warn)]">
                        {item.status === "failed" ? "失敗" : "未完成"}
                      </span>
                    )}
                  </span>
                </button>
                {item.outcome && (
                  <span
                    className="font-term shrink-0 border px-2 py-1 text-[11px] font-bold tracking-wider"
                    style={{
                      color: stanceColor(item.outcome),
                      borderColor: stanceColor(item.outcome),
                    }}
                  >
                    {item.outcome}
                  </span>
                )}
                {confirmDeleteId === item.id ? (
                  <button
                    type="button"
                    onClick={() => deleteMutation.mutate(item.id)}
                    aria-label={`確認刪除審議：${item.question}`}
                    className="shrink-0 border border-[var(--alert)] px-2.5 py-1.5 text-xs font-bold text-[var(--alert)]"
                  >
                    確認刪除
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    aria-label={`刪除審議：${item.question}`}
                    className="shrink-0 px-2 py-1.5 font-term text-xs text-[var(--dim)] hover:text-[var(--alert)]"
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <footer className="mt-12 border-t border-[var(--border)] pt-4">
          <div className="flex items-center gap-3">
            <NervLogo compact className="h-12 w-auto shrink-0 opacity-90" />
            <p className="font-term text-[11px] leading-relaxed tracking-wider text-[var(--dim)]">
              MAGI SYSTEM — 三個隔離推理流程，一次辯論，一場投票。
              裁決僅供參考，最終決定權在你手上。
            </p>
          </div>
        </footer>
      </main>

      {/* ── Deliberation modal ───────────────────────────── */}
      {modalOpen && (current || pendingQuestion) && (
        <DeliberationModal
          current={current}
          pendingQuestion={pendingQuestion}
          phase={phase}
          running={running}
          notice={notice}
          runStartedAt={runStartedAt}
          onClose={() => setModalOpen(false)}
          onContinue={() => current && continueFrom(current)}
        />
      )}
    </div>
  );
}

/* ── Deliberation modal: 作戰記録 in three flip-able pages ──
   第一頁・思考回路 / 第二頁・辯論交鋒 / 第三頁・最終裁決 */
const RECORD_PAGES = [
  {
    page: "第一頁",
    title: "思考回路",
    kana: "シンキング",
    en: "THINKING CIRCUIT",
    sub: "隔離分析 — 互不干擾，各自表態",
  },
  {
    page: "第二頁",
    title: "辯論交鋒",
    kana: "ディベート",
    en: "CROSS DEBATE",
    sub: "相互検証 — 交換分析，互相反駁",
  },
  {
    page: "第三頁",
    title: "最終裁決",
    kana: "ジャッジメント",
    en: "FINAL JUDGMENT",
    sub: "投票裁定 — 多數決，附條件",
  },
] as const;
type RecordPage = 0 | 1 | 2;

function DeliberationModal({
  current,
  pendingQuestion,
  phase,
  running,
  notice,
  runStartedAt,
  onClose,
  onContinue,
}: {
  current: Deliberation | null;
  pendingQuestion: string;
  phase: Phase;
  running: boolean;
  notice: string;
  runStartedAt: number | null;
  onClose: () => void;
  onContinue: () => void;
}) {
  const displayQuestion = current?.question ?? pendingQuestion;

  // Open on the page that matches the record's progress; a finished
  // record opens on 最終裁決 and can be flipped back through.
  const [page, setPage] = useState<RecordPage>(() =>
    current?.status === "done"
      ? 2
      : current?.status === "round2"
        ? 1
        : 0,
  );
  const [direction, setDirection] = useState<1 | -1>(1);
  const pageRef = useRef<RecordPage>(page);
  const bodyRef = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const goTo = (next: number) => {
    const target = Math.max(0, Math.min(2, next)) as RecordPage;
    if (target === pageRef.current) return;
    setDirection(target > pageRef.current ? 1 : -1);
    pageRef.current = target;
    setPage(target);
    bodyRef.current?.scrollTo({ top: 0 });
  };

  // While a deliberation runs, follow its progress page by page.
  // Manual flipping between stage changes is left alone.
  const prevPhase = useRef<Phase>(phase);
  useEffect(() => {
    const target: RecordPage | null =
      phase === "round1" ? 0 : phase === "round2" ? 1 : phase === "verdict" ? 2 : null;
    if (target !== null && prevPhase.current !== phase) {
      setDirection(target >= pageRef.current ? 1 : -1);
      pageRef.current = target;
      setPage(target);
      bodyRef.current?.scrollTo({ top: 0 });
    }
    prevPhase.current = phase;
  }, [phase]);

  // Arrow keys flip pages.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") goTo(pageRef.current + 1);
      if (e.key === "ArrowLeft") goTo(pageRef.current - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // goTo only touches refs and setState.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running || runStartedAt == null) return;
    const tick = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - runStartedAt) / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [running, runStartedAt]);

  const thinkingDone =
    current?.personas.every((p) => p.analysis) ?? false;
  const debateDone = current?.personas.every((p) => p.debate) ?? false;
  const verdictDone = Boolean(current?.verdict);
  const doneFlags = [thinkingDone, debateDone, verdictDone];
  const activeIndex =
    phase === "round1" ? 0 : phase === "round2" ? 1 : phase === "verdict" ? 2 : -1;
  const pageMeta = RECORD_PAGES[page];

  return (
    <div
      className="backdrop-in fixed inset-0 z-40 flex items-stretch justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`MAGI 作戰記録：${displayQuestion}`}
        className="modal-in hex-bg relative flex h-full w-full max-w-6xl flex-col overflow-hidden border border-[var(--warn)]/70 bg-[var(--bg)] shadow-[0_0_60px_rgba(255,106,0,0.15)] sm:h-[calc(100dvh-2rem)]"
        onClick={(e) => e.stopPropagation()}
      >
        <EvaTextWall className="absolute inset-0 opacity-60" />
        {/* Modal header */}
        <div className="relative z-10 shrink-0 border-b border-[var(--border)] bg-[var(--surface)]/95 pt-safe">
          <div className="hazard h-2" aria-hidden="true" />
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-6">
            <NervLogo compact className="mt-0.5 w-16 shrink-0 sm:w-20" />
            <div className="order-3 min-w-0 basis-full sm:order-none sm:flex-1">
              <p className="font-term text-[10px] tracking-[0.35em] text-[var(--warn)]">
                MAGI 作戰記録 — OPERATION RECORD
                {current && (
                  <span className="ml-3 text-[var(--dim)]">
                    記録 #{current.id} · {formatDate(current.createdAt)}
                  </span>
                )}
                {running && (
                  <span className="ml-3 text-[var(--alert)]">
                    作戰時間 {pad(Math.floor(elapsed / 60))}:{pad(elapsed % 60)}
                  </span>
                )}
              </p>
              <p className="font-eva mt-1 text-lg leading-snug text-white sm:text-2xl">
                {displayQuestion}
              </p>
              {current?.context && (
                <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">
                  背景情報：{current.context}
                </p>
              )}
            </div>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="關閉作戰記録"
              className="font-eva ml-auto shrink-0 border border-[var(--nerv)] px-3 py-2 text-sm text-[var(--alert)] transition-colors hover:bg-[var(--nerv)] hover:text-white sm:ml-0"
            >
              閉じる ✕
            </button>
          </div>
          <div className="px-4 pb-3 sm:px-6">
            <RecordTabs
              page={page}
              doneFlags={doneFlags}
              activeIndex={activeIndex}
              onSelect={goTo}
            />
          </div>
        </div>

        {/* Modal body: one record page at a time, swipe to flip */}
        <div
          ref={bodyRef}
          className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5"
          onTouchStart={(e) => {
            const t = e.touches[0];
            touchStart.current = t ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const start = touchStart.current;
            touchStart.current = null;
            const t = e.changedTouches[0];
            if (!start || !t) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) {
              goTo(pageRef.current + (dx < 0 ? 1 : -1));
            }
          }}
        >
          {notice && (
            <p
              role="alert"
              className="mb-4 border border-[var(--alert)]/60 bg-[var(--alert)]/10 px-4 py-3 text-sm text-[#ffb4a2]"
            >
              {notice}
            </p>
          )}

          <div
            key={page}
            className={direction === 1 ? "page-in-right" : "page-in-left"}
          >
            <div className="mb-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="font-eva text-xl text-white sm:text-2xl">
                {pageMeta.page}・{pageMeta.title}
              </h2>
              <span className="font-term text-[11px] tracking-[0.3em] text-[var(--warn)]">
                {pageMeta.kana} — {pageMeta.en}
              </span>
              <span className="text-xs text-[var(--dim)]">{pageMeta.sub}</span>
            </div>

            {page === 0 && (
              <div className="grid gap-4 lg:grid-cols-3">
                {PERSONA_ORDER.map((id) => (
                  <PersonaPanel
                    key={id}
                    id={id}
                    mode="thinking"
                    result={current?.personas.find((p) => p.persona === id)}
                    phase={phase}
                  />
                ))}
              </div>
            )}

            {page === 1 && (
              <div className="grid gap-4 lg:grid-cols-3">
                {PERSONA_ORDER.map((id) => (
                  <PersonaPanel
                    key={id}
                    id={id}
                    mode="debate"
                    result={current?.personas.find((p) => p.persona === id)}
                    phase={phase}
                  />
                ))}
              </div>
            )}

            {page === 2 &&
              (current?.verdict && current.tally ? (
                <VerdictBanner deliberation={current} />
              ) : (
                <VerdictPending current={current} phase={phase} />
              ))}
          </div>

          {current &&
            !running &&
            (current.status === "round1" || current.status === "round2") && (
              <button
                type="button"
                onClick={onContinue}
                className="font-eva mt-5 border border-[var(--warn)] px-6 py-3 text-base text-[var(--warn)] transition-colors hover:bg-[var(--warn)] hover:text-black"
              >
                {current.status === "round1"
                  ? "続行：進入第二頁・辯論交鋒"
                  : "続行：進入第三頁・最終裁決"}
              </button>
            )}

          <p className="font-term mt-6 text-center text-[10px] tracking-[0.3em] text-[var(--dim)]">
            — {pageMeta.page} {pageMeta.en} —
          </p>
        </div>

        {/* Page flip footer */}
        <div className="relative z-10 shrink-0 border-t border-[var(--border)] bg-[var(--surface)]/95 pb-safe">
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => goTo(page - 1)}
              aria-label={
                page > 0
                  ? `前頁：${RECORD_PAGES[page - 1]?.title}`
                  : "前頁（已是第一頁）"
              }
              className="font-eva min-w-28 border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--text)] transition-colors hover:border-[var(--warn)] hover:text-[var(--warn)] disabled:cursor-not-allowed disabled:opacity-30"
            >
              ◀ 前頁
              {page > 0 && (
                <span className="ml-2 hidden text-xs text-[var(--dim)] sm:inline">
                  {RECORD_PAGES[page - 1]?.title}
                </span>
              )}
            </button>
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-2" role="group" aria-label="記録頁碼">
                {RECORD_PAGES.map((p, i) => (
                  <button
                    key={p.title}
                    type="button"
                    onClick={() => goTo(i)}
                    aria-label={`翻到${p.page} ${p.title}`}
                    aria-current={page === i ? "page" : undefined}
                    className={`h-2 min-h-0 transition-all ${
                      page === i
                        ? "w-8 bg-[var(--warn)]"
                        : doneFlags[i]
                          ? "w-4 bg-[var(--accent)]/70"
                          : "w-4 bg-[var(--border)]"
                    }`}
                  />
                ))}
              </div>
              <span className="font-term text-[10px] tracking-[0.35em] text-[var(--dim)]">
                {pad(page + 1)} / 03
                <span className="ml-2 hidden sm:inline">左右滑動・方向鍵翻頁</span>
              </span>
            </div>
            <button
              type="button"
              disabled={page === 2}
              onClick={() => goTo(page + 1)}
              aria-label={
                page < 2
                  ? `次頁：${RECORD_PAGES[page + 1]?.title}`
                  : "次頁（已是最終頁）"
              }
              className="font-eva min-w-28 border border-[var(--border)] px-4 py-2.5 text-sm text-[var(--text)] transition-colors hover:border-[var(--warn)] hover:text-[var(--warn)] disabled:cursor-not-allowed disabled:opacity-30"
            >
              {page < 2 && (
                <span className="mr-2 hidden text-xs text-[var(--dim)] sm:inline">
                  {RECORD_PAGES[page + 1]?.title}
                </span>
              )}
              次頁 ▶
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RecordTabs({
  page,
  doneFlags,
  activeIndex,
  onSelect,
}: {
  page: RecordPage;
  doneFlags: boolean[];
  activeIndex: number;
  onSelect: (next: number) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3" role="tablist" aria-label="作戰記録頁籤">
      {RECORD_PAGES.map((p, i) => {
        const selected = page === i;
        const done = doneFlags[i] ?? false;
        const active = activeIndex === i;
        return (
          <button
            key={p.title}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={`${p.page} ${p.title}${done ? "（完了）" : active ? "（実行中）" : ""}`}
            onClick={() => onSelect(i)}
            className={`relative overflow-hidden border px-3 py-2 text-left transition-colors ${
              selected
                ? "border-[var(--warn)] bg-[var(--warn)]/10"
                : done
                  ? "border-[var(--accent)]/50 bg-[var(--surface)] hover:border-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--surface)] opacity-70 hover:opacity-100"
            }`}
          >
            {selected && (
              <span className="hazard-thin absolute inset-x-0 top-0 h-1" aria-hidden="true" />
            )}
            <span
              className={`font-term block text-[10px] tracking-[0.2em] ${
                selected
                  ? "text-[var(--warn)]"
                  : done
                    ? "text-[var(--accent)]"
                    : "text-[var(--dim)]"
              }`}
            >
              <span className="flex items-center justify-between gap-1">
                <span>{p.page}</span>
                <span aria-hidden="true">
                  {done ? "完了 ✓" : active ? <span className="blink">実行中 ▶</span> : "○"}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[9px] tracking-[0.15em] opacity-80">
                {p.kana}
              </span>
            </span>
            <span className="font-eva mt-0.5 block text-base text-white sm:text-lg">
              {p.title}
            </span>
            <span className="hidden text-[11px] text-[var(--dim)] sm:block">
              {p.sub}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function VerdictPending({
  current,
  phase,
}: {
  current: Deliberation | null;
  phase: Phase;
}) {
  const voting = phase === "verdict";
  const debateDone = current?.personas.every((p) => p.debate) ?? false;
  return (
    <div className="relative overflow-hidden border border-[var(--warn)]/70 bg-[var(--surface)] px-4 py-12 text-center">
      <AtField
        className={`pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 opacity-50 ${
          voting ? "at-spin at-breathe" : ""
        }`}
      />
      <p className="font-eva relative text-3xl text-[var(--warn)] glow-warn">
        {voting ? "投票中" : debateDone ? "投票待機" : "裁決未到達"}
      </p>
      <p className="font-term relative mt-2 text-xs tracking-[0.35em] text-[var(--dim)]">
        {voting ? (
          <>
            COUNTING VOTES<span className="blink">…</span>
          </>
        ) : debateDone ? (
          "AWAITING FINAL VOTE — 三系統合議完了"
        ) : (
          "JUDGMENT PENDING — 先完成思考回路與辯論交鋒"
        )}
      </p>
      {current && (
        <div className="relative mt-6 flex flex-wrap justify-center gap-2">
          {current.personas.map((p) => {
            const meta = PERSONA_META[p.persona];
            const stance = p.debate?.revisedStance ?? p.analysis?.stance;
            const confidence =
              p.debate?.revisedConfidence ?? p.analysis?.confidence;
            return (
              <span
                key={p.persona}
                className="font-term border bg-black/40 px-3 py-1.5 text-xs tracking-wider"
                style={{ borderColor: meta.color, color: meta.color }}
              >
                {meta.code} {meta.role}：
                {stance ? (
                  <span style={{ color: stanceColor(stance) }}>
                    {p.debate ? "" : "暫定 "}
                    {stance} {confidence}%
                  </span>
                ) : (
                  <span className="text-[var(--dim)]">待機中</span>
                )}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PersonaPanel({
  id,
  mode,
  result,
  phase,
}: {
  id: PersonaId;
  mode: "thinking" | "debate";
  result: PersonaResult | undefined;
  phase: Phase;
}) {
  const meta = PERSONA_META[id];
  const analysis = result?.analysis ?? null;
  const debate = result?.debate ?? null;
  const analyzing = phase === "round1" && !analysis;
  const debating = phase === "round2" && !debate;
  // 思考回路頁保留第一輪原始立場；辯論交鋒頁顯示修正後立場。
  const stance =
    mode === "debate"
      ? (debate?.revisedStance ?? analysis?.stance)
      : analysis?.stance;
  const confidence =
    mode === "debate"
      ? (debate?.revisedConfidence ?? analysis?.confidence)
      : analysis?.confidence;
  const busy = mode === "thinking" ? analyzing : debating;
  const online = mode === "thinking" ? Boolean(analysis) : Boolean(debate);

  return (
    <article
      aria-label={`${meta.code} ${meta.role} ${mode === "thinking" ? "思考回路" : "辯論交鋒"}`}
      className="relative overflow-hidden border bg-[var(--surface)]"
      style={{ borderColor: meta.color }}
    >
      <span
        aria-hidden="true"
        className="font-eva pointer-events-none absolute -right-2 top-10 select-none text-7xl opacity-[0.07]"
        style={{ color: meta.color }}
      >
        {meta.kanji}
      </span>
      <div
        className="relative flex items-center justify-between px-4 py-3"
        style={{ background: `color-mix(in srgb, ${meta.color} 14%, transparent)` }}
      >
        <div>
          <h3
            className="font-term text-base font-bold tracking-[0.15em]"
            style={{ color: meta.color }}
          >
            {meta.code}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--dim)]">
            {meta.role} · {meta.creed}
          </p>
          <p className="font-term text-[10px] tracking-wider text-[var(--dim)]/80">
            {meta.jp}
          </p>
        </div>
        <span
          className="font-term shrink-0 text-[10px] tracking-[0.2em]"
          style={{ color: meta.color }}
        >
          {busy ? (
            <span className="pulse-dot">● ACTIVE</span>
          ) : online ? (
            "● ONLINE"
          ) : (
            "○ STANDBY"
          )}
        </span>
      </div>

      <div className="relative px-4 py-4">
        {mode === "thinking" && analyzing && (
          <div className="relative overflow-hidden py-6 text-center">
            <div
              className="scan-bar absolute left-0 h-10 w-full"
              style={{
                background: `linear-gradient(to bottom, transparent, color-mix(in srgb, ${meta.color} 18%, transparent), transparent)`,
              }}
            />
            <p className="font-eva text-lg" style={{ color: meta.color }}>
              思考中<span className="blink">…</span>
            </p>
            <p className="font-term mt-1 text-[10px] tracking-[0.3em] text-[var(--dim)]">
              THINKING — {meta.thinking}
            </p>
          </div>
        )}

        {mode === "thinking" && !analysis && !analyzing && (
          <p className="py-6 text-center font-term text-xs tracking-[0.3em] text-[var(--dim)]">
            待機中 AWAITING INPUT
          </p>
        )}

        {mode === "debate" && !analysis && (
          <p className="py-6 text-center font-term text-xs leading-relaxed tracking-[0.3em] text-[var(--dim)]">
            待機中
            <span className="mt-1 block tracking-wider">思考回路未完了</span>
          </p>
        )}

        {mode === "debate" && analysis && debating && (
          <div className="py-6 text-center">
            <p className="font-eva text-lg text-[var(--warn)] glow-warn">
              交戦中<span className="blink">…</span>
            </p>
            <p className="font-term mt-1 text-[10px] tracking-[0.3em] text-[var(--dim)]">
              DEBATING — 正在拆解其他人格的假設
            </p>
          </div>
        )}

        {mode === "debate" && analysis && !debate && !debating && (
          <p className="py-6 text-center font-term text-xs leading-relaxed tracking-[0.3em] text-[var(--dim)]">
            交戦待機
            <span className="mt-1 block tracking-wider">
              暫定立場：{analysis.stance} {analysis.confidence}%
            </span>
          </p>
        )}

        {analysis && stance && confidence != null && (mode === "thinking" || debate) && (
          <div className="log-in">
            <div className="flex items-end justify-between gap-3">
              <span
                className="font-eva -rotate-3 border-2 px-2.5 py-1 text-base"
                style={{
                  color: stanceColor(stance),
                  borderColor: stanceColor(stance),
                }}
              >
                {stance}
              </span>
              <span className="font-term text-right">
                <span
                  className="text-2xl font-bold"
                  style={{ color: meta.color }}
                >
                  {confidence}
                </span>
                <span className="text-xs text-[var(--dim)]">% 信心</span>
              </span>
            </div>
            <div
              className="relative mt-2 h-2.5 w-full border border-[var(--border)] bg-black/50"
              role="img"
              aria-label={`信心 ${confidence}%`}
            >
              <div
                className="seg-bar h-full transition-all duration-700"
                style={{
                  width: `${confidence}%`,
                  backgroundColor: meta.color,
                }}
              />
            </div>
            {mode === "debate" && debate && debate.revisedStance !== analysis.stance && (
              <p className="mt-2 font-term text-[11px] tracking-wider text-[var(--warn)]">
                立場修正：{analysis.stance} → {debate.revisedStance}
              </p>
            )}

            {mode === "thinking" && (
              <>
                <p className="font-eva mt-4 text-base leading-snug text-white">
                  「{analysis.headline}」
                </p>
                <h4 className="font-term mt-5 text-[11px] tracking-[0.3em] text-[var(--dim)]">
                  隔離分析記録
                </h4>
                <p className="mt-2 text-sm leading-relaxed">{analysis.analysis}</p>
                <ul className="mt-3 space-y-1.5">
                  {analysis.keyPoints.map((point) => (
                    <li key={point} className="flex gap-2 text-sm leading-relaxed">
                      <span style={{ color: meta.color }}>▸</span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                  自認盲點：{analysis.blindSpot}
                </p>
                {analysis.conditions.length > 0 && (
                  <ConditionList conditions={analysis.conditions} color={meta.color} />
                )}
              </>
            )}

            {mode === "debate" && debate && (
              <>
                <h4 className="font-term mt-5 text-[11px] tracking-[0.3em] text-[var(--warn)]">
                  相互検証記録
                </h4>
                <div className="mt-3 space-y-3">
                  {debate.rebuttals.map((r) => (
                    <div
                      key={r.target}
                      className="border-l-2 pl-3"
                      style={{ borderColor: PERSONA_META[r.target].color }}
                    >
                      <p
                        className="font-term text-[11px] font-bold tracking-wider"
                        style={{ color: PERSONA_META[r.target].color }}
                      >
                        反駁 {PERSONA_META[r.target].code}（
                        {PERSONA_META[r.target].role}）
                      </p>
                      <p className="mt-1 text-sm leading-relaxed">{r.point}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-sm leading-relaxed">{debate.response}</p>
                <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
                  {debate.stanceChanged ? "立場改變：" : "堅持立場："}
                  {debate.changeReason}
                </p>
                {debate.conditions.length > 0 && (
                  <ConditionList conditions={debate.conditions} color={meta.color} />
                )}
                <p
                  className="font-eva mt-4 border px-3 py-2.5 text-sm leading-snug text-white"
                  style={{
                    borderColor: meta.color,
                    background: `color-mix(in srgb, ${meta.color} 10%, transparent)`,
                  }}
                >
                  最終陳述：「{debate.finalStatement}」
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}


function ConditionList({
  conditions,
  color,
}: {
  conditions: string[];
  color: string;
}) {
  return (
    <div className="mt-3">
      <p className="font-term text-[11px] tracking-[0.25em]" style={{ color }}>
        附帶條件
      </p>
      <ul className="mt-1.5 space-y-1">
        {conditions.map((c) => (
          <li key={c} className="flex gap-2 text-sm leading-relaxed">
            <span style={{ color }}>◇</span>
            <span>{c}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function VerdictBanner({ deliberation }: { deliberation: Deliberation }) {
  const { verdict, tally } = deliberation;
  if (!verdict || !tally) return null;
  const approveSide =
    tally.outcome === "贊成" || tally.outcome === "附條件贊成";
  const color = approveSide ? "var(--accent)" : "var(--alert)";

  return (
    <section
      aria-label="MAGI 裁決"
      className="relative overflow-hidden border-2 bg-[var(--surface)]"
      style={{ borderColor: color }}
    >
      <div className={approveSide ? "hazard-thin h-2" : "hazard-red h-2"} aria-hidden="true" />
      <div
        className="relative overflow-hidden px-4 py-8 text-center sm:px-8"
        style={{
          background: `color-mix(in srgb, ${color} 8%, transparent)`,
        }}
      >
        <AtField className="at-spin pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 opacity-50" />
        <AtField className="at-spin-rev pointer-events-none absolute left-1/2 top-1/2 h-48 w-48 -translate-x-1/2 -translate-y-1/2 opacity-40" />
        <span
          aria-hidden="true"
          className="font-eva absolute right-4 top-4 rotate-6 border-2 border-[var(--nerv)] px-2 py-0.5 text-lg text-[var(--alert)] glow-red"
        >
          裁決
        </span>
        <p
          className={`font-term relative text-xs tracking-[0.45em] ${approveSide ? "glow-green" : "glow-alert"}`}
          style={{ color }}
        >
          MAGI VERDICT — 最終裁定
        </p>
        <p
          className={`font-eva relative mt-3 text-4xl leading-tight text-white sm:text-5xl ${approveSide ? "glow-green" : "glow-alert"}`}
          style={{ color }}
        >
          {verdict.title}
        </p>
        <p className="font-term relative mt-4 text-sm tracking-[0.25em] text-[var(--dim)]">
          贊成 {tally.approve} : {tally.reject} 反對
          {tally.conditional > 0 && (
            <span className="ml-3 text-[var(--warn)]">
              附條件 {tally.conditional} 票
            </span>
          )}
        </p>
        <div className="relative mt-4 flex flex-wrap justify-center gap-2">
          {deliberation.personas.map((p) => {
            const meta = PERSONA_META[p.persona];
            const stance = p.debate?.revisedStance;
            const confidence = p.debate?.revisedConfidence;
            if (!stance) return null;
            return (
              <span
                key={p.persona}
                className="font-term border bg-black/40 px-3 py-1.5 text-xs tracking-wider"
                style={{ borderColor: meta.color, color: meta.color }}
              >
                {meta.code} {meta.role}：
                <span style={{ color: stanceColor(stance) }}>
                  {stance} {confidence}%
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 px-4 py-6 sm:px-8 md:grid-cols-2">
        <div>
          <h3 className="font-term text-[11px] tracking-[0.3em] text-[var(--dim)]">
            裁決說明
          </h3>
          <p className="mt-2 text-sm leading-relaxed">{verdict.summary}</p>
          <h3 className="font-term mt-5 text-[11px] tracking-[0.3em] text-[var(--dim)]">
            少數方異議
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            {verdict.dissent}
          </p>
        </div>
        <div>
          {verdict.conditions.length > 0 && (
            <>
              <h3 className="font-term text-[11px] tracking-[0.3em] text-[var(--warn)]">
                裁決條件
              </h3>
              <ul className="mt-2 space-y-1.5">
                {verdict.conditions.map((c) => (
                  <li key={c} className="flex gap-2 text-sm leading-relaxed">
                    <span className="text-[var(--warn)]">◇</span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3 className="font-term mt-5 text-[11px] tracking-[0.3em] text-[var(--accent)]">
            下一步 — 次の行動
          </h3>
          <p className="mt-2 border border-[var(--accent)]/50 bg-[var(--accent)]/5 px-3 py-2.5 text-sm font-medium leading-relaxed">
            {verdict.nextStep}
          </p>
        </div>
      </div>
      <div className={approveSide ? "hazard-thin h-2" : "hazard-red h-2"} aria-hidden="true" />
    </section>
  );
}
