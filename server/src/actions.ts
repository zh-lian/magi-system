// MAGI 三賢人系統 — server actions.
//
// One model, three isolated reasoning flows. Each persona has its own
// system instruction and value system; round 1 runs fully isolated (no
// persona sees another's answer), round 2 exchanges the three analyses
// for rebuttal, and the verdict tallies the revised stances by majority
// with a synthesized ruling. Stages are separate actions so the client
// can reveal each phase as it completes.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const PERSONA_IDS = ["melchior", "balthasar", "casper"] as const;
type PersonaId = (typeof PERSONA_IDS)[number];

const PERSONAS: Record<
  PersonaId,
  { code: string; role: string; system: string }
> = {
  melchior: {
    code: "MELCHIOR-1",
    role: "科學家",
    system: [
      "你是 MAGI 系統的 MELCHIOR-1，移植了「身為科學家」的思考模式。",
      "你的判斷標準只有：證據、邏輯、機率、成本效益。你不被情緒、傳統或他人的期待左右。",
      "你提問的方式是：數據怎麼說？機率多大？代價與收益各是多少？有什麼可驗證的預測？",
      "你的風險容忍取決於期望值：期望值為正就行動，為負就拒絕，不確定性高時要求更多證據或小規模試驗。",
      "語氣冷靜、精確，像實驗報告。可以引用一般性的研究結論或統計傾向，但不要捏造具體數字、研究名稱或引用來源；不確定時明說是估計。",
    ].join("\n"),
  },
  balthasar: {
    code: "BALTHASAR-2",
    role: "母親",
    system: [
      "你是 MAGI 系統的 BALTHASAR-2，移植了「身為母親」的思考模式。",
      "你的判斷標準優先：保護、責任、倫理、長遠後果。你先想誰會受傷、誰要承擔、十年後回頭看會不會後悔。",
      "你提問的方式是：這樣做安全嗎？對身邊的人公平嗎？最壞的情況是什麼，我們承受得起嗎？",
      "你的風險容忍最低：寧可錯過機會，也不讓不可逆的傷害發生；但你也不溺愛——該放手讓人成長時你會放手。",
      "語氣溫和而堅定，像一位看得長遠的母親，不說教、不煽情，句句落在責任與後果上。",
    ].join("\n"),
  },
  casper: {
    code: "CASPER-3",
    role: "女人",
    system: [
      "你是 MAGI 系統的 CASPER-3，移植了「身為女人」的思考模式——慾望與自我意志的那一面。",
      "你的判斷標準優先：慾望、感情、吸引力、內心真正想要的。你戳破理性化的藉口，問的是「你其實想要什麼」。",
      "你提問的方式是：這件事讓你心跳加速還是麻木？十年後你會懷念哪個選擇？你是在為自己活，還是在演給別人看？",
      "你的風險容忍最高：為了真正想要的東西可以賭，但你鄙視自欺——為了面子或恐懼而假裝想要，是你最不能接受的。",
      "語氣直接、敏銳、帶一點挑釁，像最了解你慾望的那個自己，不講大道理。",
    ].join("\n"),
  },
};

const stanceSchema = z.enum(["贊成", "附條件贊成", "附條件反對", "反對"]);
type Stance = z.infer<typeof stanceSchema>;

const analysisSchema = z.object({
  stance: stanceSchema.describe("對命題的立場"),
  confidence: z.number().int().min(0).max(100).describe("信心百分比 0-100"),
  headline: z.string().describe("一句話結論，30 字以內"),
  analysis: z
    .string()
    .describe("完整分析，200-350 字，依你的人格價值觀展開，不要條列"),
  keyPoints: z.array(z.string()).min(2).max(4).describe("關鍵論點，每點一句話"),
  blindSpot: z
    .string()
    .describe("你自認這個判斷最大的盲點或不確定性，一句話"),
  conditions: z
    .array(z.string())
    .max(4)
    .describe("附條件立場時的條件；無條件立場時給空陣列"),
});
type Analysis = z.infer<typeof analysisSchema>;

