import type { RequestHandler } from 'express'

export const sameOriginApi: RequestHandler = (req, res, next) => {
  const origin = req.get('Origin')
  if (req.get('Sec-Fetch-Site') === 'cross-site') {
    res.status(403).json({ error: 'Cross-site API requests are not allowed' })
    return
  }
  if (origin) {
    try {
      const parsed = new URL(origin)
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.host !== req.get('Host')) {
        res.status(403).json({ error: 'Cross-site API requests are not allowed' })
        return
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin' })
      return
    }
  }
  // Non-browser maintenance scripts remain usable through the documented SSH tunnel.
  next()
}
