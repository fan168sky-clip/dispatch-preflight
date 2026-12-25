/** Shared identity, limits, and upstream endpoints for the plugin. */
export const PLUGIN_NAME = 'dispatch-preflight'
export const VERSION = '1.7.0'
export const DEFAULT_AIRCRAFT = 'A350-900'

export const WEATHER_BASE_URL = 'https://aviationweather.gov/api/data'
export const WEATHER_PROVIDER = 'aviationweather.gov'

export const NOTAM_BASE_URL = 'https://notams.online'
export const NOTAM_PROVIDER = 'notams.online'
export const NOTAM_SOURCE_LABEL = 'notams.online（FAA 源）'
/** Public obfuscation key embedded in notams.online's frontend; not a user credential. */
export const NOTAM_PUBLIC_OBFUSCATION_KEY = 'NotamViewer@1.0.0-OZ_2026!#'

/** Hard caps keep upstream traffic and the response returned to the UI bounded. */
export const MAX_AIRPORTS = 12
export const MAX_FIR_CODES = 24
export const MAX_NOTAM_LOCATIONS = 12
export const MAX_NOTAMS_PER_LOCATION = 120
export const MAX_NOTAMS_TOTAL = 600
export const MAX_SIGMETS = 80

export const REQUEST_TIMEOUT_MS = 25_000
export const WEATHER_USER_AGENT = 'DeepSeekHarness-DispatchPreflight/1.7.0'
