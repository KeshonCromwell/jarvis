export interface GeoPlace {
  name: string
  displayName: string
  lat: number
  lon: number
  country?: string
  admin1?: string
  timezone?: string
}

export interface WeatherTelemetry {
  locationLabel: string
  lat: number
  lon: number
  temperatureF: number
  feelsLikeF: number
  windMph: number
  humidity: number
  precipChance: number
  highF: number
  lowF: number
  condition: string
  isDay: boolean
  waveHeightFt?: number | null
  tideHint?: string | null
  updatedAt: string
}

export interface RouteResult {
  origin: GeoPlace
  destination: GeoPlace
  distanceMiles: number
  durationMinutes: number
  coordinates: Array<[number, number]> // [lat, lon]
  source: 'osrm' | 'great-circle'
}

const WMO_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  48: 'Freezing fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Light rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Light snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Rain showers',
  81: 'Heavy showers',
  82: 'Violent showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Severe thunderstorm',
}

export function describeWmoCode(code?: number): string {
  if (typeof code !== 'number') return 'Atmospheric nominal'
  return WMO_LABELS[code] ?? 'Variable conditions'
}

export async function geocodeLocation(
  query: string,
  biasNear?: { lat: number; lon: number } | null
): Promise<GeoPlace | null> {
  const clean = query.trim()
  if (!clean) return null

  try {
    const omRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=6&language=en&format=json`
    )
    if (omRes.ok) {
      const omData = (await omRes.json()) as {
        results?: Array<{
          name: string
          latitude: number
          longitude: number
          country?: string
          admin1?: string
          timezone?: string
        }>
      }
      const list = omData.results ?? []
      if (list.length > 0) {
        const picked = biasNear
          ? [...list].sort(
              (a, b) =>
                haversineMiles(biasNear.lat, biasNear.lon, a.latitude, a.longitude) -
                haversineMiles(biasNear.lat, biasNear.lon, b.latitude, b.longitude)
            )[0]
          : list[0]
        const parts = [picked.name, picked.admin1, picked.country].filter(Boolean)
        return {
          name: picked.name,
          displayName: parts.join(', '),
          lat: picked.latitude,
          lon: picked.longitude,
          country: picked.country,
          admin1: picked.admin1,
          timezone: picked.timezone,
        }
      }
    }
  } catch {
    // Fall back to Nominatim for street-level / highway / landmark queries
  }

  try {
    const viewboxParam = biasNear
      ? `&viewbox=${(biasNear.lon - 1.2).toFixed(2)},${(biasNear.lat + 1.2).toFixed(2)},${(biasNear.lon + 1.2).toFixed(2)},${(biasNear.lat - 1.2).toFixed(2)}&bounded=1`
      : ''
    let nomRes = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=json&limit=5${viewboxParam}`
    )
    let items = nomRes.ok
      ? ((await nomRes.json()) as Array<{ display_name: string; lat: string; lon: string }>)
      : []
    if (items.length === 0 && viewboxParam) {
      nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(clean)}&format=json&limit=5`
      )
      items = nomRes.ok
        ? ((await nomRes.json()) as Array<{ display_name: string; lat: string; lon: string }>)
        : []
    }
    if (items.length > 0) {
      const picked = biasNear
        ? [...items].sort(
            (a, b) =>
              haversineMiles(biasNear.lat, biasNear.lon, Number(a.lat), Number(a.lon)) -
              haversineMiles(biasNear.lat, biasNear.lon, Number(b.lat), Number(b.lon))
          )[0]
        : items[0]
      const shortName = picked.display_name.split(',')[0]?.trim() || clean
      return {
        name: shortName,
        displayName: picked.display_name.split(',').slice(0, 3).join(',').trim(),
        lat: Number(picked.lat),
        lon: Number(picked.lon),
      }
    }
  } catch {
    // Ignore network error
  }

  return null
}

export async function searchLocationSuggestions(query: string): Promise<GeoPlace[]> {
  const clean = query.trim()
  if (clean.length < 2) return []
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=5&language=en&format=json`
    )
    if (!res.ok) return []
    const data = (await res.json()) as {
      results?: Array<{
        name: string
        latitude: number
        longitude: number
        country?: string
        admin1?: string
        timezone?: string
      }>
    }
    return (data.results ?? []).map((r) => ({
      name: r.name,
      displayName: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
      lat: r.latitude,
      lon: r.longitude,
      country: r.country,
      admin1: r.admin1,
      timezone: r.timezone,
    }))
  } catch {
    return []
  }
}

