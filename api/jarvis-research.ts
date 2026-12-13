// Self-contained Vercel Serverless Function for trusted multi-source web research

export interface ResearchFinding {
  title: string
  snippet: string
  url: string
  source: string
}

function cleanSnippet(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

export async function GET(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url)
    const rawQuery = url.searchParams.get('q')?.trim() ?? ''
    if (!rawQuery) {
      return Response.json({ ok: false, error: 'Missing q parameter', findings: [] }, { status: 400 })
    }

    const findings: ResearchFinding[] = []

    const [wikiRes, ddgRes, arxivRes] = await Promise.allSettled([
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(rawQuery)}&srlimit=3&utf8=1&format=json`,
        { headers: { 'User-Agent': 'JARVIS-OS/2.0 (personal-assistant)' } }
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://api.duckduckgo.com/?q=${encodeURIComponent(rawQuery)}&format=json&no_html=1&skip_disambig=1`
      ).then((r) => (r.ok ? r.json() : null)),
      /\b(study|studies|research|paper|science|physics|biology|neuroscience|ai|machine learning|nutrition|exercise|hypertrophy)\b/i.test(
        rawQuery
      )
        ? fetch(
            `https://export.arxiv.org/api/query?search_query=all:${encodeURIComponent(rawQuery)}&start=0&max_results=2`
          ).then((r) => (r.ok ? r.text() : ''))
        : Promise.resolve(''),
    ])

    // 1. Wikipedia full-text search + top extract
    if (wikiRes.status === 'fulfilled' && wikiRes.value) {
      const searchHits = (
        wikiRes.value as {
          query?: { search?: Array<{ title: string; snippet: string }> }
        }
      ).query?.search

      if (searchHits && searchHits.length > 0) {
        const topTitle = searchHits[0].title
        try {
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`,
            { headers: { 'User-Agent': 'JARVIS-OS/2.0' } }
          )
          if (sumRes.ok) {
            const sumData = (await sumRes.json()) as {
              title?: string
              extract?: string
              content_urls?: { desktop?: { page?: string } }
            }
            if (sumData.extract) {
              findings.push({
                title: sumData.title || topTitle,
                snippet: sumData.extract.split(/(?<=[.!?])\s+/).slice(0, 4).join(' '),
                url:
                  sumData.content_urls?.desktop?.page ||
                  `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle.replace(/\s+/g, '_'))}`,
                source: 'Wikipedia',
              })
            }
          }
        } catch {
          // Use search snippet below
        }

        for (const hit of searchHits.slice(findings.length > 0 ? 1 : 0, 3)) {
          const clean = cleanSnippet(hit.snippet)
          if (clean) {
            findings.push({
              title: hit.title,
              snippet: clean,
              url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/\s+/g, '_'))}`,
              source: 'Wikipedia',
            })
          }
        }
      }
    }

    // 2. DuckDuckGo verified instant answer
    if (ddgRes.status === 'fulfilled' && ddgRes.value) {
      const ddg = ddgRes.value as {
        Heading?: string
        AbstractText?: string
        AbstractURL?: string
        AbstractSource?: string
      }
      if (ddg.AbstractText) {
        findings.unshift({
          title: ddg.Heading || rawQuery,
          snippet: ddg.AbstractText.split(/(?<=[.!?])\s+/).slice(0, 4).join(' '),
          url: ddg.AbstractURL || '',
          source: ddg.AbstractSource || 'Knowledge Graph',
        })
      }
    }

    // 3. ArXiv peer-reviewed abstracts for scientific/research topics
    if (arxivRes.status === 'fulfilled' && typeof arxivRes.value === 'string' && arxivRes.value) {
      const entries = arxivRes.value.match(/<entry>[\s\S]*?<\/entry>/g) ?? []
      for (const entry of entries.slice(0, 2)) {
        const title = cleanSnippet(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '')
        const summary = cleanSnippet(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? '')
        const idUrl = cleanSnippet(entry.match(/<id>([\s\S]*?)<\/id>/)?.[1] ?? '')
        if (title && summary) {
          findings.push({
            title,
            snippet: summary.split(/(?<=[.!?])\s+/).slice(0, 3).join(' '),
            url: idUrl,
            source: 'arXiv Research',
          })
        }
      }
    }

    return Response.json({
      ok: true,
      query: rawQuery,
      findings: findings.slice(0, 4),
    })
  } catch (err) {
    return Response.json(
      { ok: false, error: err instanceof Error ? err.message : 'Research lookup failed', findings: [] },
      { status: 500 }
    )
  }
}