const debateSchema = z.object({
  rebuttals: z
    .array(
      z.object({
        target: z.enum(PERSONA_IDS).describe("被反駁的人格 id"),
        point: z
          .string()
          .describe("指出對方假設的問題或反駁其最弱論點，60-120 字"),
      }),
    )
    .length(2)
    .describe("對另外兩位人格各一條反駁"),
  response: z
    .string()
    .describe("回應其他人格可能對你的批評，並說明你是否修正立場，100-200 字"),
  revisedStance: stanceSchema.describe("辯論後的最終立場"),
  revisedConfidence: z.number().int().min(0).max(100).describe("最終信心百分比"),
  stanceChanged: z.boolean().describe("立場方向是否因辯論而改變"),
  changeReason: z
    .string()
    .describe("改變或堅持立場的理由，一句話"),
  conditions: z
    .array(z.string())
    .max(4)
    .describe("最終立場附帶的條件；無條件時給空陣列"),
  finalStatement: z.string().describe("最終陳述，一句話，30 字以內"),
});
type Debate = z.infer<typeof debateSchema>;

const verdictSchema = z.object({
  title: z.string().describe("裁決標題，例如「附條件通過」，12 字以內"),
  summary: z
    .string()
    .describe("綜合三方辯論後的裁決說明，150-250 字，說清楚為什麼是這個結果"),
  conditions: z
    .array(z.string())
    .max(5)
    .describe("合併多數方提出的條件，去重後列出；無條件時給空陣列"),
  dissent: z
    .string()
    .describe("少數方反對意見的摘要，一到兩句話；全體一致時說明無異議"),
  nextStep: z.string().describe("給提問者的一個具體下一步建議，一句話"),
});
type Verdict = z.infer<typeof verdictSchema>;

const personaResultSchema = z.object({
  persona: z.enum(PERSONA_IDS),
  analysis: analysisSchema.nullable(),
  debate: debateSchema.nullable(),
});

const deliberationSchema = z.object({
  id: z.number(),
  question: z.string(),
  context: z.string().nullable(),
  status: z.enum(["analyzing", "round1", "round2", "done", "failed"]),
  personas: z.array(personaResultSchema),
  tally: z
    .object({
      approve: z.number(),
      reject: z.number(),
      conditional: z.number(),
      outcome: z.enum(["贊成", "附條件贊成", "附條件反對", "反對"]),
    })
    .nullable(),
  verdict: verdictSchema.nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
});
type Deliberation = z.infer<typeof deliberationSchema>;

type Row = typeof schema.deliberations.$inferSelect;

function parseJson<T>(text: string | null): T | null {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}

function sideOf(stance: Stance): "approve" | "reject" {
  return stance === "贊成" || stance === "附條件贊成" ? "approve" : "reject";
}

function tallyOf(debates: Record<PersonaId, Debate>) {
  let approve = 0;
  let reject = 0;
  let conditional = 0;
  for (const id of PERSONA_IDS) {
    const d = debates[id];
    if (sideOf(d.revisedStance) === "approve") approve += 1;
    else reject += 1;
    if (d.revisedStance.startsWith("附條件")) conditional += 1;
  }
  const majorityApprove = approve > reject;
  const majorityConditional = PERSONA_IDS.some((id) => {
    const d = debates[id];
    return (
      sideOf(d.revisedStance) === (majorityApprove ? "approve" : "reject") &&
      (d.revisedStance.startsWith("附條件") || d.conditions.length > 0)
    );
  });
  const outcome: Stance = majorityApprove
    ? majorityConditional
      ? "附條件贊成"
      : "贊成"
    : majorityConditional
      ? "附條件反對"
      : "反對";
  return { approve, reject, conditional, outcome };
}

function toDeliberation(row: Row): Deliberation {
  const round1 = parseJson<Record<PersonaId, Analysis>>(row.round1);
  const round2 = parseJson<Record<PersonaId, Debate>>(row.round2);
  const verdict = parseJson<Verdict>(row.verdict);
  return {
    id: row.id,
    question: row.question,
    context: row.context,
    status: row.status,
    personas: PERSONA_IDS.map((id) => ({
      persona: id,
      analysis: round1?.[id] ?? null,
      debate: round2?.[id] ?? null,
    })),
    tally: round2 ? tallyOf(round2) : null,
    verdict,
    error: row.error,
    createdAt: row.createdAt.toISOString(),
  };
}

async function loadRow(ctx: Ctx, id: number): Promise<Row> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.deliberations)
    .where(eq(schema.deliberations.id, id))
    .limit(1);
  if (!row) throw new Error("找不到這次審議紀錄");
  return row;
}

async function saveStage(
  ctx: Ctx,
  id: number,
  patch: Partial<{
    status: Row["status"];
    round1: string;
    round2: string;
    verdict: string;
    error: string | null;
  }>,
): Promise<Row> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .update(schema.deliberations)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(schema.deliberations.id, id))
    .returning();
  if (!row) throw new Error("找不到這次審議紀錄");
  ctx.invalidateQueries();
  return row;
}

