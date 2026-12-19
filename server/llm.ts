import { GoogleGenAI } from '@google/genai';
import type { RecalledMemory } from './hindsight.ts';

export interface ProcessedAttachment {
  name: string;
  mimeType: string;
  size: number;
  kind: string;
  extractedText?: string;
  base64Data?: string;
}

export interface ReturningContextInfo {
  matchedCustomerName?: string;
  matchedCustomerCode?: string;
  matchedCustomerDevice?: string;
  matchedCustomerPlan?: string;
  lastConversationTitle: string;
  lastConversationTopic: string;
  lastConversationStatus: string;
  lastConversationSnippet?: string;
  firstUserMessageSnippet?: string;
  identifiedFromMessage?: boolean;
  isLookupQuery?: boolean;
  sameNameMatches?: Array<{
    name: string;
    customerCode: string;
    recentChatTitles: string[];
  }>;
}

export interface ChatTurnInput {
  customerName: string;
  customerDevice: string;
  customerPlan: string;
  userMessage: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  memories: RecalledMemory[];
  attachments: ProcessedAttachment[];
  language?: string;
  returningContext?: ReturningContextInfo | null;
}

export interface ExtractedMemoryFact {
  content: string;
  category: string;
}

export interface ChatTurnOutput {
  reply: string;
  provider: string;
  model: string;
  memoryFacts: ExtractedMemoryFact[];
}

const SYSTEM_PROMPT = `You are SupportMemory, a fast, warm, and genuinely helpful AI customer support assistant.
Follow these strict rules:
1. Understand the customer's exact intent and question carefully. Answer directly, naturally, and immediately—just like a sharp human support specialist.
2. Match response length to the question:
   - For greetings, clarifying questions, confirmations ("please remember this"), or memory recall questions, reply concisely in 1 to 3 clear sentences.
   - Use short numbered steps (1., 2., 3.) ONLY when the user specifically needs step-by-step troubleshooting instructions. Do not dump long generic checklists on the first message if one quick clarifying question helps more.
3. Use only verified information the customer shared, uploaded attachments, conversation history, and the numbered Retrieved Memories below. Never invent past history or claim you did actions you didn't perform.
4. When a Retrieved Memory matches their question, answer using that exact remembered detail directly and naturally (you can mention [1] when helpful, or state the exact remembered fix cleanly).
5. If a "Returning Customer Context" block is present, welcome the customer back by name, directly answer their current message using any recalled memory, and politely ask whether they want to continue with their previous issue or start a new topic.
6. If attachments (screenshots, images, CSV, PDF, HTML, PPT, ZIP, logs) are included, inspect and directly reference their actual contents.`;

function resolveExternalLlmConfig(): { url: string; model: string; provider: string; key: string } | null {
  const key = (process.env.LLM_API_KEY || '').trim();
  if (!key) return null;
  const overrideModel = (process.env.LLM_MODEL || '').trim();
  if (key.startsWith('xai-')) {
    return {
      key,
      provider: 'xAI Grok',
      url: 'https://api.x.ai/v1/chat/completions',
      model: overrideModel || 'grok-4.7',
    };
  }
  return {
    key,
    provider: 'Groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: overrideModel || 'openai/gpt-oss-120b',
  };
}

export function getActiveLlmStatus() {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const ext = resolveExternalLlmConfig();
  if (geminiKey) {
    const model = (process.env.LLM_MODEL || '').trim().startsWith('gemini')
      ? (process.env.LLM_MODEL || '').trim()
      : 'gemini-3.5-flash-lite';
    return {
      configured: true,
      provider: ext ? `${ext.provider} + Gemini` : 'Gemini AI',
      model: ext ? ext.model : model,
    };
  }
  if (ext) {
    return {
      configured: true,
      provider: ext.provider,
      model: ext.model,
    };
  }
  return {
    configured: false,
    provider: 'Not Configured',
    model: 'None',
  };
}

