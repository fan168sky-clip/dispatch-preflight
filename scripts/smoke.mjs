#!/usr/bin/env node
/**
 * Manual smoke test: fetch a real briefing and print its summary.
 * Usage: node scripts/smoke.mjs [DEP] [ARR] [ALTN_DEST] [ALTN_ENROUTE]
 */
import { prepareBriefing } from '../lib/briefing.js'

const [dep = 'EGLL', arr = 'ZBAD', altnDest = 'EHAM,LFPG', altnEnroute = 'EKCH'] = process.argv.slice(2)
const now = new Date()
const input = {
  flightNo: 'SMOKE',
  depIcao: dep,
  arrIcao: arr,
  altnDest,
  altnEnroute,
  etdUtc: new Date(now.getTime() + 2 * 60 * 60 * 1000).toISOString(),
  etaUtc: new Date(now.getTime() + 12 * 60 * 60 * 1000).toISOString(),
}

try {
  const result = await prepareBriefing(input)
  console.log(result.summary)
  console.log('\nSOURCES')
  for (const source of result.sources) {
    console.log(`- ${source.id}: ${source.status}${source.error ? ` (${source.error})` : ''}`)
  }
  console.log('\nADVISORIES')
  for (const advisory of result.advisories) {
    console.log(`- ${advisory.code}${advisory.params ? ` ${JSON.stringify(advisory.params)}` : ''}`)
  }
  console.log('\nMARKDOWN_LENGTH', result.markdown.length)
} catch (error) {
  console.error('SMOKE FAILED:', error instanceof Error ? error.message : error)
  process.exitCode = 1
}