export async function fetchWeatherForCoords(
  lat: number,
  lon: number,
  locationLabel: string,
  includeMarine = true
): Promise<WeatherTelemetry | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=1`

    const res = await fetch(url)
    if (!res.ok) return null
    const data = (await res.json()) as {
      current?: {
        temperature_2m?: number
        relative_humidity_2m?: number
        apparent_temperature?: number
        is_day?: number
        weather_code?: number
        wind_speed_10m?: number
      }
      daily?: {
        temperature_2m_max?: number[]
        temperature_2m_min?: number[]
        precipitation_probability_max?: number[]
      }
    }

    let waveHeightFt: number | null = null
    let tideHint: string | null = null
    if (includeMarine) {
      try {
        const marineRes = await fetch(
          `https://marine-api.open-meteo.com/v1/marine?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=wave_height,wave_period&length_unit=imperial&timezone=auto`
        )
        if (marineRes.ok) {
          const mData = (await marineRes.json()) as {
            current?: { wave_height?: number | null; wave_period?: number | null }
          }
          if (typeof mData.current?.wave_height === 'number') {
            waveHeightFt = Math.round(mData.current.wave_height * 10) / 10
            const period = mData.current.wave_period
            tideHint = period ? `${waveHeightFt} ft swell · ${Math.round(period)}s period` : `${waveHeightFt} ft swell`
          }
        }
      } catch {
        // Inland coordinates have no marine telemetry
      }
    }

    return {
      locationLabel,
      lat,
      lon,
      temperatureF: Math.round(data.current?.temperature_2m ?? 0),
      feelsLikeF: Math.round(data.current?.apparent_temperature ?? data.current?.temperature_2m ?? 0),
      windMph: Math.round(data.current?.wind_speed_10m ?? 0),
      humidity: Math.round(data.current?.relative_humidity_2m ?? 0),
      precipChance: Math.round(data.daily?.precipitation_probability_max?.[0] ?? 0),
      highF: Math.round(data.daily?.temperature_2m_max?.[0] ?? data.current?.temperature_2m ?? 0),
      lowF: Math.round(data.daily?.temperature_2m_min?.[0] ?? data.current?.temperature_2m ?? 0),
      condition: describeWmoCode(data.current?.weather_code),
      isDay: Boolean(data.current?.is_day ?? 1),
      waveHeightFt,
      tideHint,
      updatedAt: new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date()),
    }
  } catch {
    return null
  }
}

export function haversineMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLon = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export interface MediaProjection {
  title: string
  subtitle: string
  query: string
  youtubeUrl: string
  webUrl: string
  summary?: string
}