function buildPrompts(input: ChatTurnInput) {
  const memoryBlock =
    input.memories.length > 0
      ? input.memories.map((m, idx) => `[${idx + 1}] (${m.category}) ${m.content}`).join('\n')
      : 'None.';

  const sameNameList =
    input.returningContext?.sameNameMatches && input.returningContext.sameNameMatches.length > 0
      ? `\n- Matching Profiles in Database (${input.returningContext.sameNameMatches.length}): ${input.returningContext.sameNameMatches
          .map(
            (m) =>
              `${m.name} (${m.customerCode}${
                m.recentChatTitles.length > 0 ? `, recent chats: ${m.recentChatTitles.join('; ')}` : ''
              })`
          )
          .join(' | ')}`
      : '';

  const matchedSubject = input.returningContext?.matchedCustomerName || input.customerName;
  const returningBlock = input.returningContext
    ? input.returningContext.isLookupQuery && !input.returningContext.matchedCustomerName && (!input.returningContext.sameNameMatches || input.returningContext.sameNameMatches.length === 0)
      ? `\nName Lookup Context:
- No existing customer profile or past conversation matching the name asked by the user was found in the database.
- Instruction: Politely let the user know you do not have a saved profile or past conversation under that name yet, and offer to help them in this fresh chat.`
      : `\nReturning Customer / Name Lookup Context:
- Recognized Customer: ${matchedSubject}${
          input.returningContext.matchedCustomerCode ? ` (${input.returningContext.matchedCustomerCode})` : ''
        }${
          input.returningContext.matchedCustomerPlan || input.returningContext.matchedCustomerDevice
            ? ` | Plan: ${input.returningContext.matchedCustomerPlan || 'Standard'}, Device: ${input.returningContext.matchedCustomerDevice || 'Web Browser'}`
            : ''
        }${input.returningContext.identifiedFromMessage ? ' (matched from message)' : ''}${
          input.returningContext.isLookupQuery ? ' (user asked who this person is / whether you remember them)' : ''
        }${sameNameList}${
          input.returningContext.lastConversationTitle
            ? `\n- Previous Conversation: "${input.returningContext.lastConversationTitle}" (Topic: ${input.returningContext.lastConversationTopic}, Status: ${input.returningContext.lastConversationStatus})`
            : ''
        }${
          input.returningContext.firstUserMessageSnippet
            ? `\n- Customer Said Earlier: "${input.returningContext.firstUserMessageSnippet.slice(0, 180)}"`
            : ''
        }${
          input.returningContext.lastConversationSnippet
            ? `\n- Previous Assistant Reply: "${input.returningContext.lastConversationSnippet.slice(0, 180)}"`
            : ''
        }
- Instruction: ${
          input.returningContext.isLookupQuery
            ? `Confirm clearly that you remember ${matchedSubject}, summarize what you remember from the Retrieved Memories and Previous Conversation details above, and explicitly ask: "Should I link that previous chat to this one, or keep this chat fresh?"`
            : `Clearly tell the user about the existing profile/recent chats found above and ask whether they would like to link that previous chat to this one or keep this chat fresh.`
        }`
    : '';

  const attachmentTextSummary = input.attachments
    .map((a) => {
      if (a.extractedText) {
        return `Attached file "${a.name}" (${a.mimeType}, ${Math.round(a.size / 1024)} KB):\n${a.extractedText.slice(0, 3500)}`;
      }
      return `Attached file "${a.name}" (${a.mimeType}, ${Math.round(a.size / 1024)} KB).`;
    })
    .join('\n\n');

  const fullSystemPrompt = `${SYSTEM_PROMPT}

Customer Profile:
- Name: ${input.customerName}
- Plan: ${input.customerPlan}
- Device/Environment: ${input.customerDevice}
- Preferred Language: ${input.language || 'English'}
${returningBlock}

Retrieved Memories:
${memoryBlock}`;

  const userContent = attachmentTextSummary
    ? `${input.userMessage}\n\n[Attachments]\n${attachmentTextSummary}`
    : input.userMessage;

  const hasImageAttachment = input.attachments.some(
    (a) => a.base64Data && a.mimeType.startsWith('image/')
  );

  return { fullSystemPrompt, userContent, hasImageAttachment };
}

function buildGeminiInteractionInput(
  input: ChatTurnInput,
  userContent: string,
  hasImageAttachment: boolean
) {
  const historyText =
    input.history.length > 0
      ? `Recent conversation history:\n${input.history
          .slice(-10)
          .map((h) => `${h.role === 'assistant' ? 'SupportMemory' : input.customerName}: ${h.content}`)
          .join('\n')}\n\nCurrent customer message:\n`
      : '';

  const fullUserPrompt = `${historyText}${userContent}`;

  if (!hasImageAttachment) {
    return fullUserPrompt;
  }

  const blocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; mime_type: string; data: string }
  > = [];
  for (const att of input.attachments) {
    if (att.base64Data && att.mimeType.startsWith('image/')) {
      blocks.push({
        type: 'image',
        mime_type: att.mimeType,
        data: att.base64Data,
      });
    }
  }
  blocks.push({ type: 'text', text: fullUserPrompt });
  return blocks;
}

