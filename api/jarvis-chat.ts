// Self-contained Vercel Serverless Function for optional hosted Gemini/OpenAI neural calls

export async function POST(request: Request): Promise<Response> {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      systemPrompt?: string
      messages?: Array<{ role: 'user' | 'assistant'; text: string }>
      prompt?: string
    }

    const prompt = String(body.prompt ?? '').trim()
    if (!prompt) {
      return Response.json({ ok: false, error: 'Missing prompt' }, { status: 400 })
    }

    const systemPrompt = String(body.systemPrompt ?? 'You are J.A.R.V.I.S., a concise AI chief-of-staff.')
    const history = Array.isArray(body.messages) ? body.messages.slice(-8) : []

    const geminiKey = process.env.GEMINI_API_KEY?.trim()
    if (geminiKey) {
      const configured = process.env.GEMINI_MODEL?.trim()
      const geminiModels = configured ? [configured, 'gemini-3.8-flash'] : ['gemini-3.8-flash', 'gemini-2.5-flash']
      const contents = [
        ...history.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.text }],
        })),
        { role: 'user', parts: [{ text: prompt }] },
      ]

      for (const model of geminiModels) {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: { temperature: 0.65, maxOutputTokens: 700 },
            }),
          }
        )

        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
          }
          const reply = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim()
          if (reply) {
            return Response.json({ ok: true, reply, provider: `Gemini (${model})` })
          }
        }
      }
    }

    const openaiKey = process.env.OPENAI_API_KEY?.trim()
    if (openaiKey) {
      const model = process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini'
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.map((m) => ({ role: m.role, content: m.text })),
            { role: 'user', content: prompt },
          ],
        }),
      })

      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>
        }
        const reply = json.choices?.[0]?.message?.content?.trim()
        if (reply) {
          return Response.json({ ok: true, reply, provider: `OpenAI (${model})` })
        }
      }
    }

    const groqKey = process.env.GROQ_API_KEY?.trim()
    if (groqKey) {
      const model = process.env.GROQ_MODEL?.trim() || 'llama-3.3-70b-versatile'
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.map((m) => ({ role: m.role, content: m.text })),
            { role: 'user', content: prompt },
          ],
        }),
      })

      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>
        }
        const reply = json.choices?.[0]?.message?.content?.trim()
        if (reply) {
          return Response.json({ ok: true, reply, provider: `Groq (${model})` })
        }
      }
    }

    const openrouterKey = process.env.OPENROUTER_API_KEY?.trim()
    if (openrouterKey) {
      const model = process.env.OPENROUTER_MODEL?.trim() || 'meta-llama/llama-3.3-70b-instruct:free'
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openrouterKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            ...history.map((m) => ({ role: m.role, content: m.text })),
            { role: 'user', content: prompt },
          ],
        }),
      })

      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>
        }
        const reply = json.choices?.[0]?.message?.content?.trim()
        if (reply) {
          return Response.json({ ok: true, reply, provider: `OpenRouter (${model})` })
        }
      }
    }

    return Response.json({ ok: false, configured: false }, { status: 200 })
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Server chat error' },
      { status: 500 }
    )
  }
}