export async function computeNavigationRoute(
  origin: GeoPlace,
  destination: GeoPlace,
  via?: GeoPlace | null
): Promise<RouteResult> {
  try {
    const coordStr = via
      ? `${origin.lon},${origin.lat};${via.lon},${via.lat};${destination.lon},${destination.lat}`
      : `${origin.lon},${origin.lat};${destination.lon},${destination.lat}`
    const res = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`
    )
    if (res.ok) {
      const json = (await res.json()) as {
        routes?: Array<{
          distance: number
          duration: number
          geometry?: { coordinates?: Array<[number, number]> }
        }>
      }
      const route = json.routes?.[0]
      if (route?.geometry?.coordinates?.length) {
        return {
          origin,
          destination,
          distanceMiles: Math.round((route.distance / 1609.344) * 10) / 10,
          durationMinutes: Math.max(1, Math.round(route.duration / 60)),
          coordinates: route.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
          source: 'osrm',
        }
      }
    }
  } catch {
    // Fall back to direct great-circle vector
  }

  const dist = Math.round(haversineMiles(origin.lat, origin.lon, destination.lat, destination.lon) * 10) / 10
  return {
    origin,
    destination,
    distanceMiles: dist,
    durationMinutes: Math.max(5, Math.round((dist / 52) * 60)),
    coordinates: via
      ? [
          [origin.lat, origin.lon],
          [via.lat, via.lon],
          [destination.lat, destination.lon],
        ]
      : [
          [origin.lat, origin.lon],
          [destination.lat, destination.lon],
        ],
    source: 'great-circle',
  }
}

export interface TrustedResearchResult {
  query: string
  summary: string
  findings: Array<{
    title: string
    snippet: string
    url: string
    source: string
  }>
}

export async function performTrustedResearch(query: string): Promise<TrustedResearchResult | null> {
  const cleaned = query
    .replace(
      /^(?:please\s+)?(?:research|look\s+up|search(?:\s+the\s+web)?(?:\s+for)?|find\s+out(?:\s+about)?|tell\s+me\s+about|explain|define)\s+/i,
      ''
    )
    .replace(/^(?:who|what|when|where|why|how)\s+(?:is|was|are|were|did|do|does|can|should)\s+/i, '')
    .replace(/[?.!]+$/, '')
    .trim()

  const searchTerm = cleaned.length >= 2 ? cleaned : query.replace(/[?.!]+$/, '').trim()
  if (searchTerm.length < 2) return null

  try {
    const apiRes = await fetch(`/api/jarvis-research?q=${encodeURIComponent(searchTerm)}`)
    if (apiRes.ok) {
      const json = (await apiRes.json()) as {
        ok?: boolean
        findings?: Array<{ title: string; snippet: string; url: string; source: string }>
      }
      if (json.ok && json.findings && json.findings.length > 0) {
        return {
          query: searchTerm,
          summary: json.findings[0].snippet,
          findings: json.findings,
        }
      }
    }
  } catch {
    // Offline or local static preview: use direct CORS sources below
  }

  const findings: TrustedResearchResult['findings'] = []
  try {
    const wikiSearch = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchTerm)}&srlimit=2&utf8=1&format=json&origin=*`
    )
    if (wikiSearch.ok) {
      const wData = (await wikiSearch.json()) as {
        query?: { search?: Array<{ title: string; snippet: string }> }
      }
      const hits = wData.query?.search ?? []
      if (hits[0]) {
        const sumRes = await fetch(
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hits[0].title)}`
        )
        if (sumRes.ok) {
          const sumJson = (await sumRes.json()) as {
            title?: string
            extract?: string
            content_urls?: { desktop?: { page?: string } }
          }
          if (sumJson.extract) {
            findings.push({
              title: sumJson.title || hits[0].title,
              snippet: sumJson.extract.split(/(?<=[.!?])\s+/).slice(0, 3).join(' '),
              url: sumJson.content_urls?.desktop?.page || '',
              source: 'Wikipedia',
            })
          }
        }
      }
    }
  } catch {
    // Fallback below
  }

  try {
    const ddgRes = await fetch(
      `https://api.duckduckgo.com/?q=${encodeURIComponent(searchTerm)}&format=json&no_html=1&skip_disambig=1`
    )
    if (ddgRes.ok) {
      const ddg = (await ddgRes.json()) as {
        Heading?: string
        AbstractText?: string
        AbstractURL?: string
        AbstractSource?: string
      }
      if (ddg.AbstractText) {
        findings.unshift({
          title: ddg.Heading || searchTerm,
          snippet: ddg.AbstractText.split(/(?<=[.!?])\s+/).slice(0, 3).join(' '),
          url: ddg.AbstractURL || '',
          source: ddg.AbstractSource || 'Knowledge Graph',
        })
      }
    }
  } catch {
    // Ignore
  }

  if (findings.length === 0) return null
  return {
    query: searchTerm,
    summary: findings[0].snippet,
    findings,
  }
}