export async function generateSupportReply(input: ChatTurnInput): Promise<ChatTurnOutput> {
  const { fullSystemPrompt, userContent, hasImageAttachment } = buildPrompts(input);
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const ext = resolveExternalLlmConfig();

  if (ext && !hasImageAttachment) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(ext.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ext.key}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: ext.model,
          messages: [
            { role: 'system', content: fullSystemPrompt },
            ...input.history.slice(-14),
            { role: 'user', content: userContent },
          ],
          temperature: 0.4,
        }),
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const reply = data.choices?.[0]?.message?.content?.trim();
        if (reply) {
          return {
            reply,
            provider: ext.provider,
            model: ext.model,
            memoryFacts: extractMemoryFacts(input.customerName, input.userMessage, reply),
          };
        }
      }
    } catch (err) {
      console.warn('[LLM] External provider fallback to Gemini:', err instanceof Error ? err.message : err);
    }
  }

  if (geminiKey) {
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const preferredModel = (process.env.LLM_MODEL || '').trim().startsWith('gemini')
      ? (process.env.LLM_MODEL || '').trim()
      : 'gemini-3.5-flash-lite';

    const interactionInput = buildGeminiInteractionInput(input, userContent, hasImageAttachment);
    const modelsToTry = preferredModel === 'gemini-3.5-flash-lite'
      ? ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']
      : [preferredModel, 'gemini-3.5-flash-lite'];

    let reply = '';
    let usedModel = preferredModel;
    let lastErr: unknown = null;

    for (const model of modelsToTry) {
      try {
        const thinkingLevel = model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low';
        const interaction = await ai.interactions.create({
          model,
          input: interactionInput,
          system_instruction: fullSystemPrompt,
          generation_config: { thinking_level: thinkingLevel },
          store: false,
        });
        reply = interaction.output_text?.trim() || '';
        usedModel = model;
        if (reply) break;
      } catch (err) {
        lastErr = err;
        console.warn(`[LLM] ${model} failed, trying fallback:`, err instanceof Error ? err.message : err);
      }
    }

    if (!reply && lastErr) {
      throw lastErr;
    }

    const finalReply =
      reply ||
      'I received your message. Could you share one more detail so I can help you resolve this?';

    return {
      reply: finalReply,
      provider: 'Gemini AI',
      model: usedModel,
      memoryFacts: extractMemoryFacts(input.customerName, input.userMessage, finalReply),
    };
  }

  const fallbackReply = buildLocalSmartReply(input);
  return {
    reply: fallbackReply,
    provider: 'Local Assistant',
    model: 'rule-based',
    memoryFacts: extractMemoryFacts(input.customerName, input.userMessage, fallbackReply),
  };
}