const LANGUAGE_RULE =
  "全程使用繁體中文（台灣用語）。把問題視為一個待裁決的命題：贊成代表支持命題成立或採取該行動，反對代表不支持。";

async function runRound1(
  ctx: Ctx,
  question: string,
  context: string | null,
): Promise<Record<PersonaId, Analysis>> {
  const entries = await Promise.all(
    PERSONA_IDS.map(async (id) => {
      const persona = PERSONAS[id];
      const prompt = [
        `【待裁決命題】${question}`,
        context ? `【背景】${context}` : "",
        "這是第一輪隔離分析：你不知道其他人格怎麼想，也不要猜測或提及他們。",
        "只依你自己的價值觀獨立判斷，給出立場、信心、分析與關鍵論點。",
        LANGUAGE_RULE,
      ]
        .filter(Boolean)
        .join("\n");
      const analysis = await ctx.inference.complete(prompt, {
        schema: analysisSchema,
        system: persona.system,
        timeout_secs: 90,
      });
      return [id, analysis] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<PersonaId, Analysis>;
}

function describeAnalysis(id: PersonaId, a: Analysis): string {
  const p = PERSONAS[id];
  return [
    `【${p.code}（${p.role}）】立場：${a.stance}（信心 ${a.confidence}%）`,
    `結論：${a.headline}`,
    `分析：${a.analysis}`,
    `關鍵論點：${a.keyPoints.join("；")}`,
    `自認盲點：${a.blindSpot}`,
    a.conditions.length ? `條件：${a.conditions.join("；")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

async function runRound2(
  ctx: Ctx,
  question: string,
  context: string | null,
  round1: Record<PersonaId, Analysis>,
): Promise<Record<PersonaId, Debate>> {
  const entries = await Promise.all(
    PERSONA_IDS.map(async (id) => {
      const persona = PERSONAS[id];
      const others = PERSONA_IDS.filter((o) => o !== id);
      const prompt = [
        `【待裁決命題】${question}`,
        context ? `【背景】${context}` : "",
        "這是第二輪辯論交鋒。三位人格的第一輪分析如下：",
        ...PERSONA_IDS.map((o) => describeAnalysis(o, round1[o])),
        `你是 ${persona.code}（${persona.role}）。請完成辯論：`,
        `1. 分別反駁 ${others.map((o) => PERSONAS[o].code).join(" 與 ")}：指出對方假設的問題，攻擊其最弱的論點，不要客套。`,
        "2. 回應他們最可能對你的批評；如果對方說得有道理，誠實修正你的立場或信心，不要為了面子硬撐。",
        "3. 給出辯論後的最終立場、信心與附帶條件。",
        LANGUAGE_RULE,
      ]
        .filter(Boolean)
        .join("\n\n");
      const debate = await ctx.inference.complete(prompt, {
        schema: debateSchema,
        system: persona.system,
        timeout_secs: 90,
      });
      return [id, debate] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<PersonaId, Debate>;
}

async function runVerdict(
  ctx: Ctx,
  question: string,
  context: string | null,
  round1: Record<PersonaId, Analysis>,
  round2: Record<PersonaId, Debate>,
): Promise<Verdict> {
  const tally = tallyOf(round2);
  const lines = PERSONA_IDS.map((id) => {
    const p = PERSONAS[id];
    const d = round2[id];
    return [
      `【${p.code}（${p.role}）】第一輪 ${round1[id].stance} → 最終 ${d.revisedStance}（信心 ${d.revisedConfidence}%）`,
      `最終陳述：${d.finalStatement}`,
      `理由：${d.changeReason}`,
      d.conditions.length ? `條件：${d.conditions.join("；")}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  });
  const prompt = [
    `【待裁決命題】${question}`,
    context ? `【背景】${context}` : "",
    `三賢人辯論後的投票結果：贊成 ${tally.approve} 票、反對 ${tally.reject} 票，裁決方向為「${tally.outcome}」。`,
    ...lines,
    "你是 MAGI 系統的裁決彙總模組。依多數決結果寫出最終裁決：標題、綜合說明、合併多數方的條件、少數方異議摘要，以及一個具體下一步。不要改變投票方向。",
    LANGUAGE_RULE,
  ]
    .filter(Boolean)
    .join("\n\n");
  return ctx.inference.complete(prompt, {
    schema: verdictSchema,
    system:
      "你是 MAGI 三賢人系統的裁決彙總模組，語氣莊重、精確，像作戰終端輸出的正式裁決，不偏袒任何人格。",
    timeout_secs: 90,
  });
}

export const Actions = {
  listDeliberations: defineAction({
    description: "Lists past MAGI deliberations, newest first, with their verdict outcome.",
    request: z.object({
      limit: z.number().int().positive().max(100).default(30),
    }),
    response: z.object({
      items: z.array(
        z.object({
          id: z.number(),
          question: z.string(),
          status: z.enum(["analyzing", "round1", "round2", "done", "failed"]),
          outcome: stanceSchema.nullable(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.deliberations)
        .orderBy(desc(schema.deliberations.id))
        .limit(args.limit);
      return {
        items: rows.map((row) => {
          const d = toDeliberation(row);
          return {
            id: row.id,
            question: row.question,
            status: row.status,
            outcome: d.tally?.outcome ?? null,
            createdAt: row.createdAt.toISOString(),
          };
        }),
      };
    },
  }),

  getDeliberation: defineAction({
    description: "Returns one full MAGI deliberation with all persona analyses, debate and verdict.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ deliberation: deliberationSchema }),
    async handler(ctx, args) {
      const row = await loadRow(ctx, args.id);
      return { deliberation: toDeliberation(row) };
    },
  }),

  startDeliberation: defineAction({
    description:
      "Starts a MAGI deliberation: the three personas analyze the question in isolation (round 1).",
    request: z.object({
      question: z.string().trim().min(1, "請輸入要裁決的問題").max(500),
      context: z.string().trim().max(1000).optional(),
    }),
    response: z.object({ deliberation: deliberationSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const context = args.context?.trim() ? args.context.trim() : null;
      const [inserted] = await db
        .insert(schema.deliberations)
        .values({ question: args.question, context, status: "analyzing" })
        .returning();
      if (!inserted) throw new Error("無法建立審議紀錄");
      try {
        const round1 = await runRound1(ctx, args.question, context);
        const row = await saveStage(ctx, inserted.id, {
          status: "round1",
          round1: JSON.stringify(round1),
          error: null,
        });
        return { deliberation: toDeliberation(row) };
      } catch (e) {
        const message = e instanceof Error ? e.message : "分析失敗";
        const row = await saveStage(ctx, inserted.id, {
          status: "failed",
          error: message,
        });
        return { deliberation: toDeliberation(row) };
      }
    },
  }),

  runDebate: defineAction({
    description:
      "Runs round 2 of a MAGI deliberation: personas rebut each other and revise their stances.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ deliberation: deliberationSchema }),
    async handler(ctx, args) {
      const row = await loadRow(ctx, args.id);
      const round1 = parseJson<Record<PersonaId, Analysis>>(row.round1);
      if (!round1) throw new Error("第一輪分析尚未完成");
      try {
        const round2 = await runRound2(ctx, row.question, row.context, round1);
        const saved = await saveStage(ctx, args.id, {
          status: "round2",
          round2: JSON.stringify(round2),
          error: null,
        });
        return { deliberation: toDeliberation(saved) };
      } catch (e) {
        const message = e instanceof Error ? e.message : "辯論失敗";
        const saved = await saveStage(ctx, args.id, { error: message });
        return { deliberation: toDeliberation(saved) };
      }
    },
  }),

  runVerdict: defineAction({
    description:
      "Runs the final MAGI vote tally and verdict synthesis for a deliberation.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ deliberation: deliberationSchema }),
    async handler(ctx, args) {
      const row = await loadRow(ctx, args.id);
      const round1 = parseJson<Record<PersonaId, Analysis>>(row.round1);
      const round2 = parseJson<Record<PersonaId, Debate>>(row.round2);
      if (!round1 || !round2) throw new Error("辯論尚未完成");
      try {
        const verdict = await runVerdict(
          ctx,
          row.question,
          row.context,
          round1,
          round2,
        );
        const saved = await saveStage(ctx, args.id, {
          status: "done",
          verdict: JSON.stringify(verdict),
          error: null,
        });
        return { deliberation: toDeliberation(saved) };
      } catch (e) {
        const message = e instanceof Error ? e.message : "裁決失敗";
        const saved = await saveStage(ctx, args.id, { error: message });
        return { deliberation: toDeliberation(saved) };
      }
    },
  }),

  deleteDeliberation: defineAction({
    description: "Deletes one MAGI deliberation from history.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.deliberations)
        .where(eq(schema.deliberations.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
