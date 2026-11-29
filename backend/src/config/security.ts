import type { Request, Response, NextFunction } from 'express';

/**
 * A deliberately report-only CSP. The current SPA contains a small inline theme
 * bootstrap and loads Google Fonts, so enforcement must wait until violations
 * have been reviewed and the inline bootstrap can be nonce/hash protected.
 */
export function buildContentSecurityPolicyReportOnly(reportUri?: string): string {
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' https: wss:",
    "frame-src 'self' https:",
  ];

  if (reportUri) {
    try {
      const parsed = new URL(reportUri);
      if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !/[;\\s]/.test(parsed.href)) {
        directives.push(`report-uri ${parsed.href}`);
      }
    } catch {
      // Invalid optional reporting endpoints are ignored; headers remain safe.
    }
  }

  return directives.join('; ');
}

export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Content-Security-Policy-Report-Only',
    buildContentSecurityPolicyReportOnly(process.env.CSP_REPORT_URI),
  );

  // HSTS must only be emitted in production after TLS has terminated.
  // Avoid includeSubDomains until every subdomain is confirmed HTTPS-only.
  if (process.env.NODE_ENV === 'production' && req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  }

  next();
}