export async function streamSupportReply(
  input: ChatTurnInput,
  onDelta: (chunk: string) => void
): Promise<ChatTurnOutput> {
  const { fullSystemPrompt, userContent, hasImageAttachment } = buildPrompts(input);
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const ext = resolveExternalLlmConfig();

  // 1. Optional Groq / xAI streaming
  if (ext && !hasImageAttachment) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const res = await fetch(ext.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ext.key}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: ext.model,
          stream: true,
          messages: [
            { role: 'system', content: fullSystemPrompt },
            ...input.history.slice(-14),
            { role: 'user', content: userContent },
          ],
          temperature: 0.4,
        }),
      });
      clearTimeout(timeout);

      if (res.ok && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let fullText = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === '[DONE]') break;
            try {
              const parsed = JSON.parse(payload) as {
                choices?: Array<{ delta?: { content?: string } }>;
              };
              const piece = parsed.choices?.[0]?.delta?.content;
              if (piece) {
                fullText += piece;
                onDelta(piece);
              }
            } catch {
              // ignore malformed partial chunk
            }
          }
        }

        if (fullText.trim()) {
          return {
            reply: fullText.trim(),
            provider: ext.provider,
            model: ext.model,
            memoryFacts: extractMemoryFacts(input.customerName, input.userMessage, fullText.trim()),
          };
        }
      }
    } catch (err) {
      console.warn('[LLM Stream] External provider fallback to Gemini:', err instanceof Error ? err.message : err);
    }
  }

  // 2. Gemini Interactions API SSE Streaming (fast gemini-3.5-flash-lite with fallback)
  if (geminiKey) {
    const ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const preferredModel = (process.env.LLM_MODEL || '').trim().startsWith('gemini')
      ? (process.env.LLM_MODEL || '').trim()
      : 'gemini-3.5-flash-lite';

    const interactionInput = buildGeminiInteractionInput(input, userContent, hasImageAttachment);
    const modelsToTry = preferredModel === 'gemini-3.5-flash-lite'
      ? ['gemini-3.5-flash-lite', 'gemini-4-hydrogen']
      : [preferredModel, 'gemini-3.5-flash-lite'];

    let fullText = '';
    let usedModel = preferredModel;
    let lastErr: unknown = null;

    for (const model of modelsToTry) {
      try {
        const thinkingLevel = model === 'gemini-3.5-flash-lite' ? 'minimal' : 'low';
        const stream = await ai.interactions.create({
          model,
          input: interactionInput,
          system_instruction: fullSystemPrompt,
          generation_config: { thinking_level: thinkingLevel },
          stream: true,
          store: false,
        });

        for await (const event of stream) {
          if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
            fullText += event.delta.text;
            onDelta(event.delta.text);
          }
        }
        usedModel = model;
        if (fullText.trim()) break;
      } catch (err) {
        lastErr = err;
        console.warn(`[LLM Stream] ${model} failed:`, err instanceof Error ? err.message : err);
        if (fullText.trim()) break;
      }
    }

    if (!fullText.trim() && lastErr) {
      throw lastErr;
    }

    const reply =
      fullText.trim() ||
      'I received your message. Could you share one more detail so I can help you resolve this?';
    if (!fullText.trim()) {
      onDelta(reply);
    }

    return {
      reply,
      provider: 'Gemini AI',
      model: usedModel,
      memoryFacts: extractMemoryFacts(input.customerName, input.userMessage, reply),
    };
  }

  // 3. Offline local fallback
  const fallbackReply = buildLocalSmartReply(input);
  onDelta(fallbackReply);
  return {
    reply: fallbackReply,
    provider: 'Local Assistant',
    model: 'rule-based',
    memoryFacts: extractMemoryFacts(input.customerName, input.userMessage, fallbackReply),
  };
}

function buildLocalSmartReply(input: ChatTurnInput): string {
  if (input.returningContext) {
    const subject = input.returningContext.matchedCustomerName || input.customerName;
    if (
      input.returningContext.isLookupQuery &&
      !input.returningContext.matchedCustomerName &&
      (!input.returningContext.sameNameMatches || input.returningContext.sameNameMatches.length === 0)
    ) {
      return `I don't have a saved profile or past conversation for that name yet. Would you like to share more details here in this fresh chat?`;
    }
    const memSummary =
      input.memories.length > 0 ? ` Here is what I remember [1]: ${input.memories[0].content}` : '';
    const prevChatPart = input.returningContext.lastConversationTitle
      ? ` Their previous chat was "${input.returningContext.lastConversationTitle}".`
      : '';
    if (input.returningContext.isLookupQuery) {
      return `Yes, I remember ${subject}!${memSummary}${prevChatPart} Should I link that previous chat to this one, or keep this chat fresh?`;
    }
    return `Welcome back, ${subject}!${prevChatPart}${memSummary} Should I link that previous chat to this one, or keep this chat fresh?`;
  }

  const greeting =
    input.customerName && input.customerName !== 'New Customer' ? `Hello ${input.customerName}! ` : 'Hello! ';

  if (input.memories.length > 0) {
    return `${greeting}Based on your past support memory [1] (${input.memories[0].content}), let's address "${input.userMessage.slice(0, 90)}". Would you like to continue with your previous context or start a new topic?`;
  }

  const trimmed = input.userMessage.trim();
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)[.!?\s]*$/i.test(trimmed)) {
    return `${greeting}How can I help you today?`;
  }
  return `${greeting}I've noted your request about "${trimmed.slice(0, 90)}". Could you share a bit more detail—such as your device, browser, or any error message—so I can help you resolve it right away?`;
}