export async function searchMediaAndVideo(query: string): Promise<MediaProjection> {
  const clean = query
    .replace(
      /^(?:please\s+)?(?:find|search\s+for|look\s+up|pull\s+up|play|show\s+me)\s+(?:the\s+|a\s+)?(?:youtube\s+)?(?:video|song|track|music\s+video|clip)\s*(?:where|that\s+says|about|with\s+lyrics|called|named)?\s*/i,
      ''
    )
    .replace(/["'?]+$/g, '')
    .replace(/^["']+/g, '')
    .trim() || query.trim()

  const research = await performTrustedResearch(clean).catch(() => null)
  const top = research?.findings?.[0]
  const refinedTerm = top?.title ? `${top.title}` : clean
  return {
    title: top?.title || clean,
    subtitle: top ? `${top.source} match · YouTube & Web Lookup` : 'Live Media & Video Lookup',
    query: refinedTerm,
    youtubeUrl: `https://www.youtube.com/results?search_query=${encodeURIComponent(refinedTerm)}`,
    webUrl:
      top?.url ||
      `https://duckduckgo.com/?q=${encodeURIComponent(`${clean} song video`)}`,
    summary: top?.snippet,
  }
}

export async function lookupKnowledgeAnswer(query: string): Promise<{
  title: string
  summary: string
  source: string
} | null> {
  const res = await performTrustedResearch(query)
  if (!res || res.findings.length === 0) return null
  return {
    title: res.findings[0].title,
    summary: res.findings[0].snippet,
    source: res.findings[0].source,
  }
}

export function evaluateSafeMathExpression(raw: string): string | null {
  const cleaned = raw
    .toLowerCase()
    .replace(/^(?:what is|calculate|compute|solve|how much is)\s+/i, '')
    .replace(/\bpercent of\b/g, '* 0.01 *')
    .replace(/%\s*of\b/g, '* 0.01 *')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\b(?:times|multiplied by)\b/g, '*')
    .replace(/\bdivided by\b/g, '/')
    .replace(/[$,?]/g, '')
    .trim()

  if (!/^[\d.\s+\-*/()]+$/.test(cleaned) || !/\d/.test(cleaned) || !/[+\-*/]/.test(cleaned)) {
    return null
  }

  try {
    const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/()]/g)
    if (!tokens || tokens.length === 0) return null
    let pos = 0

    function parseExpr(): number {
      let val = parseTerm()
      while (tokens![pos] === '+' || tokens![pos] === '-') {
        const op = tokens![pos++]
        const rhs = parseTerm()
        val = op === '+' ? val + rhs : val - rhs
      }
      return val
    }

    function parseTerm(): number {
      let val = parseFactor()
      while (tokens![pos] === '*' || tokens![pos] === '/') {
        const op = tokens![pos++]
        const rhs = parseFactor()
        if (op === '/' && rhs === 0) throw new Error('div0')
        val = op === '*' ? val * rhs : val / rhs
      }
      return val
    }

    function parseFactor(): number {
      const tok = tokens![pos]
      if (tok === '-') {
        pos++
        return -parseFactor()
      }
      if (tok === '+') {
        pos++
        return parseFactor()
      }
      if (tok === '(') {
        pos++
        const inner = parseExpr()
        if (tokens![pos] === ')') pos++
        return inner
      }
      const num = Number(tok)
      if (Number.isNaN(num)) throw new Error('nan')
      pos++
      return num
    }

    const result = parseExpr()
    if (!Number.isFinite(result)) return null
    return Number.isInteger(result)
      ? result.toLocaleString('en-US')
      : result.toLocaleString('en-US', { maximumFractionDigits: 4 })
  } catch {
    return null
  }
}
