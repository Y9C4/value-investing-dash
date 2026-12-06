const NEW_YORK = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" })

/** The America/New_York calendar date as YYYY-MM-DD, which is the market's "today" whatever zone the server or browser is in. */
export const todayNewYork = (now: Date = new Date()) => NEW_YORK.format(now)