export function extractMemoryFacts(
  customerName: string,
  userMessage: string,
  reply: string
): ExtractedMemoryFact[] {
  const cleaned = userMessage
    .replace(/\s+/g, ' ')
    .replace(/\bplease remember (this|that|it)(\s+solution)?(\s+for future support|\s+for next time)?[.!]*/gi, '')
    .replace(/\bplease help me troubleshoot( this issue)?[.!]*/gi, '')
    .trim();
  if (!cleaned) return [];

  const facts: ExtractedMemoryFact[] = [];
  const lower = cleaned.toLowerCase();

  // Skip pure greetings or pure memory-recall questions so memory stays crisp
  const isPureGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you|ok|okay|yes|no)[.!?\s]*$/i.test(
    cleaned
  );
  const isPureRecallQuery =
    /^(do you remember|what did i|what was my|what solution worked|can you recall|tell me what you remember)/i.test(
      lower
    ) && !/(fixed|solved|resolved|using|issue is|problem is)/i.test(lower);
  const isNameLookupQuery =
    /\b(is there any|is there anyone|anyone named|anyone called|any other(?:\s+one)?\s+with(?:\s+the)?\s+same\s+name|anyone with(?:\s+the)?\s+same\s+name|same name|who\s+is|who's|whos|do you remember|did you remember|can you recall|do you know|tell me about)\b/i.test(
      lower
    ) && !/(fixed|solved|resolved|crashing|error|issue|problem|vpn|billing|password)/i.test(lower);

  if (isPureGreeting || isPureRecallQuery || isNameLookupQuery) {
    return [];
  }

  const displaySubject =
    customerName && customerName !== 'New Customer' ? customerName : 'Customer';

  // Detect resolution / solution shared by the customer
  if (/(was fixed|fixed after|it worked|worked|fixed it|resolved|issue is gone|solved|problem solved)/i.test(lower)) {
    const cleanResolution = cleaned
      .replace(/\bmy\b/gi, 'their')
      .replace(/\bi\b/g, displaySubject);
    facts.push({
      content: `${displaySubject}: ${cleanResolution.slice(0, 200)}`,
      category: 'Support Resolutions',
    });
  }

  // Detect user environment/device or preference shared
  const deviceMatch = cleaned.match(
    /(?:i am using|i'm using|i use|using|on my|device is|running|prefer|language is)\s+(?:a|an)?\s*([^.,;!\n]{3,60})/i
  );
  if (deviceMatch) {
    facts.push({
      content: `${displaySubject} uses ${deviceMatch[1].trim()}.`,
      category: 'User Preferences',
    });
  }

  // Strip intro/device sentences to isolate the core issue/question if possible
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length > 4 &&
        !/^(hi|hello|hey)[,\s]+(my name is|i am|i'm)/i.test(s) &&
        !/^my name is\s+/i.test(s) &&
        !/^(i am using|i'm using|i use)\s+/i.test(s)
    );

  const coreIssue = (sentences.join(' ').trim() || cleaned).slice(0, 200);
  const primaryCategory = inferMemoryCategory(cleaned, reply);

  if (primaryCategory !== 'Support Resolutions' || facts.length === 0) {
    const formattedIssue = coreIssue
      .replace(/\bMy\b/g, `${displaySubject}'s`)
      .replace(/\bmy\b/g, 'their');
    facts.push({
      content: formattedIssue.startsWith(displaySubject)
        ? formattedIssue
        : `${displaySubject}: ${formattedIssue}`,
      category: primaryCategory,
    });
  }

  // Deduplicate by content
  const seen = new Set<string>();
  return facts.filter((f) => {
    const k = f.content.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function inferMemoryCategory(userMessage: string, reply: string): string {
  const combined = `${userMessage} ${reply}`.toLowerCase();
  if (/(it worked|fixed it|resolved|solved|clearing cache|restarted)/.test(combined)) {
    return 'Support Resolutions';
  }
  if (/(prefer|always use|windows|mac|linux|chrome|safari|firefox|language|timezone)/.test(combined)) {
    return 'User Preferences';
  }
  if (/(policy|refund|sla|gst|billing|invoice|warranty)/.test(combined)) {
    return 'Company Policies';
  }
  return 'Past Conversations';
}
